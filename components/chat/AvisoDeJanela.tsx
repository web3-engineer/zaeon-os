"use client";
/**
 * AvisoDeJanela — conversa longa: diz quantas mensagens do começo já não são relidas inteiras (vai delas só um roteiro,
 * lib/chat/roteiroDoQueSaiu, mais o primeiro pedido palavra por palavra). Sem mensagem fora da janela, não ocupa a tela.
 */
import { foraDaJanela } from "@/lib/chat/roteiroDoQueSaiu";

export function AvisoDeJanela({ mensagens }: { mensagens: readonly { role?: string; text?: string }[] }) {
  const { fora, relidas } = foraDaJanela(mensagens);
  if (!fora) return null;
  return (
    <details data-aviso-de-janela className="mb-1.5 px-1 text-xs text-slate-500 dark:text-white/50">
      <summary className="w-fit cursor-pointer select-none rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Conversa longa: {fora} mensagens antigas já não são relidas inteiras</summary>
      <p className="mt-1 max-w-xl">Eu releio inteiras as últimas {relidas} mensagens. Das {fora} mais antigas vai só o começo de cada uma, mais o seu primeiro pedido inteiro. Se um detalhe antigo for importante, repita-o na mensagem ou comece uma conversa nova com ele.</p>
    </details>
  );
}
