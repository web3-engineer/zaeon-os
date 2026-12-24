/**
 * lib/estudo/passos — uma LIÇÃO vira uma sequência de cards (dez/2026, vista "Estudar"): o feed abre um por vez, conforme
 * a pessoa avança, e os que já abriram continuam acima. Nada é gerado de novo: sai dos arquivos que a lição já tem.
 *   texto → cards curtos, cortados nos "## " e entre parágrafos (nunca no meio de código, fórmula, desenho ou resposta);
 *   quiz (o markdown de quizEmMarkdown, em gerador/licao) → uma pergunta por card, logo depois do trecho que o gerador
 *     apontou (estudo antigo, sem trecho: o card que mais fala do assunto dela);
 *   o visual que o gerador escolheu (3D, gráfico, simulação, código em passos…) → logo antes do trecho onde começa a servir,
 *     e a pergunta que ele explica aponta para ele; sem lugar guardado, o 3D abre a lição;
 *   o resto (vídeo, imagem, código, aula, Studio…) → um card por arquivo.
 * Na tela, o que se VÊ (3D, imagem, diagrama, vídeo) fica parado ao lado e os cards são só o que se lê e responde:
 * separarPalco.
 * Funções puras.
 */
import { videoDoConteudo } from "./gerador/video";
import { secoesDoMarkdown } from "./secoes";
import { eh3D, type Arquivo } from "./tipos";

export type Pergunta = { pergunta: string; opcoes: string[]; certa: number; porque?: string;
  /** as palavras do texto depois das quais a pergunta entra (o gerador guarda; estudo antigo não tem) */ trecho?: string };
export type Passo =
  | { id: string; tipo: "texto"; titulo: string | null; md: string }
  | { id: string; tipo: "pergunta"; q: Pergunta; /** o arquivo do visual que explica esta pergunta */ visual?: string }
  | { id: string; tipo: "arquivo"; arquivoId: string };

/** quantas palavras um card de texto leva antes de abrir outro (um parágrafo grande sozinho pode passar) */
export const PALAVRAS_POR_CARD = 130;
const CURTO = 25;

const LETRAS = "abcdefgh";
const palavras = (s: string): number => (s.match(/\S+/g) ?? []).length;

/** texto comparável: sem marcação, acento, citação [n] nem pontuação */
export const liso = (s: string): string => s.replace(/\[\d[\d\s,–-]*\]/g, " ").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/** o trecho está mesmo no texto? (curto demais não identifica lugar nenhum) */
export function temTrecho(texto: string, trecho: string | undefined): boolean {
  const t = liso(trecho ?? "");
  return t.length >= 12 && ` ${liso(texto)} `.includes(` ${t} `);
}

/** o lugar das perguntas vai num comentário no fim do quiz: não aparece na leitura do arquivo */
export const lugaresEmMarkdown = (q: readonly { trecho?: string }[]): string =>
  q.some((x) => x.trecho) ? `\n<!-- lugares ${JSON.stringify(q.map((x) => x.trecho ?? "")).replace(/[<>-]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`)} -->\n` : "";
function lerLugares(md: string): string[] {
  try {
    const v: unknown = JSON.parse(md.match(/<!-- lugares (\[.*\]) -->/)?.[1] ?? "[]");
    return Array.isArray(v) ? v.map((x) => (typeof x === "string" ? x : "")) : [];
  } catch { return []; }
}

/** o quiz guardado em markdown → as perguntas; null = não é um quiz que dê para responder na tela (segue como texto) */
export function lerQuiz(md: string): Pergunta[] | null {
  if (!/^#\s*Quiz\s*$/m.test(md)) return null;
  const [corpo, resto] = md.split(/<details>\s*<summary>\s*Gabarito\s*<\/summary>/i);
  if (!corpo || !resto) return null;
  const certas = new Map<number, { certa: number; porque?: string }>();
  let ultima = 0;
  for (const l of resto.replace(/<\/details>[\s\S]*$/i, "").split("\n")) {
    const m = l.match(/^(\d+)\.\s+([a-h])(?:\s+—\s+(.*))?\s*$/i);
    if (m && Number(m[1]) === ultima + 1) { ultima++; certas.set(ultima, { certa: LETRAS.indexOf(m[2]!.toLowerCase()), porque: m[3]?.trim() || undefined }); }
    else if (l.trim() && certas.has(ultima)) { const c = certas.get(ultima)!; c.porque = `${c.porque ? `${c.porque}\n` : ""}${l}`; }
  }
  const out: Pergunta[] = [];
  let q: Pergunta | null = null;
  for (const l of corpo.split("\n")) {
    const nova = l.match(/^(\d+)\.\s+(.*)$/), opcao = l.match(/^\s{2,}([a-h])\)\s+(.*)$/);
    if (nova && Number(nova[1]) === out.length + 1 && (!q || q.opcoes.length >= 2)) { q = { pergunta: nova[2]!.trim(), opcoes: [], certa: -1 }; out.push(q); }
    else if (q && opcao && LETRAS.indexOf(opcao[1]!) === q.opcoes.length) q.opcoes.push(opcao[2]!.trim());
    else if (q && l.trim()) { if (q.opcoes.length) q.opcoes[q.opcoes.length - 1] += `\n${l.trim()}`; else q.pergunta += `\n${l}`; }
  }
  const lugares = lerLugares(md);
  out.forEach((x, i) => Object.assign(x, certas.get(i + 1), lugares[i] ? { trecho: lugares[i] } : {}));
  return out.length && out.every((x) => x.opcoes.length >= 2 && x.certa >= 0 && x.certa < x.opcoes.length) ? out : null;
}

/** os blocos de um markdown (separados por linha em branco), sem abrir cerca de código, $$…$$ nem <details> */
export function blocosDoMarkdown(md: string): string[] {
  const out: string[] = [];
  let atual: string[] = [], cerca: string | null = null, formula = false, detalhes = 0;
  const fechar = () => { if (atual.some((l) => l.trim())) out.push(atual.join("\n")); atual = []; };
  for (const l of md.split("\n")) {
    const c = l.match(/^\s*(```|~~~)/)?.[1];
    if (c) cerca = cerca === null ? c : cerca === c ? null : cerca;
    else if (cerca === null) {
      if (((l.match(/\$\$/g) ?? []).length) % 2) formula = !formula;
      detalhes = Math.max(0, detalhes + (l.match(/<details\b/gi) ?? []).length - (l.match(/<\/details>/gi) ?? []).length);
    }
    if (!l.trim() && cerca === null && !formula && !detalhes) { fechar(); continue; }
    atual.push(l);
  }
  fechar();
  return out;
}

const ehLista = (b: string) => /^\s*(?:[-*+]|\d+[.)])\s/.test(b);
const soTitulo = (b: string) => /^#{1,6}\s[^\n]*$/.test(b.trim());

/** um texto → cards curtos. O título da seção só vai no 1º card dela */
export function cardsDoTexto(md: string): { titulo: string | null; md: string }[] {
  const out: { titulo: string | null; md: string }[] = [];
  for (const s of secoesDoMarkdown(md)) {
    let atual: string[] = [], n = 0;
    const fechar = () => { if (atual.length) out.push({ titulo: s.titulo, md: atual.join("\n\n") }); atual = []; n = 0; };
    for (const b of blocosDoMarkdown(s.texto)) {
      const p = palavras(b), anterior = atual.at(-1);
      // título não fica sozinho no fim de um card; item de lista não se separa da lista nem de "por exemplo:"
      const preso = !!anterior && (soTitulo(anterior) || (ehLista(b) && (ehLista(anterior) || /:\s*$/.test(anterior))));
      // fórmula ou frase curta não vira um card sozinha: fecha o card de cima
      const curto = p < CURTO && !soTitulo(b) && !/^\s*(```|~~~|<details)/.test(b) && n < PALAVRAS_POR_CARD * 1.6;
      // um subtítulo (###) é uma ideia nova: abre o card dele
      const ideiaNova = soTitulo(b) && n >= CURTO;
      if (atual.length && !preso && !curto && (ideiaNova || n + p > PALAVRAS_POR_CARD)) fechar();
      atual.push(b); n += p;
    }
    fechar();
  }
  return out;
}

const FIM = /^(refer[eê]ncias|para ir al[eé]m|leituras)/i;
const COMUNS = new Set("para como mais pela pelo pelas pelos isso esta este essa esse quando onde qual quais cada entre sobre porque muito mesmo sem com uma dos das que não são ser tem foi seu sua ele ela".split(" "));
const termos = (s: string) => new Set((s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().match(/[a-z0-9]{4,}/g) ?? []).filter((x) => !COMUNS.has(x)));

/** depois de qual card de texto a pergunta entra: o que mais fala do assunto dela (empate = o último); -1 = nenhum fala */
function lugarDa(q: Pergunta, cards: Set<string>[]): number {
  const t = termos(`${q.pergunta} ${q.opcoes[q.certa]} ${q.porque ?? ""}`);
  let melhor = -1, nota = 1;
  cards.forEach((c, i) => { let n = 0; t.forEach((x) => { if (c.has(x)) n++; }); if (n > nota || (n === nota && melhor >= 0)) { melhor = i; nota = n; } });
  return melhor;
}

/** a lição inteira, em ordem: `arquivos` já vem na ordem de leitura (explicação → desenho → código → vídeo → quiz) */
export function passosDaLicao(arquivos: readonly Pick<Arquivo, "id" | "nome" | "tipo" | "conteudo" | "ref">[]): Passo[] {
  const corpo: Passo[] = [], fim: Passo[] = [], perguntas: { id: string; q: Pergunta }[] = [];
  const comLugar = arquivos.filter((a) => a.ref?.trecho && ehVisual(a)), resto = arquivos.filter((a) => !comLugar.includes(a));
  for (const a of [...resto.filter(eh3D), ...resto.filter((x) => !eh3D(x))]) {
    const cru = a.tipo === "texto" && !a.ref?.studio && !a.ref?.research && !videoDoConteudo(a.conteudo);
    if (!cru) { corpo.push({ id: a.id, tipo: "arquivo", arquivoId: a.id }); continue; }
    const quiz = lerQuiz(a.conteudo);
    if (quiz) { quiz.forEach((q, i) => perguntas.push({ id: `${a.id}:q${i}`, q })); continue; }
    cardsDoTexto(a.conteudo).forEach((c, i) => (c.titulo && FIM.test(c.titulo) ? fim : corpo).push({ id: `${a.id}:${i}`, tipo: "texto", ...c }));
  }
  // o visual com lugar entra logo antes do card que tem o trecho dele (o texto foi editado e o trecho sumiu: abre a lição)
  const antes = new Map<Passo | null, Passo[]>();
  for (const a of comLugar) {
    const onde = [...corpo, ...fim].find((p) => p.tipo === "texto" && temTrecho(p.md, a.ref!.trecho)) ?? null;
    antes.set(onde, [...(antes.get(onde) ?? []), { id: a.id, tipo: "arquivo", arquivoId: a.id }]);
  }
  const explica = new Map(arquivos.filter(ehVisual).flatMap((a) => (a.ref?.perguntas ?? []).map((p) => [liso(p).slice(0, 200), a.id] as const)));
  const textos = corpo.map((p) => (p.tipo === "texto" ? termos(p.md) : new Set<string>()));
  const depois = new Map<number, Passo[]>();
  for (const { id, q } of perguntas) {
    const exato = q.trecho ? corpo.findIndex((p) => p.tipo === "texto" && temTrecho(p.md, q.trecho)) : -1;
    const i = exato >= 0 ? exato : lugarDa(q, textos), onde = i < 0 ? corpo.length - 1 : i;
    depois.set(onde, [...(depois.get(onde) ?? []), { id, tipo: "pergunta", q, ...(explica.has(liso(q.pergunta).slice(0, 200)) ? { visual: explica.get(liso(q.pergunta).slice(0, 200)) } : {}) }]);
  }
  const com = (p: Passo) => [...(antes.get(p) ?? []), p];
  return [...(antes.get(null) ?? []), ...(depois.get(-1) ?? []), ...corpo.flatMap((p, i) => [...com(p), ...(depois.get(i) ?? [])]), ...fim.flatMap(com)];
}

/** o que se vê (e não se lê): fica no palco, ao lado dos cards */
export const ehVisual = (a: Pick<Arquivo, "tipo" | "conteudo" | "ref">): boolean =>
  eh3D(a) || a.tipo === "imagem" || a.tipo === "diagrama" || (a.tipo === "texto" && !!videoDoConteudo(a.conteudo));

/**
 * a lição em dois lugares: os `cards` (texto, pergunta, código, aula…) e os `visuais` do palco, à vista desde o começo.
 * `alvo[i]` = qual visual acompanha o card i: na pergunta, o que a explica; senão o que vem logo antes dele na lição (de vários
 * seguidos, o 1º; nenhum ainda = o 1º). Depois da pergunta, volta o do texto.
 * Só visual ou só leitura: não há o que pôr lado a lado, e tudo segue como card.
 */
export function separarPalco(passos: readonly Passo[], arquivos: readonly Pick<Arquivo, "id" | "tipo" | "conteudo" | "ref">[]): { cards: Passo[]; visuais: string[]; alvo: number[] } {
  const visual = new Set(arquivos.filter(ehVisual).map((a) => a.id));
  const cards: Passo[] = [], alvo: number[] = [], visuais: string[] = [];
  let grupo = 0, seguido = false;
  for (const p of passos) {
    if (p.tipo === "arquivo" && visual.has(p.arquivoId)) { if (!seguido) grupo = visuais.length; seguido = true; visuais.push(p.arquivoId); }
    else { seguido = false; cards.push(p); alvo.push(grupo); }
  }
  cards.forEach((c, i) => { const j = c.tipo === "pergunta" && c.visual ? visuais.indexOf(c.visual) : -1; if (j >= 0) alvo[i] = j; });
  return cards.length && visuais.length ? { cards, visuais, alvo } : { cards: [...passos], visuais: [], alvo: [] };
}
