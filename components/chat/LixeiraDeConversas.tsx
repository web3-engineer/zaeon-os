"use client";
/** A lixeira das conversas, fechada numa linha dentro dos Ajustes: o que foi apagado nos últimos 30 dias neste aparelho,
 *  com "Trazer de volta" e "Apagar de vez". `versao` muda quando a tela apaga algo, para a lista se atualizar. */
import { useEffect, useState } from "react";
import { DIAS_NA_LIXEIRA, diasQueRestam, esvaziarLixeira, listarLixeira, tirarDaLixeira, type NaLixeira } from "@/lib/chat/lixeira";
import type { Armazem, Escopo } from "@/lib/chat/threads";

export function LixeiraDeConversas<M>({ armazem, escopo, versao, aoRestaurar }: { armazem: Armazem; escopo: Escopo; versao: number; /** devolve false se não deu para pôr de volta (a conversa continua na lixeira) */ aoRestaurar: (i: NaLixeira<M>) => boolean }) {
  const [itens, setItens] = useState<NaLixeira<M>[]>([]);
  const [recado, setRecado] = useState("");
  const reler = () => setItens(listarLixeira<M>(armazem, escopo));
  useEffect(reler, [armazem, escopo, versao]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!itens.length) return null;
  const bt = "rounded border border-slate-300 px-2 py-0.5 dark:border-white/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
  const voltar = (i: NaLixeira<M>) => {
    if (!aoRestaurar(i)) { setRecado("Não coube: feche uma conversa e tente de novo."); return; }
    tirarDaLixeira(armazem, escopo, i.thread.id); setRecado(`“${i.thread.titulo}” voltou para as conversas.`); reler();
  };
  return (
    <details className="basis-full">
      <summary className="w-fit cursor-pointer select-none rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Lixeira ({itens.length})</summary>
      <p className="mt-1.5">Conversas apagadas ficam aqui por {DIAS_NA_LIXEIRA} dias, só neste aparelho.</p>
      <ul className="mt-1.5 space-y-1.5">
        {itens.map((i) => {
          const d = diasQueRestam(i);
          return (
            <li key={i.thread.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="min-w-0 max-w-[22rem] truncate font-medium text-slate-700 dark:text-white/80">{i.thread.titulo}</span>
              <span>{i.mensagens.length} {i.mensagens.length === 1 ? "mensagem" : "mensagens"}, some em {d} {d === 1 ? "dia" : "dias"}</span>
              <button type="button" className={bt} onClick={() => voltar(i)}>Trazer de volta</button>
              <button type="button" className={bt} onClick={() => { tirarDaLixeira(armazem, escopo, i.thread.id); setRecado(""); reler(); }}>Apagar de vez</button>
            </li>
          );
        })}
      </ul>
      <button type="button" className={`${bt} mt-2`} onClick={() => { esvaziarLixeira(armazem, escopo); setRecado(""); reler(); }}>Esvaziar a lixeira</button>
      {recado ? <p role="status" className="mt-1.5">{recado}</p> : null}
    </details>
  );
}
