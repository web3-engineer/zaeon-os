/**
 * lib/mensagens/abrirConversa.ts — abrir uma conversa das Mensagens a partir de OUTRA tela (ex.: "Pedir um estudo" no
 * Marketplace, P2). A aba Mensagens monta depois da troca (dynamic import), então o pedido espera no sessionStorage e a
 * tela o CONSOME (uma vez só) quando monta.
 * #968: também guarda a conversa que estava aberta quando a pessoa foi "Ver o perfil", para o voltar reabrir a mesma.
 */
const CHAVE = "zaeon.mensagens.abrir";

/** #988: no celular, uma conversa abriu (true) ou voltou para a lista (false) — a página tira a barra de baixo */
export const EV_CONVERSA_NO_CELULAR = "zaeon:mensagens-conversa-no-celular";
export function avisarConversaNoCelular(aberta: boolean): void {
  window.dispatchEvent(new CustomEvent<boolean>(EV_CONVERSA_NO_CELULAR, { detail: aberta }));
}
export type AberturaPendente = { agentKey: string; canalId?: undefined; texto?: string } | { canalId: string; agentKey?: undefined; texto?: undefined };

export function pedirAberturaDeConversa(p: { agentKey: string; texto?: string }): void {
  try { sessionStorage.setItem(CHAVE, JSON.stringify(p)); } catch { /* modo privado: abre a aba sem o texto */ }
  window.dispatchEvent(new CustomEvent("zaeon:set-tab", { detail: "mensagens" }));
}

/** #968: guarda a conversa aberta (sem trocar de aba); a próxima vez que as Mensagens montarem, ela reabre. */
export function lembrarConversaAberta(canalId: string): void {
  if (!/^[a-f0-9]{24}$/i.test(canalId)) return;
  try { sessionStorage.setItem(CHAVE, JSON.stringify({ canalId })); } catch { /* modo privado: volta com a lista */ }
}

export function consumirAberturaPendente(): AberturaPendente | null {
  let bruto: string | null = null;
  try { bruto = sessionStorage.getItem(CHAVE); sessionStorage.removeItem(CHAVE); } catch { return null; }
  if (!bruto) return null;
  try {
    const j = JSON.parse(bruto);
    if (j && typeof j.canalId === "string" && /^[a-f0-9]{24}$/i.test(j.canalId)) return { canalId: j.canalId };
    if (!j || typeof j.agentKey !== "string" || !j.agentKey) return null;
    return { agentKey: j.agentKey, ...(typeof j.texto === "string" ? { texto: j.texto.slice(0, 500) } : {}) };
  } catch {
    return null;
  }
}
