/**
 * lib/estudo/publicarCurso — o dono publica o estudo revisado como CURSO: uma cópia CONGELADA das lições aprovadas e dos
 * arquivos delas (db e storage injetados). Quem comprou nunca lê do dono: o texto, o trabalho da pesquisa (markdown) e o
 * JSON do Studio vão pro `CursoEstudoArquivo`; o binário do Studio (e as narrações dos beats da aula) é copiado pra um id
 * do curso. Versões em duas fases: grava todos os arquivos da versão nova e SÓ depois sobe a `versao` do curso (quem lê
 * filtra pela versão do curso); erro no meio apaga só a versão nova e o curso fica como estava.
 */
import { podeAdministrar } from "@/lib/cartolina/access";
import type { QuestaoCrua } from "@/lib/mercado/cursoAutor";
import { validarArvore } from "./arvore";
import { arquivosDaLicao, hashDaLicao, type Apontado } from "./revisao";
import { apontadosDoEstudo, estadoDoEstudo, type RevisaoDb } from "./revisaoServer";
import { papelNoEstudo, type ArquivoRow, type ArtefatoRow } from "./server";
import { lugarNaLicao, type NoEstudo, type RefArquivo } from "./tipos";

export const PRECOS_CURSO = [5, 9, 14, 20] as const;
export const LIMITE_PUBLICAR = { titulo: 120, resumo: 280, estudo: 6_000, slug: 60 } as const;
const L = LIMITE_PUBLICAR;

type CursoRow = { id: string; estudoId: string; autorId: string; slug: string; titulo: string; resumo: string; precoUsd: number; arvore: unknown; provas: unknown; versao: number; status: string };
type CursoArquivoRow = { id: string; cursoId: string; versao: number; noId: string; nome: string; tipo: string; lang: string | null; conteudo: string; ref: unknown; meta: unknown; ordem: number };
type DadosCurso = Partial<Omit<CursoRow, "id" | "estudoId" | "autorId" | "slug">>;

/** o db de publicar: o da revisão + escrita do curso e dos arquivos copiados */
export type PublicarDb = Omit<RevisaoDb, "cursoEstudo"> & {
  cursoEstudo: {
    findUnique(a: { where: { estudoId: string } }): Promise<CursoRow | null>;
    create(a: { data: Omit<CursoRow, "id"> }): Promise<CursoRow>;
    update(a: { where: { id: string }; data: DadosCurso }): Promise<unknown>;
    /** `{ id, versao }` = a troca de versão condicional (fase 2); `{ estudoId }` = retirar ao apagar o estudo */
    updateMany(a: { where: { estudoId: string } | { id: string; versao: number }; data: DadosCurso }): Promise<{ count: number }>;
    deleteMany(a: { where: { id: string; versao: number; status: string } }): Promise<unknown>;
  };
  cursoEstudoArquivo: {
    /** índice único (cursoId, versao, ordem): duas tentativas nunca enchem a mesma versão (a 2ª leva P2002 na ordem 0) */
    create(a: { data: Omit<CursoArquivoRow, "id"> }): Promise<{ id: string }>;
    findFirst(a: { where: { cursoId: string }; orderBy: { versao: "desc" } }): Promise<{ versao: number } | null>;
    deleteMany(a: { where: { id: { in: string[] } } | { cursoId: string; versao: { lt: number } } }): Promise<unknown>;
  };
};

export type DepsPublicar = {
  ler: (id: string, ext: string) => Promise<Buffer>;
  gravar: (id: string, ext: string, b: Buffer) => Promise<unknown>;
  slug: (titulo: string) => string;
};

export type ResultadoPublicar =
  | { ok: true; slug: string; versao: number }
  | { ok: false; motivo: "nao_existe" | "sem_permissao" | "invalido" | "academico" | "pendentes" | "sem_licoes" | "mudou" }
  /** o binário do Studio de um arquivo não existe mais (apagado/nunca gerado): o dono tem que mexer nele e revisar de novo */
  | { ok: false; motivo: "arquivo"; nome: string };

const ALFA = "abcdefghijklmnopqrstuvwxyz0123456789";

/** "Física Quântica!" → "fisica-quantica-x7k2" (título slugificado até 60 + 4 letras aleatórias) */
export function slugDoCurso(titulo: string): string {
  const base = String(titulo).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, L.slug).replace(/-+$/, "") || "curso";
  const b = new Uint8Array(4);
  globalThis.crypto.getRandomValues(b);
  return `${base}-${Array.from(b, (x) => ALFA[x % 36]).join("")}`;
}

const arvoreDe = (x: unknown): NoEstudo[] => { try { return validarArvore(x); } catch { return []; } };
/** o nó sem o estado da revisão do dono (revisao/problemas), com as pastas dentro */
const limpo = (n: NoEstudo): NoEstudo => ({ id: n.id, tipo: n.tipo, titulo: n.titulo, filhos: n.filhos.map(limpo) });
const markdownDa = (r: NonNullable<Apontado["research"]>) => r.secoes.map((s) => `## ${s.titulo}\n\n${s.corpo}`).join("\n\n");
const TIPOS_TEXTO = new Set(["texto", "diagrama", "codigo", "aula"]);
const BEAT = /^[\w-]{1,64}$/;

type Copia = { a: ArquivoRow; conteudo: string; meta: Record<string, unknown> | null; ref: RefArquivo | null; art?: ArtefatoRow; pesquisa?: true };

/** o que vai pra cópia de um arquivo (o apontado é o MESMO que entrou no hash) */
function copiaDe(a: ArquivoRow, ap: Apontado | undefined, art: ArtefatoRow | undefined): Copia {
  const ref = (a.ref && typeof a.ref === "object" ? a.ref : {}) as { kind?: unknown };
  // o kind abre do jeito certo e o lugar mantém o visual alinhado com o card; o id do Studio nunca vai para o curso
  const lugar = lugarNaLicao(a.ref), junto: RefArquivo = { ...(typeof ref.kind === "string" ? { kind: ref.kind } : {}), ...lugar };
  const kind = Object.keys(junto).length ? junto : null;
  if (ap?.research) return { a, conteudo: markdownDa(ap.research), meta: null, ref: kind, pesquisa: true };
  if (ap?.studio && art) {
    const s = ap.studio;
    return {
      a, conteudo: a.conteudo ?? "", ref: { kind: s.kind, ...lugar }, art,
      // `arquivo` é interno (a extensão e o Content-Type do binário copiado): a leitura do curso nunca devolve no JSON
      meta: { tipo: "studio", kind: s.kind, titulo: s.title, status: s.status, temArquivo: !!s.storageRef, meta: s.meta ?? null, arquivo: { storageRef: s.storageRef, mime: art.mime } },
    };
  }
  return { a, conteudo: a.conteudo ?? "", meta: null, ref: kind };
}

/** o texto da lição pra `provas[noId].estudo` (forma de LicaoCurada): os arquivos de texto + o markdown da pesquisa */
function textoDaLicao(copias: Copia[]): string {
  const partes = copias.filter((c) => c.pesquisa || TIPOS_TEXTO.has(c.a.tipo)).map((c) => c.conteudo.trim()).filter(Boolean);
  return partes.join("\n\n").slice(0, L.estudo);
}

const P2002 = (e: unknown) => (e as { code?: string })?.code === "P2002";
/** o arquivo não existe no storage (o fs devolve ENOENT); outro erro é inesperado e derruba a tentativa */
const SUMIU = (e: unknown) => (e as { code?: string })?.code === "ENOENT";
/** lê um binário; o que não existe vira null (o resto lança) */
const lerSeExiste = async (ler: DepsPublicar["ler"], id: string, ext: string): Promise<Buffer | null> => {
  try { return await ler(id, ext); } catch (err) { if (SUMIU(err)) return null; throw err; }
};
type Binarios = { principal: Buffer | null; beats: { beat: string; ext: string; b: Buffer }[]; semBeat: string[] };

/** lê os binários de um arquivo do Studio ANTES da linha dele nascer (o meta copiado já sai sem os beats que sumiram) */
async function binariosDe(art: ArtefatoRow, ler: DepsPublicar["ler"]): Promise<Binarios | "sumiu"> {
  let principal: Buffer | null = null;
  if (art.storageRef) {
    principal = await lerSeExiste(ler, art.id, art.storageRef);
    if (!principal) return "sumiu";
  }
  const beats: Binarios["beats"] = [], semBeat: string[] = [];
  if (art.kind === "aula") {
    const tempos = (art.meta as { tempos?: Record<string, { audio?: unknown }> } | null)?.tempos ?? {};
    for (const [beat, t] of Object.entries(tempos)) {
      const ext = t?.audio;
      if (!BEAT.test(beat) || (ext !== "mp3" && ext !== "wav")) continue;
      const b = await lerSeExiste(ler, `${art.id}-${beat}`, ext);
      if (b) beats.push({ beat, ext, b }); else semBeat.push(beat); // a aula vai sem essa narração
    }
  }
  return { principal, beats, semBeat };
}

/** o meta copiado sem o `tempos` dos beats que não têm arquivo (cópia: o apontado do dono não muda) */
function semOsBeats(meta: Record<string, unknown> | null, semBeat: string[]): Record<string, unknown> | null {
  if (!meta || !semBeat.length) return meta;
  const interno = meta.meta as { tempos?: Record<string, unknown> } | null;
  if (!interno?.tempos) return meta;
  const tempos = { ...interno.tempos };
  for (const b of semBeat) delete tempos[b];
  return { ...meta, meta: { ...interno, tempos } };
}

export async function publicarCurso(
  db: PublicarDb, estudoId: string, userId: string, e: { titulo: string; resumo: string; precoUsd: number }, deps: DepsPublicar,
): Promise<ResultadoPublicar> {
  // 1. só o dono, com título/resumo/preço válidos
  const r = await papelNoEstudo(db, estudoId, userId);
  if (!r) return { ok: false, motivo: "nao_existe" };
  if (!podeAdministrar(r.papel)) return { ok: false, motivo: "sem_permissao" };
  const titulo = typeof e?.titulo === "string" ? e.titulo.trim() : "";
  const resumo = typeof e?.resumo === "string" ? e.resumo.trim() : null;
  if (!titulo || titulo.length > L.titulo || resumo === null || resumo.length > L.resumo) return { ok: false, motivo: "invalido" };
  if (typeof e.precoUsd !== "number" || !(PRECOS_CURSO as readonly number[]).includes(e.precoUsd)) return { ok: false, motivo: "invalido" };

  // 2. pronto pra publicar (todas aprovadas, ≥ 2, não acadêmico)
  const s = await estadoDoEstudo(db, estudoId, userId);
  if (!s) return { ok: false, motivo: "nao_existe" };
  if (!s.pronto.ok) return { ok: false, motivo: s.pronto.motivo };

  // 3. relê tudo e confere o hash de cada lição: o que vai ser copiado é exatamente o que foi aprovado
  const estudo = await db.estudo.findUnique({ where: { id: estudoId } });
  if (!estudo) return { ok: false, motivo: "nao_existe" };
  const arvore = arvoreDe(estudo.arvore);
  const arquivos = await db.estudoArquivo.findMany({ where: { estudoId }, orderBy: { createdAt: "asc" } });
  const artes = new Map<string, ArtefatoRow>();
  // a mesma leitura do apontado serve pro hash e pra cópia (guarda a linha do artefato pra ter o id e o mime)
  const leitor = {
    researchWork: db.researchWork,
    studioArtifact: { findMany: async (a: { where: { id: { in: string[] } } }) => { const xs = await db.studioArtifact.findMany(a); for (const x of xs) artes.set(x.id, x); return xs; } },
  } as unknown as RevisaoDb;
  const apontados = await apontadosDoEstudo(leitor, arquivos);
  const revisoes = await db.estudoRevisao.findMany({ where: { estudoId } });

  const provas: Record<string, { estudo: string; prova: QuestaoCrua[] }> = {};
  const copias: Copia[] = [];
  const congelada: NoEstudo[] = [];
  let mudou = false;
  for (const m of arvore) {
    const licoes: NoEstudo[] = [];
    for (const l of m.filhos) {
      if (l.tipo !== "licao") continue;
      const doLicao = arquivosDaLicao(l, arquivos);
      if (!doLicao.length) continue; // lição sem arquivo sai da cópia
      const rev = revisoes.find((x) => x.noId === l.id);
      if (!rev || rev.veredito !== "aprovada" || rev.hash !== hashDaLicao(l, arquivos, apontados) || !s.estados.has(l.id)) { mudou = true; continue; }
      const cs = doLicao.map((a) => {
        const ref = (a.ref && typeof a.ref === "object" ? a.ref : {}) as { studio?: unknown };
        return copiaDe(a, apontados.get(a.id), typeof ref.studio === "string" ? artes.get(ref.studio) : undefined);
      });
      copias.push(...cs);
      provas[l.id] = { estudo: textoDaLicao(cs), prova: Array.isArray(rev.prova) ? (rev.prova as QuestaoCrua[]) : [] };
      licoes.push(limpo(l));
    }
    if (licoes.length) congelada.push({ id: m.id, tipo: m.tipo, titulo: m.titulo, filhos: licoes });
  }
  // lição nova/aprovada que sumiu entre as leituras também é mudança
  if (mudou || Object.keys(provas).length !== s.estados.size) return { ok: false, motivo: "mudou" };

  // 4. o curso: o existente, ou um novo ESCONDIDO (retirado) até os arquivos existirem
  let curso = await db.cursoEstudo.findUnique({ where: { estudoId } });
  let novo = false;
  for (let tentativa = 0; !curso && tentativa < 3; tentativa++) {
    try {
      curso = await db.cursoEstudo.create({
        data: { estudoId, autorId: userId, slug: deps.slug(titulo), titulo, resumo, precoUsd: e.precoUsd, arvore: congelada, provas, versao: 1, status: "retirado" },
      });
      novo = true;
    } catch (err) {
      if (!P2002(err)) throw err;
      // outro clique está criando o curso deste estudo: não mexe no dele; senão foi o slug repetido e tenta outro
      if (await db.cursoEstudo.findUnique({ where: { estudoId } })) return { ok: false, motivo: "mudou" };
    }
  }
  if (!curso) throw new Error("publicarCurso: não consegui criar o curso");
  const c = curso;
  // a versão nova passa de tudo que já existe (inclusive a sobra de uma tentativa que caiu, que nunca é apagada aqui)
  const maior = novo ? 0 : (await db.cursoEstudoArquivo.findFirst({ where: { cursoId: c.id }, orderBy: { versao: "desc" } }))?.versao ?? 0;
  const versao = novo ? 1 : Math.max(c.versao, maior) + 1;
  const meus: string[] = []; // só as linhas DESTA tentativa entram na limpeza
  const desfazer = async () => {
    if (meus.length) await db.cursoEstudoArquivo.deleteMany({ where: { id: { in: meus } } }).catch(() => undefined);
    // o curso novo só some se ainda é o esconderijo desta tentativa (ninguém publicou por cima)
    if (novo) await db.cursoEstudo.deleteMany({ where: { id: c.id, versao: 1, status: "retirado" } }).catch(() => undefined);
  };

  // 5. fase 1: todos os arquivos da versão nova (com as cópias dos binários), na ordem 0, 1, 2…
  // A linha nasce antes da cópia do binário dela: ninguém lê a versão nova até a fase 2, e o índice único
  // (cursoId, versao, ordem) garante que a versão é só desta tentativa (outra na mesma versão bate na ordem 0 e sai).
  let trocou = false;
  try {
    for (const [ordem, x] of copias.entries()) {
      // os binários deste arquivo são lidos antes (só leitura): o que sumiu muda o meta da linha ou recusa a publicação
      const bins = x.art ? await binariosDe(x.art, deps.ler) : null;
      if (bins === "sumiu") { await desfazer(); return { ok: false, motivo: "arquivo", nome: x.a.nome }; }
      const meta = bins ? semOsBeats(x.meta, bins.semBeat) : x.meta;
      let row: { id: string };
      try {
        row = await db.cursoEstudoArquivo.create({
          data: { cursoId: c.id, versao, noId: x.a.noId, nome: x.a.nome, tipo: x.a.tipo, lang: x.a.lang, conteudo: x.conteudo, ref: x.ref, meta, ordem },
        });
      } catch (err) {
        if (!P2002(err)) throw err;
        await desfazer(); // outra tentativa já está enchendo esta versão
        return { ok: false, motivo: "mudou" };
      }
      meus.push(row.id);
      if (!x.art || !bins) continue;
      const destino = `curso-${c.id}-${row.id}`;
      if (x.art.storageRef && bins.principal) await deps.gravar(destino, x.art.storageRef, bins.principal);
      for (const { beat, ext, b } of bins.beats) await deps.gravar(`${destino}-${beat}`, ext, b);
    }
    // 6. fase 2: o curso passa a apontar pra versão nova, SÓ se ninguém trocou a versão no meio tempo
    const { count } = await db.cursoEstudo.updateMany({
      where: { id: c.id, versao: c.versao },
      data: { titulo, resumo, precoUsd: e.precoUsd, arvore: congelada, provas, versao, status: "publicado" },
    });
    trocou = count === 1;
  } catch (err) {
    await desfazer();
    throw err;
  }
  if (!trocou) { await desfazer(); return { ok: false, motivo: "mudou" }; }

  // as versões anteriores (e a sobra de tentativas que caíram) já não são lidas por ninguém (falhar só deixa lixo)
  if (!novo) await db.cursoEstudoArquivo.deleteMany({ where: { cursoId: c.id, versao: { lt: versao } } }).catch(() => undefined);

  // 7. o estudo fica publicado (o curso já está no ar: falhar aqui não desfaz nada)
  await db.estudo.update({ where: { id: estudoId }, data: { status: "publicado" } })
    .catch((err) => console.warn("[publicarCurso] status do estudo não gravou", estudoId, err));
  return { ok: true, slug: c.slug, versao };
}

/** o dono tira o curso da vitrine (quem comprou continua lendo) */
export async function retirarCurso(db: PublicarDb, estudoId: string, userId: string): Promise<{ ok: true } | { ok: false; motivo: "nao_existe" | "sem_permissao" }> {
  const r = await papelNoEstudo(db, estudoId, userId);
  if (!r) return { ok: false, motivo: "nao_existe" };
  if (!podeAdministrar(r.papel)) return { ok: false, motivo: "sem_permissao" };
  const c = await db.cursoEstudo.findUnique({ where: { estudoId } });
  if (!c) return { ok: false, motivo: "nao_existe" };
  await db.cursoEstudo.update({ where: { id: c.id }, data: { status: "retirado" } });
  return { ok: true };
}
