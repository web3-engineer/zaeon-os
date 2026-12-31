/** ATALHOS DE TECLADO DO CHAT (PURO): o mapa, a leitura da tecla e o texto que aparece na lista.
 *  Regra: atalho de uma tecla só (como "/" e "?") nunca dispara enquanto a pessoa digita num campo. */
export type AcaoDoAtalho = "focar" | "nova" | "ajuda" | "parar" | "baixar";
export type Atalho = { acao: AcaoDoAtalho; tecla: string; mod?: boolean; shift?: boolean; oQueFaz: string };
export const ATALHOS: readonly Atalho[] = [
  { acao: "focar", tecla: "/", oQueFaz: "Ir para o campo de mensagem" },
  { acao: "nova", tecla: "o", mod: true, shift: true, oQueFaz: "Abrir uma conversa nova" },
  { acao: "baixar", tecla: "s", mod: true, shift: true, oQueFaz: "Baixar a conversa" },
  { acao: "parar", tecla: "Escape", oQueFaz: "Parar a resposta em andamento" },
  { acao: "ajuda", tecla: "?", oQueFaz: "Ver esta lista de atalhos" },
];
export type Tecla = { key: string; ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean; altKey?: boolean; isComposing?: boolean };
/** `digitando`: o foco está num campo de texto */
export function acaoDaTecla(e: Tecla, digitando: boolean): AcaoDoAtalho | null {
  if (e.isComposing || e.altKey) return null;
  const mod = !!(e.ctrlKey || e.metaKey), k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  for (const a of ATALHOS) {
    if (!!a.mod !== mod) continue;
    if (a.mod ? (k !== a.tecla || !!a.shift !== !!e.shiftKey) : e.key !== a.tecla) continue;
    if (!a.mod && a.tecla !== "Escape" && digitando) return null;
    return a.acao;
  }
  return null;
}
export const ehCampoDeTexto = (el: { tagName?: string; isContentEditable?: boolean; getAttribute?: (n: string) => string | null } | null | undefined): boolean =>
  !!el && (el.isContentEditable === true || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || (el.tagName === "INPUT" && !["checkbox", "radio", "button", "submit", "range", "file"].includes(el.getAttribute?.("type") ?? "text")));
/** como a combinação aparece escrita: ⌘ no Mac, Ctrl nos outros */
export function teclasDe(a: Atalho, mac: boolean): string {
  return [a.mod ? (mac ? "⌘" : "Ctrl") : "", a.shift ? "Shift" : "", a.tecla === "Escape" ? "Esc" : a.tecla.length === 1 ? a.tecla.toUpperCase() : a.tecla].filter(Boolean).join(" + ");
}
