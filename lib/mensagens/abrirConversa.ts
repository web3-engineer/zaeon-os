/**
 * lib/mensagens/abrirConversa.ts — abrir uma conversa das Mensagens a partir de OUTRA tela (ex.: "Pedir um estudo" no
 * Marketplace, P2). A aba Mensagens monta depois da troca (dynamic import), então o pedido espera no sessionStorage e a
 * tela o CONSOME (uma vez só) quando monta.
 */
const CHAVE = "zaeon.mensagens.abrir";
export type AberturaPendente = { agentKey: string; texto?: string };

export function pedirAberturaDeConversa(p: AberturaPendente): void {
  try { sessionStorage.setItem(CHAVE, JSON.stringify(p)); } catch { /* modo privado: abre a aba sem o texto */ }
  window.dispatchEvent(new CustomEvent("zaeon:set-tab", { detail: "mensagens" }));
}

export function consumirAberturaPendente(): AberturaPendente | null {
  let bruto: string | null = null;
  try { bruto = sessionStorage.getItem(CHAVE); sessionStorage.removeItem(CHAVE); } catch { return null; }
  if (!bruto) return null;
  try {
    const j = JSON.parse(bruto);
    if (!j || typeof j.agentKey !== "string" || !j.agentKey) return null;
    return { agentKey: j.agentKey, ...(typeof j.texto === "string" ? { texto: j.texto.slice(0, 500) } : {}) };
  } catch {
    return null;
  }
}
