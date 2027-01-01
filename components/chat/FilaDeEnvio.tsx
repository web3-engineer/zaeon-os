"use client";
/**
 * FilaDeEnvio — as mensagens que esperam a resposta atual terminar (lib/chat/filaDeEnvio). Só aparece quando há o que
 * mostrar: a fila, o aviso de recusa, ou o convite para pôr na fila o que a pessoa está escrevendo durante a resposta.
 */
import { MAX_FILA, type ItemDaFila } from "@/lib/chat/filaDeEnvio";

export function FilaDeEnvio({ fila, ocupado, rascunho, aviso, aoPor, aoTirar, aoEnviarAgora }: {
  fila: readonly ItemDaFila[]; /** há resposta saindo */ ocupado: boolean; /** o que está na caixa de mensagem */ rascunho: string; aviso?: string;
  aoPor: () => void; aoTirar: (id: string) => void; /** manda a primeira da fila já (só com o chat parado) */ aoEnviarAgora: () => void;
}) {
  const convida = ocupado && !!rascunho.trim() && fila.length < MAX_FILA;
  if (!fila.length && !convida && !aviso) return null;
  const bt = "rounded border border-slate-300 px-1.5 py-0.5 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 dark:border-white/15 dark:hover:bg-white/10";
  return (
    <div data-fila-de-envio className="mb-1.5 px-1 text-xs text-slate-500 dark:text-white/50" aria-live="polite">
      {fila.length ? (
        <>
          <p data-titulo>{ocupado ? (fila.length === 1 ? "1 mensagem sai quando esta resposta terminar:" : `${fila.length} mensagens saem, uma por vez, quando esta resposta terminar:`) : "A fila está parada. A caixa de mensagem tem texto ou a última resposta falhou:"}</p>
          <ol className="mt-1 flex flex-col gap-1">
            {fila.map((i, n) => (
              <li key={i.id} data-item className="flex items-start gap-2">
                <span className="min-w-0 flex-1 truncate text-slate-700 dark:text-white/80" title={i.texto}>{n + 1}. {i.texto}</span>
                <button type="button" className={bt} onClick={() => aoTirar(i.id)} aria-label={`Tirar da fila a mensagem ${n + 1}`}>Tirar</button>
              </li>
            ))}
          </ol>
          {!ocupado ? <button type="button" data-enviar-agora className={`mt-1 ${bt}`} onClick={aoEnviarAgora}>Enviar a primeira agora</button> : null}
        </>
      ) : null}
      {convida ? <button type="button" data-por-na-fila className={`${fila.length ? "mt-1 " : ""}${bt}`} onClick={aoPor} title="Também com Enter">Enviar quando esta resposta terminar</button> : null}
      {aviso ? <p role="alert" data-aviso className="mt-1">{aviso}</p> : null}
    </div>
  );
}
