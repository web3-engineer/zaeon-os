/**
 * lib/estudo/verificar/motor — a verificação de UMA lição pelo Conselho, em segundo plano (flag ESTUDO_VERIFICAR).
 *   separar → reaproveitar → buscar provas → verificador (modelo principal) → especialista → refutador (outras famílias) → veredito → gravar.
 * O que o verificador fecha com fonte citada não segue adiante; o fato simples em que verificador e especialista concordam não
 * precisa do refutador. Tudo o que é central, proposta, conta, pergunta do quiz ou divergência vai aos três.
 * Vereditos: comprovado · corrigido · suposicao · em_revisao (com a pendência que diz por quê).
 *  · Suposição NUNCA no nível básico (a 1ª fase): lá o que não se comprova é reescrito de forma geral, ou espera gente.
 *  · "Não achei prova" ≠ "é suposição": busca que falhou deixa a afirmação em revisão, e o relógio tenta de novo.
 *  · A troca no texto respeita quem editou: lição mexida por pessoa (ou sem registro de como a IA a deixou) recebe SUGESTÃO.
 *  · O quiz não é alterado aqui (a tela decide o que fazer com a pergunta: V2); o veredito de cada pergunta fica gravado.
 * Nunca lança: falha nossa marca a lição como "falhou" e o relógio (app/api/estudo/verificar) a recolhe depois.
 */
import { achar, conferirTexto, trocar, type GenConferencia } from "@/lib/estudo/gerador/conferencia";
import { lerQuiz } from "@/lib/estudo/passos";
import type { NoEstudo } from "@/lib/estudo/tipos";
import { apurar, debater, type Apurada, type MembroVerificador } from "./debate";
import { MAX_TENTATIVAS, tetosDaVerificacao, type Tetos } from "./flag";
import { comoVoto, foraDaVerificacao, primeiroJuiz, resolvidaNoJuiz, type Caso } from "./juiz";
import { provasDoAcervo, type Acervo } from "./provas";
import { afirmacoesDoQuiz, hashDoTexto, separar } from "./separar";
import { PENDENCIA_VOLTA, listaDe, type Afirmacao, type EventoVerificacao, type FonteProva, type Julgada, type Orcamento, type Pendencia, type ProvasAchadas, type Veredito, type VotoMembro } from "./tipos";
import type { Prova } from "@/lib/estudo/gerador/conferencia";

export type AfirmacaoRow = {
  id: string; estudoId: string; noId: string; chave: string; tipo: string; texto: string; trecho: string; central: boolean; veredito: string;
  base?: string | null; pendencia?: string | null; fontes?: unknown; aposentadaEm?: Date | null;
};
export type VerificacaoRow = {
  id: string; estudoId: string; noId: string; estado: string; hashGerado?: string | null; hashVerificado?: string | null;
  tentativas: number; chamadas: number; chamadasDia?: unknown; proximaEm?: Date | null; updatedAt: Date;
};
export type VerificarDb = {
  estudo: { findUnique(a: { where: { id: string } }): Promise<{ id: string; ownerId: string; titulo: string; arvore: unknown } | null> };
  estudoArquivo: {
    findFirst(a: { where: { estudoId: string; chave: string } }): Promise<{ id: string; conteudo?: string | null } | null>;
    updateMany(a: { where: { id: string; conteudo: string }; data: { conteudo: string } }): Promise<{ count: number }>;
  };
  estudoAfirmacao: {
    findMany(a: { where: Record<string, unknown> }): Promise<AfirmacaoRow[]>;
    upsert(a: { where: { estudoId_noId_chave: { estudoId: string; noId: string; chave: string } }; create: Record<string, unknown>; update: Record<string, unknown> }): Promise<unknown>;
    updateMany(a: { where: Record<string, unknown>; data: Record<string, unknown> }): Promise<{ count: number }>;
  };
  estudoVerificacao: {
    findMany(a: { where: Record<string, unknown>; take?: number; orderBy?: Record<string, "asc" | "desc"> }): Promise<VerificacaoRow[]>;
    upsert(a: { where: { estudoId_noId: { estudoId: string; noId: string } }; create: Record<string, unknown>; update: Record<string, unknown> }): Promise<VerificacaoRow>;
    update(a: { where: { id: string }; data: Record<string, unknown> }): Promise<unknown>;
  };
};
export type DepsVerificar = {
  db: VerificarDb; agora?: () => number;
  /** o modelo principal: separa, é o VERIFICADOR da mesa, generaliza e julga às cegas cada troca */ gen: GenConferencia;
  /** os poucos artigos da enciclopédia sobre o assunto da lição, lidos uma vez (sem isto, vale só `provas`, afirmação por afirmação) */
  acervo?: (buscas: string[]) => Promise<Acervo>;
  /** a pausa antes de repetir uma busca que caiu (os testes não esperam) */ esperar?: (ms: number) => Promise<void>;
  /** quem veste o verificador, e a família do modelo principal (o acordo só vale entre famílias diferentes) */ verificador?: { nome: string; familia: string };
  /** os outros dois da mesa, em modelos de OUTRAS famílias: o especialista e o refutador */ membros: MembroVerificador[];
  provas(busca: string): Promise<ProvasAchadas>;
  /** artigos para o que é central ou proposta (opcional) */ artigos?(busca: string): Promise<Prova[]>;
  emitir?(e: EventoVerificacao): void;
  tetos?: Tetos;
};
export type Resultado = {
  estado: "feita" | "parcial" | "falhou" | "ja_verificada" | "sem_texto" | "teto" | "ocupada";
  resumo?: Record<Veredito, number>; chamadas: number; trocas: number; julgadas?: Julgada[];
};

/** quantas afirmações cada membro lê por lição (o resto espera o relógio) */
export const MAX_ESPECIALISTA = 120, MAX_REFUTADOR = 48;
const OCUPADA_MS = 20 * 60_000, ESPERAS_MS = [30 * 60_000, 3 * 3_600_000, 24 * 3_600_000];
const PUBLICAS = new Set(["fato", "numero", "definicao"]);
const diaDe = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const doDia = (r: Pick<VerificacaoRow, "chamadasDia">, dia: string): number => { const c = r.chamadasDia as { dia?: string; n?: number } | null; return c?.dia === dia ? Number(c.n) || 0 : 0; };

/** PURO: a lição sem o fim escrito pelo código ("## Referências" / "## Para ir além"), e esse fim */
export function cortarReferencias(texto: string): [string, string] {
  const i = texto.search(/\n+## (?:Referências|Para ir além)\s*\n/);
  return i < 0 ? [texto, ""] : [texto.slice(0, i), texto.slice(i)];
}

const PROMPT_GENERALIZAR =
  "Você corrige um livro didático de nível BÁSICO. Cada caso traz um TRECHO com uma afirmação que NÃO foi possível comprovar. Escreva o trecho INTEIRO de novo, de forma GERAL e VERDADEIRA: " +
  "tire só o detalhe que não se comprova (o número, o nome, a causa, a promessa) e diga o que é conhecimento estabelecido, no mesmo tamanho, tom e formato (markdown, fórmulas, negrito, [n]). " +
  'Nada de comentário sobre a correção, e nada de "talvez" ou "acredita-se". Responda SOMENTE JSON: {"trechos":[{"n":1,"novo":"..."}]}.';
async function generalizar(a: { titulo: string; estudo: string; gen: GenConferencia }, itens: { trecho: string; motivo: string }[]): Promise<(string | null)[]> {
  const user = `Lição "${a.titulo}" (estudo: ${a.estudo}).\n\n` + itens.map((x, i) => `### Caso ${i + 1}\nTRECHO:\n${x.trecho}\nO QUE NÃO SE COMPROVOU: ${x.motivo}`).join("\n\n");
  const l = listaDe(await a.gen<unknown>(PROMPT_GENERALIZAR, user, { temperature: 0.1, timeoutMs: 90_000 }).catch(() => null), "trechos") ?? [];
  return itens.map((_, i) => { const n = l.find((x) => Number(x.n) === i + 1)?.novo; return typeof n === "string" && n.trim() ? n.trim().slice(0, 3_000) : null; });
}

const PROMPT_ENCAIXAR =
  "Você conserta um livro didático. Cada caso traz um TRECHO com um erro de fato, O ERRO e O CERTO (como o Conselho o descreveu). Escreva o TRECHO de novo, para entrar no lugar EXATO do antigo: " +
  "o mesmo tamanho, tom e FORMATO (a linha de tabela continua linha de tabela, com as mesmas colunas; a fórmula continua fórmula, com os mesmos delimitadores; o item de lista continua item), mudando SÓ o que está errado. " +
  'Nada de comentário sobre a correção, nada de "na verdade" ou "e não". Responda SOMENTE JSON: {"trechos":[{"n":1,"novo":"..."}]}.';
/** a correção do Conselho vem como frase solta: aqui ela vira o trecho pronto para a troca (quem decide se entra é o julgamento às cegas) */
async function encaixar(a: { titulo: string; estudo: string; gen: GenConferencia }, itens: { trecho: string; motivo: string; certo: string }[]): Promise<(string | null)[]> {
  const user = `Lição "${a.titulo}" (estudo: ${a.estudo}).\n\n` + itens.map((x, i) => `### Caso ${i + 1}\nTRECHO:\n${x.trecho}\nO ERRO: ${x.motivo}\nO CERTO: ${x.certo}`).join("\n\n");
  const l = listaDe(await a.gen<unknown>(PROMPT_ENCAIXAR, user, { temperature: 0.1, timeoutMs: 90_000 }).catch(() => null), "trechos") ?? [];
  return itens.map((x, i) => { const n = l.find((y) => Number(y.n) === i + 1)?.novo; return typeof n === "string" && n.trim() && n.trim() !== x.trecho.trim() && n.length <= x.trecho.length * 2 + 120 ? n.trim() : null; });
}

const esperar = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
async function emLotes<T, R>(itens: T[], n: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < itens.length; i += n) out.push(...(await Promise.all(itens.slice(i, i + n).map(fn))));
  return out;
}

/** a ordem na mesa: o que alguém contradisse, o quiz, as propostas, as centrais, as contas, o resto */
const peso = (c: Caso, votos: VotoMembro[]) => (votos.some((v) => v.voto === "falsa") ? 0 : c.a.tipo === "quiz" ? 1 : c.a.tipo === "proposta" ? 2 : c.a.central ? 3 : c.a.tipo === "conta" ? 4 : votos.some((v) => v.voto === "incerta") ? 5 : 6);

export async function verificarLicao(deps: DepsVerificar, estudoId: string, noId: string): Promise<Resultado> {
  const { db } = deps, agora = deps.agora ?? Date.now, tetos = deps.tetos ?? tetosDaVerificacao(), ini = agora();
  const nada = (estado: Resultado["estado"]): Resultado => ({ estado, chamadas: 0, trocas: 0 });
  const estudo = await db.estudo.findUnique({ where: { id: estudoId } });
  const arvore = (Array.isArray(estudo?.arvore) ? estudo!.arvore : []) as NoEstudo[];
  const iFase = arvore.findIndex((m) => m.filhos?.some((l) => l.id === noId)), fase = arvore[iFase], licao = fase?.filhos.find((l) => l.id === noId);
  const arq = await db.estudoArquivo.findFirst({ where: { estudoId, chave: `ia:${noId}:texto` } });
  if (!estudo || !fase || !licao || !arq?.conteudo) return nada("sem_texto");
  const original = arq.conteudo, hashAtual = hashDoTexto(original);
  const v = await db.estudoVerificacao.upsert({ where: { estudoId_noId: { estudoId, noId } }, create: { estudoId, noId, estado: "pendente", hashGerado: null, hashVerificado: null, proximaEm: null }, update: {} });
  if (v.estado === "feita" && v.hashVerificado === hashAtual) return nada("ja_verificada");
  if (v.estado === "rodando" && agora() - v.updatedAt.getTime() < OCUPADA_MS) return nada("ocupada");
  // os tetos: por estudo e de todos os estudos, hoje
  const dia = diaDe(agora());
  const deHoje = await db.estudoVerificacao.findMany({ where: { updatedAt: { gte: new Date(`${dia}T00:00:00.000Z`) } } });
  const gastoTotal = deHoje.reduce((s, r) => s + doDia(r, dia), 0), gastoEstudo = deHoje.filter((r) => r.estudoId === estudoId).reduce((s, r) => s + doDia(r, dia), 0);
  const limite = Math.min(tetos.licao, tetos.estudoDia - gastoEstudo, tetos.dia - gastoTotal);
  if (limite < 8) {
    await db.estudoVerificacao.update({ where: { id: v.id }, data: { estado: v.estado === "rodando" ? "pendente" : v.estado, proximaEm: new Date(new Date(`${dia}T00:00:00.000Z`).getTime() + 24 * 3_600_000) } });
    return nada("teto");
  }
  const tentativas = v.tentativas + 1;
  await db.estudoVerificacao.update({ where: { id: v.id }, data: { estado: "rodando", tentativas } });
  let chamadas = 0;
  const fechar = async (estado: "feita" | "parcial" | "falhou", extra: Record<string, unknown> = {}) =>
    db.estudoVerificacao.update({ where: { id: v.id }, data: {
      estado, chamadas: v.chamadas + chamadas, chamadasDia: { dia, n: doDia(v, dia) + chamadas },
      proximaEm: estado === "feita" ? null : new Date(agora() + ESPERAS_MS[Math.min(tentativas, ESPERAS_MS.length) - 1]!), ...extra,
    } });
  try {
    const orc: Orcamento = { restante: () => limite - chamadas, gastar: (n) => { chamadas += n; } };
    const gen: GenConferencia = async (s, u, o) => { if (orc.restante() < 1) throw new Error("teto"); orc.gastar(1); return deps.gen(s, u, o); };
    const comum = { titulo: licao.titulo, estudo: estudo.titulo };
    const basico = iFase === 0 || /^fundamento/i.test(fase.titulo);
    const [corpo, cauda] = cortarReferencias(original);
    const quizArq = await db.estudoArquivo.findFirst({ where: { estudoId, chave: `ia:${noId}:quiz` } });

    // 1) separar
    const lido = await separar({ ...comum, texto: corpo, gen }), doTexto = lido?.afirmacoes;
    if (!lido || !doTexto) { await fechar("falhou"); return { estado: "falhou", chamadas, trocas: 0 }; }
    const todas: Afirmacao[] = [...doTexto, ...afirmacoesDoQuiz((quizArq?.conteudo && lerQuiz(quizArq.conteudo)) || [])];
    deps.emitir?.({ tipo: "inicio", noId, afirmacoes: todas.length });

    // 2) reaproveitar: o que esta lição já tem decidido, e o fato público já comprovado em outro estudo
    const minhas = (await db.estudoAfirmacao.findMany({ where: { estudoId, noId } })).filter((r) => !r.aposentadaEm);
    const decididas = new Map(minhas.filter((r) => r.veredito !== "em_revisao" || (!!r.pendencia && !PENDENCIA_VOLTA.has(r.pendencia as Pendencia))).map((r) => [r.chave, r]));
    const novas = todas.filter((a) => !decididas.has(a.chave));
    const publicas = novas.filter((a) => PUBLICAS.has(a.tipo)).map((a) => a.chave);
    const deOutros = publicas.length ? (await db.estudoAfirmacao.findMany({ where: { chave: { in: publicas }, veredito: "comprovado" } })).filter((r) => !r.aposentadaEm && !(r.estudoId === estudoId && r.noId === noId)) : [];
    const reuso = new Map(deOutros.map((r) => [r.chave, r]));
    const julgadas: Julgada[] = novas.filter((a) => reuso.has(a.chave)).map((a) => ({ ...a, veredito: "comprovado", base: "reuso", fontes: (Array.isArray(reuso.get(a.chave)!.fontes) ? reuso.get(a.chave)!.fontes : []) as FonteProva[], votos: [] }));

    // 3) provas (a conta é refeita, não pesquisada)
    type CasoV = Caso & { buscaOk: boolean };
    const buscadas = new Map<string, Promise<ProvasAchadas>>(); // a mesma busca não é feita duas vezes na lição
    const umaBusca = (b: string) => deps.provas(b).catch(() => ({ provas: [], ok: false }));
    // a busca que caiu (limite da enciclopédia, rede) é tentada mais uma vez, depois de um respiro
    const buscar = (b: string) => buscadas.get(b) ?? buscadas.set(b, umaBusca(b).then(async (r) => (r.ok ? r : (await (deps.esperar ?? esperar)(1_500), umaBusca(b))))).get(b)!;
    const aConferir = novas.filter((a) => !reuso.has(a.chave)), deFora = (a: Afirmacao) => a.central || a.tipo === "proposta";
    // o acervo: as buscas das centrais primeiro, depois as outras espalhadas pela lição
    const comBusca = aConferir.filter((a) => a.busca), passo = Math.max(1, Math.floor(comBusca.length / 5));
    const acervo = deps.acervo && comBusca.length ? await deps.acervo([...comBusca.filter((a) => a.central), ...comBusca.filter((_, i) => i % passo === 0)].map((a) => a.busca)).catch((): Acervo => ({ artigos: [], ok: false })) : null;
    const casos = await emLotes<Afirmacao, CasoV>(aConferir, 3, async (a) => {
      const [de, ate] = achar(corpo, a.trecho)[0] ?? [-1, -1];
      const contexto = de < 0 ? undefined : `${corpo.slice(Math.max(0, de - 320), de)}⟦TRECHO⟧${corpo.slice(ate, ate + 160)}`.replace(/\s+/g, " ").trim();
      if (!a.busca) return { a, provas: [], buscaOk: true, ...(contexto ? { contexto } : {}) };
      // com acervo, a busca afirmação por afirmação (web) fica só para o que é central ou é proposta
      const locais = acervo ? provasDoAcervo(acervo.artigos, a.busca) : [];
      const [p, art] = await Promise.all([!acervo || deFora(a) ? buscar(a.busca) : { provas: [], ok: true }, deFora(a) && deps.artigos ? deps.artigos(a.busca).catch(() => [] as Prova[]) : ([] as Prova[])]);
      return { a, provas: [...locais, ...p.provas, ...art].slice(0, 6), buscaOk: locais.length > 0 || art.length > 0 || ((acervo?.ok ?? true) && p.ok), ...(contexto ? { contexto } : {}) };
    });

    // 4) o verificador (modelo principal) lê tudo; o que ele fecha com fonte citada não segue adiante
    const quem = deps.verificador ?? { nome: "Verificador", familia: "principal" };
    const pv = await primeiroJuiz({ ...comum, gen }, casos), votos = new Map<string, VotoMembro[]>(casos.map((c) => [c.a.chave, []]));
    const emitirVoto = (c: Caso, voto: VotoMembro) => deps.emitir?.({ tipo: "voto", noId, chave: c.a.chave, afirmacao: c.a.texto, voto: { membro: voto.membro, papel: voto.papel, voto: voto.voto, porque: voto.porque } });
    let praMesa: CasoV[] = [];
    // o modelo principal não respondeu a NADA (provedor fora, crédito acabado): não é a mesa que decide sozinha; volta mais tarde
    if (casos.length && pv.every((x) => !x)) { await fechar("falhou"); return { estado: "falhou", chamadas, trocas: 0 }; }
    const fora = new Set<string>(); // o que o verificador disse que não é afirmação que se confira (dado de exemplo, frase sobre a lição)
    casos.forEach((c, i) => {
      const j = pv[i] ?? null, voto = j && comoVoto(j, quem), p = j && c.provas[j.prova - 1];
      if (foraDaVerificacao(c, j)) { fora.add(c.a.chave); return; }
      if (voto) { votos.get(c.a.chave)!.push(voto); emitirVoto(c, voto); }
      if (resolvidaNoJuiz(c, j) && p) julgadas.push({ ...c.a, veredito: "comprovado", base: "fonte", fontes: [{ titulo: p.titulo, ...(p.url ? { url: p.url } : {}), citacao: j!.citacao }], votos: [voto!] });
      else praMesa.push(c);
    });
    const ordenar = () => praMesa.sort((x, y) => peso(x, votos.get(x.a.chave)!) - peso(y, votos.get(y.a.chave)!));
    const ficaDeFora = (l: CasoV[]) => { for (const c of l) julgadas.push({ ...c.a, veredito: "em_revisao", pendencia: "teto", fontes: [], votos: votos.get(c.a.chave)! }); };
    const ouvir = async (papel: MembroVerificador["papel"], l: CasoV[]) =>
      debater({ ...comum, membros: deps.membros.filter((m) => m.papel === papel), orcamento: orc, aoVotar: (i, voto) => { votos.get(l[i]!.a.chave)!.push(voto); emitirVoto(l[i]!, voto); } }, l);

    // 5) a mesa: o especialista (outra família) lê o que sobrou; o fato simples em que os dois concordam fecha aqui
    ordenar(); ficaDeFora(praMesa.slice(MAX_ESPECIALISTA)); praMesa = praMesa.slice(0, MAX_ESPECIALISTA);
    await ouvir("especialista", praMesa);
    const noTexto: { c: CasoV; ap: Apurada; votos: VotoMembro[] }[] = [];
    const fecharNaMesa = (c: CasoV) => {
      const vs = votos.get(c.a.chave)!, ap = apurar(c, vs, { buscaOk: c.buscaOk, basico, semOrcamento: orc.restante() < 1 });
      if (ap.acao && c.a.tipo !== "quiz") { noTexto.push({ c, ap, votos: vs }); return; }
      const { acao, correcao, motivo, ...resto } = ap;
      // o quiz não é mexido aqui: fica a sugestão (resposta errada) ou a espera (pergunta que cobra o que não se comprova)
      const espera = acao ? { pendencia: acao === "corrigir" ? "sugestao" as const : "fundamento" as const } : {};
      julgadas.push({ ...c.a, ...resto, votos: vs, ...espera, ...(acao || (c.a.tipo === "quiz" && resto.veredito === "em_revisao" && motivo) ? { correcao: { de: c.a.trecho, para: correcao ?? "", motivo: motivo ?? "", aplicada: false } } : {}) });
    };
    const simples = (c: CasoV) => !c.a.central && PUBLICAS.has(c.a.tipo) && votos.get(c.a.chave)!.length === 2 && votos.get(c.a.chave)!.every((v) => v.voto === "verdadeira")
      && apurar(c, votos.get(c.a.chave)!, { buscaOk: c.buscaOk, basico }).veredito === "comprovado";
    praMesa.filter(simples).forEach(fecharNaMesa);
    praMesa = praMesa.filter((c) => !julgadas.some((j) => j.chave === c.a.chave));
    // … e o refutador (uma terceira família) tenta derrubar o resto: central, proposta, conta, quiz e toda divergência
    ordenar(); ficaDeFora(praMesa.slice(MAX_REFUTADOR)); praMesa = praMesa.slice(0, MAX_REFUTADOR);
    const naMesa = praMesa;
    await ouvir("refutador", naMesa);
    naMesa.forEach(fecharNaMesa);

    // 6) o texto: corrigir o que é falso e, no nível básico, generalizar o que não se comprova
    let texto = corpo;
    const editada = !v.hashGerado || v.hashGerado !== hashAtual; // uma pessoa mexeu (ou não sabemos como a IA deixou): só sugestão
    const fecharCaso = (x: (typeof noTexto)[number], r: { aplicada: boolean; para: string; pendencia?: Pendencia }) => julgadas.push({
      ...x.c.a, veredito: r.aplicada ? "corrigido" : "em_revisao", ...(r.pendencia ? { pendencia: r.pendencia } : {}), fontes: x.ap.fontes, votos: x.votos,
      correcao: { de: x.c.a.trecho, para: r.para, motivo: x.ap.motivo ?? "", aplicada: r.aplicada },
    });
    const aGeneralizar = noTexto.filter((x) => x.ap.acao === "generalizar"), aCorrigir = noTexto.filter((x) => x.ap.acao === "corrigir");
    const gerais = aGeneralizar.length ? await generalizar({ ...comum, gen }, aGeneralizar.map((x) => ({ trecho: x.c.a.trecho, motivo: x.ap.motivo ?? "" }))) : [];
    if (editada) {
      aCorrigir.forEach((x) => fecharCaso(x, { aplicada: false, para: x.ap.correcao ?? "", pendencia: "sugestao" }));
      aGeneralizar.forEach((x, i) => fecharCaso(x, { aplicada: false, para: gerais[i] ?? "", pendencia: gerais[i] ? "sugestao" : "fundamento" }));
    } else {
      // a troca do que é falso passa pelo MESMO julgamento às cegas da conferência (dois juízes, ordens trocadas)
      const prontas = aCorrigir.length ? await encaixar({ ...comum, gen }, aCorrigir.map((x) => ({ trecho: x.c.a.trecho, motivo: x.ap.motivo ?? "", certo: x.ap.correcao ?? "" }))) : [];
      aCorrigir.forEach((x, i) => { if (prontas[i]) x.ap = { ...x.ap, correcao: prontas[i]! }; });
      const apontadas = aCorrigir.filter((x) => x.ap.correcao && trocar(texto, x.c.a.trecho, x.ap.correcao) !== null);
      const r = apontadas.length ? await conferirTexto({ ...comum, texto, gen, fontes: [], provas: async (b) => [...(acervo ? provasDoAcervo(acervo.artigos, b) : []), ...(await buscar(b)).provas],
        apontadas: apontadas.map((x) => ({ trecho: x.c.a.trecho, problema: x.ap.motivo ?? "", correcao: x.ap.correcao!, busca: x.c.a.busca })) }) : null;
      if (r) texto = r.texto;
      for (const x of aCorrigir) {
        const saiu = !!r && apontadas.includes(x) && !achar(texto, x.c.a.trecho).length;
        fecharCaso(x, saiu ? { aplicada: true, para: r!.trocas.find((t) => t.de.includes(x.c.a.trecho) || x.c.a.trecho.includes(t.de))?.para ?? x.ap.correcao! } : { aplicada: false, para: x.ap.correcao ?? "", pendencia: "correcao" });
      }
      aGeneralizar.forEach((x, i) => {
        const novo = gerais[i] && gerais[i]!.length <= x.c.a.trecho.length * 2 + 80 ? trocar(texto, x.c.a.trecho, gerais[i]!) : null;
        if (novo) texto = novo;
        fecharCaso(x, novo ? { aplicada: true, para: gerais[i]! } : { aplicada: false, para: gerais[i] ?? "", pendencia: "fundamento" });
      });
    }
    let trocas = julgadas.filter((j) => j.correcao?.aplicada).length;
    if (texto !== corpo && !(await db.estudoArquivo.updateMany({ where: { id: arq.id, conteudo: original }, data: { conteudo: texto + cauda } })).count) {
      // alguém editou a lição enquanto a mesa votava: nada é trocado, fica a sugestão
      for (const j of julgadas) if (j.correcao?.aplicada) { j.veredito = "em_revisao"; j.pendencia = "sugestao"; j.correcao = { ...j.correcao, aplicada: false }; }
      texto = corpo; trocas = 0;
    }

    // 7) gravar (nada é apagado: o que saiu da lição é aposentado)
    const em = new Date(agora());
    for (const j of julgadas) {
      const campos = {
        tipo: j.tipo, texto: j.texto, trecho: j.trecho, quizIndice: j.quizIndice ?? null, central: j.central, veredito: j.veredito, base: j.base ?? null, pendencia: j.pendencia ?? null,
        fontes: j.fontes, votos: j.votos, suposicao: j.suposicao ?? null, correcao: j.correcao ?? null, verificadoEm: j.veredito === "em_revisao" ? null : em, aposentadaEm: null,
      };
      await db.estudoAfirmacao.upsert({ where: { estudoId_noId_chave: { estudoId, noId, chave: j.chave } }, create: { estudoId, noId, chave: j.chave, ...campos }, update: campos });
      deps.emitir?.({ tipo: "veredito", noId, chave: j.chave, afirmacao: j.texto, veredito: j.veredito, ...(j.pendencia ? { pendencia: j.pendencia } : {}) });
    }
    // memória ligada a obras (ligada por padrão; MEMORIA_OBRAS=0 desliga): o que o Conselho comprovou ou corrigiu vira apoio na obra, para o dono do estudo. Nunca derruba a verificação
    /* em segundo plano: um banco lento não segura a entrega */ void Promise.all([import("@/lib/obras/server"), import("@/lib/obras/apanhar")])
      .then(([o, a]) => o.memoriaObrasOn() ? o.registrarApoios(estudo.ownerId, a.apoiosDoConselho(julgadas.map((j) => ({ id: `${estudoId}:${noId}:${j.chave}`, estudoId, noId, texto: j.texto, veredito: j.veredito, base: j.base ?? null, fontes: j.fontes })))) : 0)
      .catch(() => 0);
    const atuais = new Set(todas.map((a) => a.chave));
    const velhas = minhas.filter((r) => !atuais.has(r.chave) && r.veredito !== "corrigido").map((r) => r.id);
    if (velhas.length) await db.estudoAfirmacao.updateMany({ where: { id: { in: velhas } }, data: { aposentadaEm: em } });

    const resumo: Record<Veredito, number> = { comprovado: 0, corrigido: 0, suposicao: 0, em_revisao: 0 };
    for (const j of julgadas) resumo[j.veredito]++;
    for (const a of todas) { const r = decididas.get(a.chave); if (r && r.veredito in resumo) resumo[r.veredito as Veredito]++; }
    const volta = lido.semLer > 0 || julgadas.some((j) => j.pendencia && PENDENCIA_VOLTA.has(j.pendencia));
    const estado = volta && tentativas < MAX_TENTATIVAS ? "parcial" : "feita", hashNovo = hashDoTexto(texto + cauda);
    await fechar(estado, { resumo, ...(estado === "feita" ? { hashVerificado: hashNovo } : {}), ...(!editada ? { hashGerado: hashNovo } : {}) });
    deps.emitir?.({ tipo: "fim", noId, resumo, chamadas });
    console.info("[estudo-verificar]", JSON.stringify({ estudoId, noId, estado, ...resumo, afirmacoes: todas.length, foraDaVerificacao: fora.size, pedacosSemLer: lido.semLer, buscasCaidas: casos.filter((c) => !c.buscaOk).length, naMesa: naMesa.length, trocas, chamadas, ms: agora() - ini }));
    return { estado, resumo, chamadas, trocas, julgadas };
  } catch (e) {
    console.warn("[estudo-verificar] falhou:", estudoId, noId, (e as Error)?.message);
    await fechar("falhou").catch(() => undefined);
    return { estado: "falhou", chamadas, trocas: 0 };
  }
}

/** a lição acabou de ser gerada: guarda como a IA a deixou (é o que separa "a IA escreveu" de "uma pessoa editou") e deixa pendente */
export async function registrarLicaoGerada(db: Pick<VerificarDb, "estudoVerificacao">, estudoId: string, noId: string, texto: string): Promise<void> {
  const hashGerado = hashDoTexto(texto);
  await db.estudoVerificacao.upsert({ where: { estudoId_noId: { estudoId, noId } }, create: { estudoId, noId, estado: "pendente", hashGerado, hashVerificado: null, proximaEm: null }, update: { hashGerado, estado: "pendente", proximaEm: null } });
}
