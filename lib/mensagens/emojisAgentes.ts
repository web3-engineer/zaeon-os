/**
 * lib/mensagens/emojisAgentes.ts — #981: os emojis (figurinhas) com a cara dos agentes da Zaeon. PURO.
 *
 * - 21 figurinhas: Aura, Nina, Caio, Téo e Zaeon × adorei / não entendi / pensando / mandou bem, mais a Zaeon brava.
 *   As imagens saem de public/avatars/<agente>/ pelo script scripts/emojis-agentes.mjs (96×96, fundo transparente).
 * - No texto, a figurinha é um código curto entre dois-pontos: `:aura-adorei:`. Só os códigos desta lista viram imagem;
 *   qualquer outro texto entre dois-pontos continua texto.
 * - Na reação, o código vai sem os dois-pontos (`aura-adorei`), junto com os 5 emojis de sempre (lib/mensagens/acoes).
 * - Onde só cabe texto (prévia da lista, notificação, copiar), o código vira "[Aura: adorei]".
 *
 * #983: os agentes saíram dos emojis e viraram FIGURINHAS (como no WhatsApp e no Telegram).
 * - A janelinha do 🙂 tem a aba Figurinhas: tocou, enviou. A mensagem é só o código (`:aura-adorei:`) e aparece solta,
 *   grande e sem balão (`figurinhasSoltas`), com a versão maior da arte (`srcGrande`, 192×192, rosto e ombros).
 * - Não dá mais para pôr o código no meio do texto nem reagir com a cara de um agente; o que já foi mandado assim continua
 *   aparecendo (a figurinha pequena no texto e no chip da reação).
 * - Para a IA o texto é explícito (`textoParaIA`): "[figurinha da Aura: adorei]" — com só "[Aura: adorei]" a Aura não
 *   sabia que tinha recebido uma figurinha (achado J da #981).
 */
export const AGENTES_EMOJI = [
  { id: "aura", nome: "Aura", de: "da" },
  { id: "nina", nome: "Nina", de: "da" },
  { id: "caio", nome: "Caio", de: "do" },
  { id: "teo", nome: "Téo", de: "do" },
  { id: "zaeon", nome: "Zaeon", de: "da" },
] as const;

const CARAS = [
  { id: "adorei", nome: "adorei" },
  { id: "nao-entendi", nome: "não entendi" },
  { id: "pensando", nome: "pensando" },
  { id: "mandou-bem", nome: "mandou bem" },
] as const;

export type EmojiAgente = {
  codigo: string; agente: string; nomeAgente: string; cara: string; rotulo: string;
  /** 96×96, só o rosto: no meio do texto e no chip da reação (mensagens antigas) */
  src: string;
  /** #983: 192×192, rosto e ombros: a figurinha solta */
  srcGrande: string;
  /** #983: o que a IA lê — "figurinha da Aura: adorei" */
  paraIA: string;
};

const fazer = (agente: { id: string; nome: string; de: string }, cara: { id: string; nome: string }): EmojiAgente => ({
  codigo: `${agente.id}-${cara.id}`,
  agente: agente.id,
  nomeAgente: agente.nome,
  cara: cara.nome,
  rotulo: `${agente.nome}: ${cara.nome}`,
  src: `/emojis/agentes/${agente.id}-${cara.id}.webp`,
  srcGrande: `/emojis/agentes/grande/${agente.id}-${cara.id}.webp`,
  paraIA: `figurinha ${agente.de} ${agente.nome}: ${cara.nome}`,
});

/** na ordem da janelinha: por agente, e a Zaeon brava no fim da Zaeon */
export const EMOJIS_AGENTES: readonly EmojiAgente[] = AGENTES_EMOJI.flatMap((a) => [
  ...CARAS.map((c) => fazer(a, c)),
  ...(a.id === "zaeon" ? [fazer(a, { id: "brava", nome: "brava" })] : []),
]);

const PELO_CODIGO = new Map(EMOJIS_AGENTES.map((e) => [e.codigo, e]));
export const emojiAgente = (codigo: string): EmojiAgente | undefined => PELO_CODIGO.get(codigo);
export const ehEmojiAgente = (v: unknown): v is string => typeof v === "string" && PELO_CODIGO.has(v);

/** o código que entra no campo de mensagem */
export const codigoNoTexto = (e: EmojiAgente): string => `:${e.codigo}:`;

const RE_CODIGO = /:([a-z]+-[a-z-]+):/g;

export type ParteDoTexto = { tipo: "texto"; texto: string } | { tipo: "figurinha"; emoji: EmojiAgente };

/** separa o texto em pedaços de texto e figurinhas (só os códigos da lista viram figurinha) */
export function partesDoTexto(texto: string): ParteDoTexto[] {
  const out: ParteDoTexto[] = [];
  let resto = "";
  let ultimo = 0;
  for (const m of texto.matchAll(RE_CODIGO)) {
    const e = PELO_CODIGO.get(m[1]);
    if (!e) continue;
    resto += texto.slice(ultimo, m.index);
    if (resto) out.push({ tipo: "texto", texto: resto });
    resto = "";
    out.push({ tipo: "figurinha", emoji: e });
    ultimo = (m.index ?? 0) + m[0].length;
  }
  resto += texto.slice(ultimo);
  if (resto) out.push({ tipo: "texto", texto: resto });
  return out;
}

export const temFigurinha = (texto: string): boolean => partesDoTexto(texto).some((p) => p.tipo === "figurinha");

/** mensagem só com 1 a 3 figurinhas (e espaços): a tela mostra as figurinhas maiores, como no WhatsApp */
export const MAX_FIGURINHAS_GRANDES = 3;
export function soFigurinhas(texto: string): boolean {
  const partes = partesDoTexto(texto);
  const figs = partes.filter((p) => p.tipo === "figurinha").length;
  return figs >= 1 && figs <= MAX_FIGURINHAS_GRANDES && partes.every((p) => p.tipo === "figurinha" || !p.texto.trim());
}

/** onde só cabe texto: `:aura-adorei:` → "[Aura: adorei]" */
export function textoLegivel(texto: string): string {
  return partesDoTexto(texto).map((p) => (p.tipo === "texto" ? p.texto : `[${p.emoji.rotulo}]`)).join("");
}

/** #983: a mensagem é só figurinha (1 a 3 — as de antes podiam ter até 3)? A tela mostra solta, grande e sem balão. */
export function figurinhasSoltas(texto: string): EmojiAgente[] {
  if (!soFigurinhas(texto)) return [];
  return partesDoTexto(texto).flatMap((p) => (p.tipo === "figurinha" ? [p.emoji] : []));
}

/** #983: o que a IA lê — `:aura-adorei:` → "[figurinha da Aura: adorei]" */
export function textoParaIA(texto: string): string {
  return partesDoTexto(texto).map((p) => (p.tipo === "texto" ? p.texto : `[${p.emoji.paraIA}]`)).join("");
}

/** #983 PR 2 (achado K): onde a mensagem aparece em uma linha (a prévia da lista, a notificação, "Respondendo a…").
 *  Mensagem que é só figurinha vira "Figurinha" (em vez de "[Aura: adorei]"); o resto, igual ao textoLegivel. */
/**
 * #988: a prévia é uma linha de texto — sem as marcas de Markdown das respostas dos agentes (antes aparecia
 * "**Resumo:** …" na lista). Tira negrito/itálico, código, títulos, citações, marcadores e deixa o texto dos links.
 */
export function semMarkdown(texto: string): string {
  return String(texto ?? "")
    .replace(/`{3}[\s\S]*?`{3}/g, " ")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}(#{1,6}\s+|>\s?|[-*+]\s+|\d+[.)]\s+)/gm, "")
    .replace(/(\*\*|__)(.+?)\1/g, "$2")
    .replace(/(^|[^\w*])[*_](?!\s)([^*_\n]+?)[*_](?=[^\w*]|$)/g, "$1$2")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/~~(.+?)~~/g, "$1")
    .replace(/\$\$?([^$]+)\$\$?/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

export function textoDaPrevia(texto: string): string {
  const soltas = figurinhasSoltas(texto);
  if (soltas.length) return soltas.length > 1 ? "Figurinhas" : "Figurinha";
  return semMarkdown(textoLegivel(texto));
}

/** #983 PR 2 (achado M): o que a IA recebeu é SÓ figurinha ("[figurinha da Aura: adorei]"), sem pergunta nenhuma? */
export function soFigurinhaParaIA(texto: string): boolean {
  return /^\s*(\[figurinha d[ao] [^\]]+\]\s*)+$/.test(texto);
}
