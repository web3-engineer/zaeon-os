/**
 * O lado da JANELA na ponte de login do app de computador (lib/auth/appLogin.ts explica o desenho).
 * A casca (apps/desktop) se apresenta em `window.__ZAEON_CASCA__`; `ponte: true` diz que ela sabe mandar /entrar-no-app
 * para o navegador do sistema e receber o zaeon:// de volta (uma casca antiga não sabe — nela nada muda).
 * O segredo fica no sessionStorage da janela: some quando o app fecha e nunca vai para o servidor antes da troca.
 */
const CHAVE = "zaeon:app-login";

export type Casca = { url?: string; versao?: string; plataforma?: string; ponte?: boolean };
export const cascaDaJanela = (): Casca | null =>
  typeof window === "undefined" ? null : ((window as unknown as { __ZAEON_CASCA__?: Casca }).__ZAEON_CASCA__ ?? null);

const base64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** 32 bytes ao acaso: o segredo que só esta janela conhece */
export const novoSegredo = () => base64url(crypto.getRandomValues(new Uint8Array(32)));
/** o que vai no endereço: o SHA-256 do segredo (igual ao `desafioDe` do servidor) */
export const desafioDoSegredo = async (segredo: string) =>
  base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(segredo))));

/** só caminho do próprio site ("/…"); qualquer outra coisa cai no padrão — um destino de fora seria um redirecionamento aberto */
export const destinoSeguro = (d: unknown, padrao = "/workstation") =>
  typeof d === "string" && /^\/(?![/\\])/.test(d) ? d : padrao;

export type Pedido = { segredo: string; destino: string };
export function guardarPedido(p: Pedido) { sessionStorage.setItem(CHAVE, JSON.stringify(p)); }
export function lerPedido(): Pedido | null {
  try {
    const p = JSON.parse(sessionStorage.getItem(CHAVE) ?? "null");
    return p && typeof p.segredo === "string" ? { segredo: p.segredo, destino: destinoSeguro(p.destino) } : null;
  } catch { return null; }
}
export function limparPedido() { try { sessionStorage.removeItem(CHAVE); } catch { /* sem armazenamento */ } }

/** começa a entrada pelo navegador: guarda o segredo e devolve o endereço que a casca abre lá fora */
export async function comecarPeloNavegador(destino: string): Promise<string> {
  const segredo = novoSegredo();
  guardarPedido({ segredo, destino: destinoSeguro(destino) });
  return `/entrar-no-app?desafio=${await desafioDoSegredo(segredo)}`;
}
