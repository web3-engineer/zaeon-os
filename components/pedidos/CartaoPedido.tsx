"use client";
/**
 * CartaoPedido — o card "procura-se" de um pedido de estudo (P2): no chat (o bloco ```pedido-estudo da resposta do
 * agente) e na aba Pedidos do Marketplace (com o botão Apoiar). Mesmo vidro das bolhas das Mensagens.
 */
import type { CartaoPedido as Cartao } from "@/lib/pedidos/pedidos";
import { linkDoPedido } from "@/lib/pedidos/bloco";
import { TXT, TXT_2, TXT_MUDO, VIDRO_BOLHA, VIDRO_CHIP } from "@/lib/canal/vidro";

export default function CartaoPedido({ c, onApoiar, apoiando = false, destaque = false }: {
  c: Cartao;
  onApoiar?: () => void;
  apoiando?: boolean;
  /** veio do link (?pedido=<slug>) */
  destaque?: boolean;
}) {
  return (
    <article id={`pedido-${c.slug}`} className={`my-2 max-w-md rounded-2xl p-4 ${VIDRO_BOLHA} ${destaque ? "ring-2 ring-cyan-400" : ""}`}>
      <div className={`text-[11px] font-bold uppercase tracking-wider ${TXT_MUDO}`}>Procura-se estudo</div>
      <h4 className={`mt-1 text-[16px] font-semibold leading-snug ${TXT}`}>{c.titulo}</h4>
      {c.descricao && <p className={`mt-1 line-clamp-3 text-[13px] ${TXT_2}`}>{c.descricao}</p>}
      <div className={`mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] ${TXT_2}`}>
        <span>{c.apoios} pedindo</span>
        <span>· pedido por {c.autor}</span>
        {c.nicho && <span>· {c.nicho}</span>}
      </div>
      <div className="mt-2 text-[12px]">
        <span className={TXT_MUDO}>Trilha que habilita: </span>
        {c.quest ? <span className="font-semibold text-blue-700 dark:text-cyan-300">{c.quest}</span> : <span className={TXT_MUDO}>aguardando trilha</span>}
      </div>
      <div className="mt-3 flex items-center gap-2">
        {onApoiar && (
          <button type="button" onClick={onApoiar} disabled={apoiando}
            className={`min-h-[40px] rounded-full px-4 text-[13px] font-semibold disabled:opacity-60 ${VIDRO_CHIP} ${TXT}`}>
            {apoiando ? "Apoiando ✓" : "Apoiar +1"}
          </button>
        )}
        <a href={linkDoPedido(c.slug)} className="text-[13px] font-semibold text-blue-700 underline-offset-2 hover:underline dark:text-cyan-300">Ver no Marketplace</a>
      </div>
    </article>
  );
}
