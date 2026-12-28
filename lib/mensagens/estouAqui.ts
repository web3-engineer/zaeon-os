/**
 * lib/mensagens/estouAqui.ts — #1026 (item 9): a pessoa está MESMO aqui? (CLIENTE)
 *
 * O servidor marca "online" a cada pergunta das Mensagens. Antes, com a aba escondida, uma mensagem que chegava
 * recarregava a lista e a pessoa aparecia online sem estar. Agora toda pergunta que a tela faz SOZINHA passa por
 * `comFundo`: aba escondida, ou PARADO_MS sem mexer em nada, vai com `fundo=1` e não conta.
 * E ao sair (fechar, esconder ou ficar parado) a tela avisa o servidor (`avisarQueSaiu`).
 */
export const PARADO_MS = 5 * 60_000;
export const ROTA_SAIU = "/api/mensagens/saiu";
const SINAIS = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart", "scroll"] as const;

let ultimoSinal = Date.now();
let ouvindo = false;
const voltou = new Set<() => void>();

const parado = (agora = Date.now()) => agora - ultimoSinal >= PARADO_MS;
function sinal() {
  const estava = parado();
  ultimoSinal = Date.now();
  if (estava) for (const f of voltou) f();
}
function ouvir() {
  if (ouvindo || typeof window === "undefined") return;
  ouvindo = true;
  ultimoSinal = Date.now();
  // `capture`: a rolagem de dentro da página não sobe até a janela
  for (const s of SINAIS) window.addEventListener(s, sinal, { passive: true, capture: true });
}

/** a aba está à vista e a pessoa mexeu nela há pouco */
export function estouAqui(): boolean {
  if (typeof document === "undefined") return false;
  ouvir();
  return document.visibilityState !== "hidden" && !parado();
}

/** o endereço com `fundo=1` quando a pessoa não está aqui (a pergunta não conta como "online") */
export const comFundo = (url: string): string => (estouAqui() ? url : `${url}${url.includes("?") ? "&" : "?"}fundo=1`);

/** avisa que saiu; o `sendBeacon` chega mesmo com a página fechando */
export function avisarQueSaiu(): void {
  try { navigator.sendBeacon?.(ROTA_SAIU); } catch { /* sem o aviso, o "online" acaba sozinho em 3 minutos */ }
}

/**
 * Acompanha a presença desta aba: `aoVoltar` quando a pessoa volta (a aba aparece, ou ela mexe depois de parada), e o
 * aviso de saída uma vez a cada saída. Devolve como parar.
 */
export function acompanharPresenca(aoVoltar: () => void): () => void {
  ouvir();
  let fora = !estouAqui();
  const conferir = () => {
    const aqui = estouAqui();
    if (!aqui && !fora) { fora = true; avisarQueSaiu(); }
    else if (aqui && fora) { fora = false; aoVoltar(); }
  };
  const fechando = () => { if (!fora) { fora = true; avisarQueSaiu(); } };
  document.addEventListener("visibilitychange", conferir);
  window.addEventListener("pagehide", fechando);
  window.addEventListener("pageshow", conferir);
  voltou.add(conferir);
  const t = setInterval(conferir, 30_000); // ninguém avisa que a pessoa parou de mexer
  return () => {
    document.removeEventListener("visibilitychange", conferir);
    window.removeEventListener("pagehide", fechando);
    window.removeEventListener("pageshow", conferir);
    voltou.delete(conferir);
    clearInterval(t);
  };
}
