/**
 * lib/obras/store.ts — guardar obras, ligações e a estante. Sem driver aqui: recebe três coleções mínimas (o servidor
 * passa as do Mongo em lib/obras/db; os testes, uma de memória).
 *
 * Isolamento: obras são de todos (catálogo, sem dado de pessoa). Ligações e estante SEMPRE filtram por userId, e o
 * userId nunca vem do cliente.
 */
import { fundir } from "./chave";
import {
  MAX_AFIRMACAO, MAX_TRECHO, type EstadoLigacao, type ItemDaEstante, type Ligacao, type LivroNaEstante, type Obra, type Prateleira,
} from "./tipos";

type Doc = Record<string, any>;
/** O mínimo de uma coleção (o driver do Mongo cabe aqui; ver lib/obras/db). */
export interface Colecao {
  findOne(filtro: Doc): Promise<Doc | null>;
  find(filtro: Doc, opcoes?: { limite?: number; ordem?: Doc }): Promise<Doc[]>;
  insertOne(doc: Doc): Promise<{ id: string }>;
  updateOne(filtro: Doc, mudanca: Doc, opcoes?: { upsert?: boolean }): Promise<void>;
  deleteMany(filtro: Doc): Promise<number>;
}
export type Colecoes = { obras: Colecao; ligacoes: Colecao; estante: Colecao; agora?: () => Date };

const idDe = (d: Doc): string => String(d.id ?? d._id);
const semId = (d: Doc): Doc => { const { _id, id, ...resto } = d; void _id; void id; return resto; };
const comoObra = (d: Doc): Obra => ({ ...(semId(d) as Obra), id: idDe(d) });
const comoLigacao = (d: Doc): Ligacao => ({ ...(semId(d) as Ligacao), id: idDe(d) });

/** A ordem de força dos estados: uma conferência nunca é apagada por uma citação solta; a contestação vence as duas. */
const FORCA: Record<EstadoLigacao, number> = { citada: 0, conferida: 1, contestada: 2 };

export const MAX_LIGACOES_POR_PESSOA = 5000;
export const MAX_ESTANTE = 2000;

export function criarStore(c: Colecoes) {
  const agora = () => (c.agora ?? (() => new Date()))().toISOString();

  /** Guarda a obra ou junta com a que já existe na mesma chave. Devolve o registro com id. */
  async function guardarObra(obra: Obra): Promise<Obra> {
    const ja = await c.obras.findOne({ chave: obra.chave });
    if (!ja) {
      const doc = { ...semId(obra), criadaEm: agora(), atualizadaEm: agora() };
      const { id } = await c.obras.insertOne(doc);
      return { ...(doc as Obra), id };
    }
    const junta = fundir(comoObra(ja), obra);
    await c.obras.updateOne({ chave: obra.chave }, { $set: { ...semId(junta), atualizadaEm: agora() } });
    return { ...junta, id: idDe(ja) };
  }

  async function lerObra(id: string): Promise<Obra | null> {
    const d = await c.obras.findOne({ _id: id });
    return d ? comoObra(d) : null;
  }

  async function lerObras(ids: string[]): Promise<Obra[]> {
    const unicos = [...new Set(ids)].slice(0, MAX_ESTANTE);
    if (!unicos.length) return [];
    return (await c.obras.find({ _id: { $in: unicos } }, { limite: unicos.length })).map(comoObra);
  }

  /**
   * "Esta memória se apoia nesta obra." Uma ligação por (pessoa, alvo, obra): repetir atualiza o trecho e SOBE o estado,
   * nunca desce. A obra entra sozinha na prateleira "referencias" se a pessoa ainda não a tem.
   */
  async function ligar(l: Omit<Ligacao, "id" | "em">): Promise<Ligacao> {
    const filtro = { userId: l.userId, obraId: l.obraId, "alvo.tipo": l.alvo.tipo, "alvo.id": l.alvo.id };
    const limpa: Ligacao = {
      ...l,
      afirmacao: l.afirmacao.replace(/\s+/g, " ").trim().slice(0, MAX_AFIRMACAO),
      trecho: l.trecho ? l.trecho.trim().slice(0, MAX_TRECHO) : undefined,
    };
    const ja = await c.ligacoes.findOne(filtro);
    if (ja) {
      const antes = comoLigacao(ja);
      const estado = FORCA[limpa.estado] >= FORCA[antes.estado] ? limpa.estado : antes.estado;
      const nova: Ligacao = { ...antes, ...limpa, estado, trecho: limpa.trecho ?? antes.trecho, localizador: limpa.localizador ?? antes.localizador };
      await c.ligacoes.updateOne(filtro, { $set: { ...semId(nova), em: agora() } });
      return { ...nova, id: antes.id };
    }
    const doc = { ...limpa, em: agora() };
    const { id } = await c.ligacoes.insertOne(doc);
    await porNaEstante({ userId: l.userId, obraId: l.obraId, prateleira: "referencias", aMao: false });
    return { ...doc, id };
  }

  async function ligacoesDaPessoa(userId: string, filtro: { obraId?: string; escopo?: string } = {}): Promise<Ligacao[]> {
    const f: Doc = { userId };
    if (filtro.obraId) f.obraId = filtro.obraId;
    if (filtro.escopo) f.escopo = filtro.escopo;
    return (await c.ligacoes.find(f, { limite: MAX_LIGACOES_POR_PESSOA, ordem: { em: -1 } })).map(comoLigacao);
  }

  /** Põe (ou move) a obra na estante. Sem `prateleira` e já na estante: não mexe (uma referência não tira um "lendo"). */
  async function porNaEstante(a: { userId: string; obraId: string; prateleira?: Prateleira; aMao: boolean; progresso?: number }): Promise<void> {
    const filtro = { userId: a.userId, obraId: a.obraId };
    const ja = await c.estante.findOne(filtro);
    if (ja && !a.aMao) return;
    const progresso = Math.min(1, Math.max(0, a.progresso ?? ja?.progresso ?? 0));
    const item: ItemDaEstante = { userId: a.userId, obraId: a.obraId, prateleira: a.prateleira ?? ja?.prateleira ?? "para_ler", progresso, aMao: a.aMao || Boolean(ja?.aMao) };
    await c.estante.updateOne(filtro, { $set: { ...item, em: agora() } }, { upsert: true });
  }

  /** Tira da estante. As ligações ficam: a memória continua se apoiando na obra, só o livro sai da vista. */
  async function tirarDaEstante(userId: string, obraId: string): Promise<boolean> {
    return (await c.estante.deleteMany({ userId, obraId })) > 0;
  }

  /** A estante inteira da pessoa: cada livro com a prateleira e quantas memórias se apoiam nele. */
  async function estanteDaPessoa(userId: string): Promise<LivroNaEstante[]> {
    const itens = await c.estante.find({ userId }, { limite: MAX_ESTANTE, ordem: { em: -1 } });
    if (!itens.length) return [];
    const [obras, ligacoes] = await Promise.all([lerObras(itens.map((i) => String(i.obraId))), ligacoesDaPessoa(userId)]);
    const porId = new Map(obras.map((o) => [o.id!, o]));
    const apoios = new Map<string, Record<EstadoLigacao, number>>();
    for (const l of ligacoes) {
      const a = apoios.get(l.obraId) ?? { conferida: 0, citada: 0, contestada: 0 };
      a[l.estado] += 1;
      apoios.set(l.obraId, a);
    }
    return itens.flatMap((i) => {
      const o = porId.get(String(i.obraId));
      return o ? [{ ...o, prateleira: i.prateleira as Prateleira, progresso: Number(i.progresso) || 0, aMao: Boolean(i.aMao), apoios: apoios.get(o.id!) ?? { conferida: 0, citada: 0, contestada: 0 } }] : [];
    });
  }

  /** Apagar a memória da pessoa leva junto as ligações dela (direito de esquecer). As obras, que são de todos, ficam. */
  /** Tira as ligações de UMA memória da pessoa: todas, ou só a que aponta para uma obra ("não é desta obra"). */
  async function desligar(userId: string, alvoId: string, obraId?: string): Promise<number> {
    if (!userId || !alvoId) return 0;
    return c.ligacoes.deleteMany({ userId, "alvo.id": alvoId, ...(obraId ? { obraId } : {}) });
  }

  /** A memória foi CORRIGIDA (texto novo, id novo): as ligações dela com obras passam para a nova. */
  async function remarcar(userId: string, de: string, para: string, afirmacao?: string): Promise<number> {
    if (!userId || !de || !para || de === para) return 0;
    const ls = await c.ligacoes.find({ userId, "alvo.id": de }, { limite: 500 });
    for (const l of ls) await c.ligacoes.updateOne({ _id: idDe(l) }, { $set: { alvo: { ...l.alvo, id: para }, ...(afirmacao ? { afirmacao: afirmacao.slice(0, MAX_AFIRMACAO) } : {}) } });
    return ls.length;
  }

  async function esquecerTudo(userId: string): Promise<{ ligacoes: number; estante: number }> {
    return { ligacoes: await c.ligacoes.deleteMany({ userId }), estante: await c.estante.deleteMany({ userId }) };
  }

  return { guardarObra, lerObra, lerObras, ligar, ligacoesDaPessoa, desligar, remarcar, porNaEstante, tirarDaEstante, estanteDaPessoa, esquecerTudo };
}
export type StoreDeObras = ReturnType<typeof criarStore>;

// ───────────────────────────── coleção de memória (testes e prévia sem banco) ─────────────────────────────

const pega = (d: Doc, caminho: string): unknown => caminho.split(".").reduce<any>((o, k) => (o == null ? undefined : o[k]), d);
const casa = (d: Doc, filtro: Doc): boolean =>
  Object.entries(filtro).every(([k, v]) => {
    const tem = k === "_id" ? idDe(d) : pega(d, k);
    if (v && typeof v === "object" && Array.isArray((v as Doc).$in)) return (v as Doc).$in.map(String).includes(String(tem));
    return String(tem) === String(v);
  });

/** Uma coleção que vive na memória do processo, com o mesmo contrato. */
export function colecaoNaMemoria(inicio: Doc[] = []): Colecao & { docs: Doc[] } {
  const docs: Doc[] = inicio.map((d) => ({ ...d }));
  let n = docs.length;
  return {
    docs,
    async findOne(f) { return docs.find((d) => casa(d, f)) ?? null; },
    async find(f, o) {
      let r = docs.filter((d) => casa(d, f));
      const ordem = o?.ordem ? Object.entries(o.ordem)[0] : null;
      if (ordem) r = [...r].sort((a, b) => (String(a[ordem[0]] ?? "") < String(b[ordem[0]] ?? "") ? 1 : -1) * (ordem[1] === -1 ? 1 : -1));
      return r.slice(0, o?.limite ?? r.length);
    },
    async insertOne(doc) { const id = (++n).toString(16).padStart(24, "0"); /* no formato do id do banco de verdade */ docs.push({ ...doc, _id: id }); return { id }; },
    async updateOne(f, m, o) {
      const d = docs.find((x) => casa(x, f));
      if (d) Object.assign(d, m.$set ?? {});
      else if (o?.upsert) docs.push({ ...m.$set, _id: `m${String(++n).padStart(4, "0")}` });
    },
    async deleteMany(f) {
      const antes = docs.length;
      for (let i = docs.length - 1; i >= 0; i--) if (casa(docs[i], f)) docs.splice(i, 1);
      return antes - docs.length;
    },
  };
}
