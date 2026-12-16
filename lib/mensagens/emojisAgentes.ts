/**
 * lib/mensagens/emojisAgentes.ts — #981: os emojis (figurinhas) com a cara dos agentes da Zaeon. PURO.
 *
 * - 21 figurinhas: Aura, Nina, Caio, Téo e Zaeon × adorei / não entendi / pensando / mandou bem, mais a Zaeon brava.
 *   As imagens saem de public/avatars/<agente>/ pelo script scripts/emojis-agentes.mjs (96×96, fundo transparente).
 * - No texto, a figurinha é um código curto entre dois-pontos: `:aura-adorei:`. Só os códigos desta lista viram imagem;
 *   qualquer outro texto entre dois-pontos continua texto.
 * - Na reação, o código vai sem os dois-pontos (`aura-adorei`), junto com os 5 emojis de sempre (lib/mensagens/acoes).
 * - Onde só cabe texto (prévia da lista, notificação, copiar, o que o agente lê), o código vira "[Aura: adorei]".
 */
export const AGENTES_EMOJI = [
  { id: "aura", nome: "Aura" },
  { id: "nina", nome: "Nina" },
  { id: "caio", nome: "Caio" },
  { id: "teo", nome: "Téo" },
  { id: "zaeon", nome: "Zaeon" },
] as const;

const CARAS = [
  { id: "adorei", nome: "adorei" },
  { id: "nao-entendi", nome: "não entendi" },
  { id: "pensando", nome: "pensando" },
  { id: "mandou-bem", nome: "mandou bem" },
] as const;

export type EmojiAgente = { codigo: string; agente: string; nomeAgente: string; cara: string; rotulo: string; src: string };

const fazer = (agente: { id: string; nome: string }, cara: { id: string; nome: string }): EmojiAgente => ({
  codigo: `${agente.id}-${cara.id}`,
  agente: agente.id,
  nomeAgente: agente.nome,
  cara: cara.nome,
  rotulo: `${agente.nome}: ${cara.nome}`,
  src: `/emojis/agentes/${agente.id}-${cara.id}.webp`,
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
