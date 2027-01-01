"use client";
/**
 * ReverConversa — percorre a conversa turno a turno (lib/chat/reverConversa): o pedido, o começo da resposta e os passos
 * que o agente deu, com anterior/próximo e um atalho para a mensagem na conversa. Recolhido; só aparece com dois turnos
 * ou mais. Fica dentro dos Ajustes do chat.
 */
import { useMemo, useState } from "react";
import { posicaoValida, turnosDaConversa, valeRever, type MsgParaRever } from "@/lib/chat/reverConversa";

export function ReverConversa({ conversa, aoIr }: { conversa: readonly MsgParaRever[]; aoIr?: (idDaMensagem: string) => void }) {
  const turnos = useMemo(() => turnosDaConversa(conversa), [conversa]);
  const [pos, setPos] = useState(-1);
  if (!valeRever(turnos)) return null;
  const i = posicaoValida(pos, turnos.length), t = turnos[i], alvo = t.idDaResposta ?? t.idDoPedido;
  const botao = "rounded-md border border-current/20 px-2 py-0.5 disabled:opacity-40";
  return (
    <details data-rever-conversa className="basis-full">
      <summary className="cursor-pointer select-none">Rever a conversa passo a passo ({turnos.length} turnos)</summary>
      <div className="mt-2 space-y-2" aria-live="polite">
        <p data-rever-posicao className="font-medium">Turno {t.n} de {turnos.length}</p>
        {t.pedido ? <p data-rever-pedido><span className="opacity-70">Você pediu: </span>{t.pedido}</p> : null}
        {t.passos.length ? (
          <ol data-rever-passos className="list-decimal pl-5 opacity-80">{t.passos.map((p, k) => <li key={`${k}-${p}`}>{p}</li>)}</ol>
        ) : null}
        <p data-rever-resposta>{t.resposta ? <><span className="opacity-70">A resposta começa assim: </span>{t.resposta}</> : <span className="opacity-70">Esse pedido ficou sem resposta.</span>}</p>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" data-rever-anterior className={botao} disabled={i === 0} onClick={() => setPos(i - 1)}>Anterior</button>
          <button type="button" data-rever-proximo className={botao} disabled={i === turnos.length - 1} onClick={() => setPos(i + 1)}>Próximo</button>
          {aoIr && alvo ? <button type="button" data-rever-ir className={botao} onClick={() => aoIr(alvo)}>Ver na conversa</button> : null}
        </div>
      </div>
    </details>
  );
}
