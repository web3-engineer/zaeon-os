/**
 * lib/estudo/gerador/licao — o CONTEÚDO de uma lição do estudo gerado (o que a fila `estudo-gerar` faz, uma lição
 * por job): texto, diagrama, quiz de 5, os visuais e, no domínio código, um exemplo que roda. Três chamadas: a lição em
 * markdown (estrutura e regras em ./didatica), o quiz em JSON a partir do texto pronto e a escolha do que a lição mostra
 * (./visual), a partir dos dois. Entre a escrita e o quiz, e de novo depois do quiz, a conferência de fatos (./conferencia). Os arquivos entram com chave
 * `ia:<noId>:<tipo>` (dedupe: repetir o job não duplica) e o TEXTO é o último gravado — ele é a marca de "feita".
 * A contagem (`geracao.prontas/falharam`, e daí feitas/falhas/pronto) é idempotente: ver `marcar`.
 */
import type { GenJson } from "@/lib/map/gatekeeper";
import { criarArquivo, type EstudoDb, type EstudoRow } from "@/lib/estudo/server";
import { lugaresEmMarkdown, temTrecho } from "@/lib/estudo/passos";
import type { NoEstudo } from "@/lib/estudo/tipos";
import { adaptadorDe } from "./adaptadores";
import type { Geracao } from "./criar";
import { ErroGerador, gerarForte, gerarForteTexto } from "./modelo";
import { PROMPT_QUIZ, avaliarLicao, ehIntroducao, embaralharQuiz, licaoDoMarkdown, nomeDoArquivoDaLicao, normalizarQuiz, promptDaIntroducao, promptDaLicao, recadoDasFaltas, type Quiz } from "./didatica";
import { buscarFontes, fontesNoPedido, secaoDeReferencias, semReferenciasDoModelo, type Fonte } from "./referencias";
import type { VideoAchado } from "./video";
import { areaDaLicao, ESCRITA_DA_AREA, type Area } from "./area";
import type { VisualPronto } from "./visual";
import { ehDominio } from "./tipos";
import { PENSAR_DA_CONFERENCIA, conferenciaLigada, conferirQuiz, conferirTexto, provasDoFato, type GenConferencia, type Prova } from "./conferencia";

export type ConteudoLicao = {
  texto: string;
  diagrama?: string;
  quiz: Quiz;
  codigo?: { lang: "tsx" | "python"; fonte: string };
};

export type LicaoDb = Pick<EstudoDb, "estudo" | "estudoArquivo"> & {
  $runCommandRaw(cmd: Record<string, unknown>): Promise<unknown>;
};
type Avisar = (evento: string, dados: object) => Promise<void>;

/** o teto da conferência (em geral leva 10 a 20 s); o do quiz fica guardado de dentro dele */
const CONFERIR_MS = 180_000, CONFERIR_QUIZ_MS = 60_000;
const RESUMOS = 6;
const FASES_COM_CODIGO = new Set(["Prova de conceito", "Produto"]);

const LETRAS = "abcde";
export function quizEmMarkdown(q: ConteudoLicao["quiz"]): string {
  const perguntas = q.map((x, i) => `${i + 1}. ${x.pergunta}\n${x.opcoes.map((o, j) => `   ${LETRAS[j]}) ${o}`).join("\n")}`).join("\n\n");
  const gabarito = q.map((x, i) => `${i + 1}. ${LETRAS[x.certa]}${x.porque ? ` — ${x.porque}` : ""}`).join("\n");
  return `# Quiz\n\n${perguntas}\n\n<details><summary>Gabarito</summary>\n\n${gabarito}\n\n</details>\n${lugaresEmMarkdown(q)}`;
}

/** número vindo do $runCommandRaw: o Prisma pode devolver Extended JSON ({ $numberInt: "2" }, { $numberLong }, { $numberDouble }) */
export function numeroMongo(x: unknown): number {
  if (typeof x === "number") return x;
  if (x && typeof x === "object") {
    const o = x as Record<string, unknown>;
    const v = o.$numberInt ?? o.$numberLong ?? o.$numberDouble;
    if (v !== undefined) return Number(v);
  }
  return typeof x === "string" ? Number(x) : NaN;
}
const listaMongo = (x: unknown): string[] => (Array.isArray(x) ? x.filter((i): i is string => typeof i === "string") : []);

/**
 * marca a lição em geracao.prontas (feita) ou geracao.falharam (desistiu) — $addToSet: repetir não conta duas vezes,
 * então o job que cai DEPOIS de gravar o texto completa a contagem na repetição (o caminho "ja_tinha" chama isto
 * de novo). As contas saem do TAMANHO das listas (não dependem de como o número volta do Mongo); `feitas`/`falhas`
 * sobem com $max (duas lições terminando juntas nunca baixam o número) e o "pronto" é condicional ao "gerando".
 */
async function marcar(db: LicaoDb, estudoId: string, noId: string, lista: "prontas" | "falharam", agora = Date.now()): Promise<Geracao | null> {
  const _id = { $oid: estudoId };
  const r = (await db.$runCommandRaw({
    findAndModify: "estudos", query: { _id },
    update: { $addToSet: { [`geracao.${lista}`]: noId }, $set: { "geracao.tocadaEm": agora } }, new: true, fields: { geracao: 1 },
  })) as { value?: { geracao?: Record<string, unknown> } | null } | null;
  const bruto = r?.value?.geracao;
  if (!bruto) return null;
  const prontas = listaMongo(bruto.prontas), falharam = listaMongo(bruto.falharam);
  const total = numeroMongo(bruto.total);
  const feitas = prontas.length, falhas = falharam.length;
  const acabou = Number.isFinite(total) && feitas + falhas >= total;
  const estado = bruto.estado === "gerando" && acabou ? "pronto" : (bruto.estado as Geracao["estado"]);
  await db.$runCommandRaw({ update: "estudos", updates: [
    { q: { _id }, u: { $max: { "geracao.feitas": feitas, "geracao.falhas": falhas } } },
    ...(estado === "pronto" && bruto.estado === "gerando" ? [{ q: { _id, "geracao.estado": "gerando" }, u: { $set: { "geracao.estado": "pronto" } } }] : []),
  ] });
  // aviso para fora na virada para pronto: só as contagens (duas lições terminando juntas podem avisar duas vezes)
  if (estado === "pronto" && bruto.estado === "gerando") void import("@/lib/agent/avisosDeFora-boot").then((m) => m.avisar("estudo.pronto", { total, falhas })).catch(() => null);
  return { estado, total, feitas, falhas, prontas, falharam, ordem: listaMongo(bruto.ordem), objetivos: {} };
}

/** sem notícia de nenhuma lição há este tempo, o estudo "gerando" é dado como parado (o processo caiu). dez/2026: 15 min — a lição agora é um capítulo (busca de fontes + até 3 escritas de 150 s) */
export const PARADA_MS = 15 * 60_000;

/**
 * a geração parou (o web reiniciou no meio do inline, um job sumiu): quem abre o estudo a retoma. Só UMA leitura
 * reserva (findAndModify condicional em tocadaEm) e põe na fila as lições que ainda não estão em prontas/falharam
 * — o dedupe por chave deixa repetir sem duplicar. true = retomou.
 */
export async function retomarSeParada(
  db: LicaoDb, estudoId: string, geracao: unknown,
  deps: { agora?: number; enfileirar?: (estudoId: string, ordem: string[]) => Promise<unknown> } = {},
): Promise<boolean> {
  const g = geracao as Record<string, unknown> | null;
  if (!g || g.estado !== "gerando") return false;
  const agora = deps.agora ?? Date.now();
  const tocada = numeroMongo(g.tocadaEm);
  if (Number.isFinite(tocada) && agora - tocada < PARADA_MS) return false;
  const limite = agora - PARADA_MS;
  const r = (await db.$runCommandRaw({
    findAndModify: "estudos",
    query: { _id: { $oid: estudoId }, "geracao.estado": "gerando", ...(Number.isFinite(tocada) ? { "geracao.tocadaEm": { $lt: limite } } : {}) },
    update: { $set: { "geracao.tocadaEm": agora } }, new: true, fields: { geracao: 1 },
  })) as { value?: { geracao?: Record<string, unknown> } | null } | null;
  const atual = r?.value?.geracao;
  if (!atual) return false;
  const feitas = new Set([...listaMongo(atual.prontas), ...listaMongo(atual.falharam)]);
  const faltam = listaMongo(atual.ordem).filter((id) => !feitas.has(id));
  if (!faltam.length) return false;
  const enfileirar = deps.enfileirar ?? (await import("@/lib/queue/estudoGerar")).enfileirarGeracao;
  await enfileirar(estudoId, faltam);
  console.warn("[estudo-gerar] geração parada retomada:", estudoId, faltam.length, "lições");
  return true;
}

async function avisarPadrao(estudoId: string): Promise<Avisar> {
  const { triggerSafe } = await import("@/lib/collab/realtime");
  const { canalDoEstudo } = await import("@/lib/estudo/gente");
  return (evento, dados) => triggerSafe(canalDoEstudo(estudoId), evento, dados);
}

const placar = (g: Geracao) => ({ estado: g.estado, total: g.total, feitas: g.feitas, falhas: g.falhas });

/** a lição falhou de vez (tentativas esgotadas): conta a falha, pra o estudo não ficar "gerando" pra sempre */
export async function contarFalha(db: LicaoDb, estudoId: string, noId: string, avisar?: Avisar): Promise<void> {
  try {
    const g = await marcar(db, estudoId, noId, "falharam");
    if (g) await (avisar ?? (await avisarPadrao(estudoId)))("geracao", placar(g));
  } catch (e) { console.warn("[estudo-gerar] não contei a falha:", estudoId, noId, (e as Error)?.message); }
}

/** a lição em markdown (gerarForteTexto); o quiz em JSON (gerarForte) */
export type GenTexto = (system: string, user: string, opts?: { temperature?: number; timeoutMs?: number; maxOutputTokens?: number }) => Promise<string>;

export async function gerarLicao(deps: { db: LicaoDb; gen?: GenJson; escrever?: GenTexto; avisar?: Avisar; rand?: () => number;
  /** `chave` = lição-chave: vídeo curado */ video?: (licao: string, estudo: string, chave: boolean) => Promise<VideoAchado | null>;
  /** o que a lição mostra (padrão: a IA escolhe e as fontes conferem, ./visual) */ visuais?: (l: { titulo: string; estudo: string; texto: string; quiz: Quiz; area: Area; diagrama?: string }) => Promise<VisualPronto[]>;
  /** quem confere os fatos do texto e do quiz (padrão: o modelo pensando mais + provas da Wikipédia/web; null = não confere) */ conferencia?: { gen: GenConferencia; provas: (busca: string) => Promise<Prova[]> } | null;
  /** a última lição de um módulo ficou pronta (padrão: o 3D do módulo, ./visual3d, só com ESTUDO_VISUAL3D=1) */ aoFecharModulo?: (m: { estudoId: string; noId: string; estudo: string; modulo: string; licoes: { titulo: string; objetivo?: string }[] }) => Promise<unknown>;
  /** a lição ficou pronta: o Conselho a verifica em segundo plano (padrão: lib/queue/estudoVerificar, só com ESTUDO_VERIFICAR=1) */ aoGerar?: (estudoId: string, noId: string, texto: string) => Promise<unknown>;
  /** as fontes reais da lição (padrão: a busca acadêmica de lib/scholar); [] = sem citação */ fontes?: (licao: string, tema: string, dominio?: string) => Promise<Fonte[]> }, estudoId: string, noId: string): Promise<"feita" | "ja_tinha"> {
  const { db } = deps;
  const chave = (tipo: string) => `ia:${noId}:${tipo}`;
  // já feita (job repetido): só garante a contagem — o job anterior pode ter caído entre o texto e o contador
  if (await db.estudoArquivo.findFirst({ where: { estudoId, chave: chave("texto") } })) { await marcar(db, estudoId, noId, "prontas"); return "ja_tinha"; }
  const estudo = await db.estudo.findUnique({ where: { id: estudoId } }) as (EstudoRow & { dominio?: string | null; geracao?: unknown }) | null;
  if (!estudo) throw new Error(`estudo ${estudoId} não existe`);
  const geracao = (estudo.geracao ?? null) as Geracao | null;
  const arvore = (Array.isArray(estudo.arvore) ? estudo.arvore : []) as NoEstudo[];
  const fase = arvore.find((m) => m.filhos.some((l) => l.id === noId));
  const licao = fase?.filhos.find((l) => l.id === noId);
  if (!fase || !licao) throw new Error(`lição ${noId} não está no estudo ${estudoId}`);
  const ad = adaptadorDe(ehDominio(estudo.dominio) ? estudo.dominio : "geral");
  // dez/2026: a 1ª lição da trilha é a INTRODUÇÃO do estudo (o capítulo 1: história, mapa, vocabulário), com prompt próprio
  const introducao = arvore[0]?.filhos[0]?.id === noId && ehIntroducao(licao.titulo);
  const area = areaDaLicao(licao.titulo, estudo.titulo);
  // na engenharia reversa o trabalho é no Ghidra e nas ferramentas: o exemplo que roda no navegador não serve
  const comCodigo = !introducao && ad.codigoRoda && area !== "reversa" && FASES_COM_CODIGO.has(fase.titulo);

  // o contexto: a trilha inteira (com os objetivos) e o começo das lições já prontas antes desta
  const objetivos = geracao?.objetivos ?? {};
  const trilha = arvore.map((m) => `## ${m.titulo}\n${m.filhos.map((l) => `- ${l.titulo}${objetivos[l.id] ? `: ${objetivos[l.id]}` : ""}${l.id === noId ? "  ← ESTA LIÇÃO" : ""}`).join("\n")}`).join("\n");
  const ordem = geracao?.ordem ?? arvore.flatMap((m) => m.filhos.map((l) => l.id));
  const antes = new Set(ordem.slice(0, Math.max(0, ordem.indexOf(noId))));
  const prontas = (await db.estudoArquivo.findMany({ where: { estudoId, origem: "ia" } }))
    .filter((a) => a.chave.endsWith(":texto") && antes.has(a.noId))
    .sort((a, b) => ordem.indexOf(a.noId) - ordem.indexOf(b.noId))
    .slice(-RESUMOS);
  const titulos = new Map(arvore.flatMap((m) => m.filhos.map((l) => [l.id, l.titulo] as const)));
  const resumo = prontas.map((a) => `- ${titulos.get(a.noId) ?? ""}: ${String(a.conteudo ?? "").split("\n").find((l) => l.trim()) ?? ""}`).join("\n");

  // dez/2026 (o molde do STORM): as fontes reais vêm ANTES da escrita; o modelo cita pelo número e o código monta as Referências
  const fontes = await (deps.fontes ?? buscarFontes)(licao.titulo, estudo.titulo, estudo.dominio ?? undefined).catch(() => [] as Fonte[]);
  const user = `Tema do estudo: ${estudo.titulo}\nFase: ${fase.titulo}\nLição: ${licao.titulo}${objetivos[noId] ? ` — ${objetivos[noId]}` : ""}\n\nA trilha inteira:\n${trilha}` +
    (resumo ? `\n\nO começo das lições já prontas:\n${resumo}` : "") +
    (fontes.length ? `\n\n${fontesNoPedido(fontes)}` : "\n\n(A busca acadêmica não achou fontes para esta lição: não cite números e não invente referências.)");
  const quem = { userId: estudo.ownerId };
  const escrever: GenTexto = deps.escrever ?? ((s, u, o) => gerarForteTexto(s, u, { timeoutMs: o?.timeoutMs ?? 90_000, ...quem, fase: "licao", temperature: o?.temperature, maxOutputTokens: o?.maxOutputTokens }));
  const gen: GenJson = deps.gen ?? (<T,>(s: string, u: string, o?: { temperature?: number; timeoutMs?: number }) => gerarForte<T>(s, u, { timeoutMs: o?.timeoutMs ?? 60_000, ...quem, fase: "quiz", temperature: o?.temperature, maxOutputTokens: 3_000 }));

  // 1) a lição: markdown com a estrutura de professor (curta demais / sem seções = de novo)
  const daArea = ESCRITA_DA_AREA[area] ? `${ad.promptLicao}\n${ESCRITA_DA_AREA[area]}` : ad.promptLicao;
  const system = introducao ? promptDaIntroducao(daArea) : promptDaLicao(daArea, comCodigo);
  const avaliar = (t: string) => avaliarLicao(t, { fontes: fontes.length, introducao });
  // O MÉTODO (./didatica): a lição só passa se for explicação de verdade, com o desenho dentro e exemplo resolvido.
  // O que falta volta para o modelo na tentativa seguinte, dito com todas as letras. Na 3ª, a melhor que tiver corpo serve.
  let l = null as ReturnType<typeof licaoDoMarkdown>;
  let recado = "";
  for (let i = 0; i < 3; i++) {
    // o capítulo é longo (1.800–2.800 palavras): mais tokens e mais tempo que a lição curta de antes
    const tentativa = licaoDoMarkdown(await escrever(system, recado ? `${user}\n\n${recado}` : user, { temperature: 0.5, timeoutMs: 150_000, maxOutputTokens: 16_000 }), comCodigo);
    if (!tentativa) { recado = recadoDasFaltas(["curta"]); continue; }
    tentativa.texto = semReferenciasDoModelo(tentativa.texto);
    const faltas = avaliar(tentativa.texto);
    if (!l || faltas.length < avaliar(l.texto).length) l = tentativa;
    if (!faltas.length) break;
    recado = recadoDasFaltas(faltas);
  }
  if (!l) throw new ErroGerador("formato");
  // 1b) os fatos: o que está errado sai AQUI, porque o quiz e os visuais nascem deste texto
  const conferencia = deps.conferencia !== undefined ? deps.conferencia : conferenciaLigada() ? {
    gen: (<T,>(s: string, u: string, o?: { temperature?: number; timeoutMs?: number }) => gerarForte<T>(s, u, { timeoutMs: o?.timeoutMs ?? 90_000, ...quem, fase: "conferir", temperature: o?.temperature, maxOutputTokens: 16_000, pensar: PENSAR_DA_CONFERENCIA })) as GenConferencia,
    provas: provasDoFato,
  } : null;
  const fim = Date.now() + CONFERIR_MS;
  const daLicao = { titulo: licao.titulo, estudo: estudo.titulo, fontes };
  const doTexto = conferencia && await conferirTexto({ ...daLicao, ...conferencia, texto: l.texto, resta: () => fim - Date.now() - CONFERIR_QUIZ_MS });
  if (doTexto?.trocas.length) l = { ...l, texto: doTexto.texto, ...(l.diagrama ? { diagrama: doTexto.texto.match(/```mermaid[^\n]*\n([\s\S]*?)```/)?.[1]?.trim() ?? l.diagrama } : {}) };
  // as Referências (as citadas, na numeração do texto) e o "Para ir além", escritas aqui a partir do que a busca achou
  const refs = secaoDeReferencias(l.texto, fontes);
  if (refs) l = { ...l, texto: `${l.texto}\n\n${refs}` };
  // 2) o quiz, do texto que ficou (não do que o modelo "ia" escrever): frio, resolve antes de marcar a certa
  const pedidoQuiz = `Lição "${licao.titulo}" (estudo: ${estudo.titulo}):\n\n${l.texto}`;
  let quiz: Quiz | null = null;
  for (let i = 0; i < 2 && !quiz; i++) quiz = normalizarQuiz(await gen<unknown>(PROMPT_QUIZ, pedidoQuiz, { temperature: 0.2, timeoutMs: 60_000 }));
  if (!quiz) throw new ErroGerador("formato");
  if (conferencia && doTexto) {
    const q = await conferirQuiz({ ...daLicao, ...conferencia, texto: l.texto, quiz, resta: () => fim - Date.now() });
    if (!q.quiz.length) throw new ErroGerador("formato");
    quiz = q.quiz;
    console.info("[estudo-conferir]", JSON.stringify({ estudoId, noId, texto: doTexto.conferido, trocas: doTexto.trocas.length, duvidas: doTexto.duvidas.length, quiz: q.conferido, corrigidas: q.corrigidas, trocadas: q.trocadas, removidas: q.removidas }));
  }
  // trecho que não está no texto (o modelo parafraseou) sai: a sala acha o lugar pelo assunto
  const texto = l.texto;
  const comLugar = quiz.map(({ trecho, ...q }) => (temTrecho(texto, trecho) ? { ...q, trecho } : q));
  const c: ConteudoLicao = { ...l, quiz: embaralharQuiz(comLugar, deps.rand) };

  // 3) o que a lição MOSTRA: escolhido a partir do texto e das perguntas prontos, conferido na fonte. Sem visual não há lição
  // pronta: isto vem antes de gravar o texto, e a escolha sempre devolve pelo menos um
  const visuais = await (deps.visuais ?? (async (x) => {
    const { escolherVisuais, fontesDeVisual } = await import("./visual");
    const escolher: GenJson = deps.gen ?? (<T,>(s: string, u: string, o?: { temperature?: number; timeoutMs?: number }) => gerarForte<T>(s, u, { timeoutMs: o?.timeoutMs ?? 90_000, ...quem, fase: "visual", temperature: o?.temperature, maxOutputTokens: 8_000 }));
    // o modelo 3D sob medida (ESTUDO_VISUAL3D=1): a mesma descrição de cena do fim do módulo, menor, para o painel da lição
    const { visual3dLigado, gerarCenaDaLicao, TEMPO_DA_CENA_DA_LICAO } = await import("./visual3d");
    const daCena: GenJson = deps.gen ?? (<T,>(s: string, u: string, o?: { temperature?: number; timeoutMs?: number }) => gerarForte<T>(s, u, { timeoutMs: o?.timeoutMs ?? TEMPO_DA_CENA_DA_LICAO, ...quem, fase: "visual3d-licao", temperature: o?.temperature, maxOutputTokens: 12_000 }));
    return escolherVisuais({ ...x, gen: escolher, fontes: { ...(await fontesDeVisual(estudo.ownerId)), ...(visual3dLigado() ? { cena: (p: Parameters<typeof gerarCenaDaLicao>[1]) => gerarCenaDaLicao(daCena, p) } : {}) } });
  }))({ titulo: licao.titulo, estudo: estudo.titulo, texto, quiz: comLugar, area, diagrama: l.diagrama });

  const base = { estudoId, noId, origem: "ia" as const, autorId: estudo.ownerId };
  const edb = db as unknown as EstudoDb;
  const gravar = async (a: Omit<Parameters<typeof criarArquivo>[1], keyof typeof base>) => {
    const r = await criarArquivo(edb, { ...base, ...a });
    if (!r.ok) throw new Error(`não gravei ${a.chave}: ${r.motivo}`);
    return r;
  };
  for (const [i, v] of visuais.entries()) await gravar({ ...v, chave: chave(`visual:${i + 1}`) });
  // os arquivos levam o título da lição (nada de "Diagrama.diagrama" repetido em toda lição); o desenho mora DENTRO da explicação
  await gravar({ nome: nomeDoArquivoDaLicao(licao.titulo, "Quiz"), tipo: "texto", conteudo: quizEmMarkdown(c.quiz), chave: chave("quiz") });
  if (comCodigo && c.codigo) {
    await gravar({ nome: nomeDoArquivoDaLicao(licao.titulo, "Exemplo", c.codigo.lang === "tsx" ? ".tsx" : ".py"), tipo: "codigo", conteudo: c.codigo.fonte, lang: c.codigo.lang, chave: chave("codigo") });
  }
  // o vídeo é um extra: só entra se a busca achar um de verdade (nunca link inventado) e nunca derruba a lição
  const buscarVideo = deps.video ?? (async (li: string, es: string, ch: boolean) => (await import("./video")).melhorVideo(li, es, ch));
  const video = await buscarVideo(licao.titulo, estudo.titulo, !!geracao?.chave?.includes(noId)).catch(() => null);
  if (video) {
    const { conteudoDoVideo } = await import("./video");
    await gravar({ nome: nomeDoArquivoDaLicao(licao.titulo, "Vídeo"), tipo: "texto", conteudo: conteudoDoVideo(video), chave: chave("video") }).catch((e) => console.warn("[estudo-gerar] vídeo não gravado:", (e as Error)?.message));
  }
  const t = await gravar({ nome: nomeDoArquivoDaLicao(licao.titulo), tipo: "texto", conteudo: c.texto, chave: chave("texto") });
  if (!t.novo) { await marcar(db, estudoId, noId, "prontas"); return "ja_tinha"; } // outro worker terminou a mesma lição junto

  // memória ligada a obras (ligada por padrão; MEMORIA_OBRAS=0 desliga): cada frase que cita [n] se apoia na referência n. Nunca derruba a lição
  /* em segundo plano: um banco lento não segura a entrega */ void Promise.all([import("@/lib/obras/server"), import("@/lib/obras/apanhar")])
    .then(([o, a]) => o.memoriaObrasOn() ? o.registrarApoios(estudo.ownerId, a.apoiosDaLicao({ estudoId, noId, texto: c.texto, fontes })) : 0)
    .catch(() => 0);
  const avisar = deps.avisar ?? (await avisarPadrao(estudoId));
  const g = await marcar(db, estudoId, noId, "prontas");
  await avisar("licao-pronta", { noId });
  if (g) await avisar("geracao", placar(g));
  // o estudo nasce rápido e vai ficando mais confiável: a mesa do Conselho confere cada afirmação depois, sem segurar a lição
  await (deps.aoGerar ?? (async (e, n, t) => (await import("@/lib/queue/estudoVerificar")).aoGerarLicao(e, n, t)))(estudoId, noId, c.texto).catch(() => undefined);
  // a última lição do módulo ficou pronta: o 3D do fim do módulo (ESTUDO_VISUAL3D=1). Nunca derruba a lição
  if (g && fase.filhos.every((x) => x.tipo !== "licao" || g.prontas?.includes(x.id) || g.falharam?.includes(x.id))) {
    await (deps.aoFecharModulo ?? (async (m) => {
      const { visual3dLigado, criarVisualDoModulo } = await import("./visual3d");
      if (!visual3dLigado()) return;
      const gen: GenJson = deps.gen ?? (<T,>(sy: string, us: string, o?: { temperature?: number; timeoutMs?: number }) => gerarForte<T>(sy, us, { timeoutMs: o?.timeoutMs ?? 240_000, ...quem, fase: "visual3d", temperature: o?.temperature, maxOutputTokens: 16_000 }));
      const v = await criarVisualDoModulo({ db: db as unknown as import("./visual3d").Visual3DDb, gen }, m);
      if (v) await avisar("visual3d-pronto", { noId: m.noId });
    }))({ estudoId, noId: fase.id, estudo: estudo.titulo, modulo: fase.titulo, licoes: fase.filhos.filter((x) => x.tipo === "licao").map((x) => ({ titulo: x.titulo, objetivo: objetivos[x.id] })) })
      .catch((e) => console.warn("[estudo-visual3d] módulo sem 3D:", estudoId, fase.id, (e as Error)?.message));
  }
  return "feita";
}
