"use client";
/** TETO DE GASTO DA CONVERSA: a pessoa escolhe quantos mil tokens (estimados pelo tamanho do texto) uma conversa pode usar.
 *  Aqui ela define e vê o quanto já foi; o chat pede um sim antes de enviar quando o teto foi atingido. Vale neste aparelho. */
import { useEffect, useState } from "react";
import { estadoDoOrcamento, tokensDe } from "@/lib/llm/custo";
import type { Armazem } from "@/lib/chat/threads";

export const CHAVE_TETO = "zaeon.chat.teto.v1";
export const TETO_MAXIMO = 2_000_000;
/** tokens; 0 = sem teto */
export function lerTeto(a: Pick<Armazem, "getItem">): number { try { const n = Number(a.getItem(CHAVE_TETO)); return Number.isFinite(n) && n > 0 ? Math.min(TETO_MAXIMO, Math.round(n)) : 0; } catch { return 0; } }
export function guardarTeto(a: Armazem, tokens: number): number {
  const n = Number.isFinite(tokens) && tokens > 0 ? Math.min(TETO_MAXIMO, Math.round(tokens)) : 0;
  try { if (n) a.setItem(CHAVE_TETO, String(n)); else a.removeItem(CHAVE_TETO); } catch { /* sem espaço: vale só nesta visita */ }
  return n;
}
/** a conversa (pelo total de letras) já bateu no teto guardado? */
export const passouDoTeto = (a: Pick<Armazem, "getItem">, letras: number): boolean => estadoDoOrcamento(tokensDe(letras), lerTeto(a)).bloqueia;

export function TetoDaConversa({ armazem, letras }: { armazem: Armazem; letras: number }) {
  const [teto, setTeto] = useState(0);
  useEffect(() => setTeto(lerTeto(armazem)), [armazem]);
  const e = estadoDoOrcamento(tokensDe(letras), teto), anel = "focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
  return (
    <details className="basis-full">
      <summary className={`w-fit cursor-pointer select-none rounded ${anel}`}>Teto de gasto{teto ? `: ${Math.round(teto / 1000)} mil tokens, ${Math.min(999, Math.round(e.fracao * 100))}% usados` : ""}</summary>
      <label className="mt-1.5 flex flex-wrap items-center gap-2">Quanto uma conversa pode usar, em milhares de tokens (vazio = sem teto):
        <input type="number" min={0} max={TETO_MAXIMO / 1000} step={10} value={teto ? Math.round(teto / 1000) : ""} onChange={(ev) => setTeto(guardarTeto(armazem, ev.target.valueAsNumber * 1000))} className={`w-24 rounded border border-slate-300 bg-transparent px-1.5 py-0.5 text-slate-800 dark:border-white/15 dark:text-white/90 ${anel}`} />
      </label>
      <p className="mt-1">A conta é uma estimativa pelo tamanho do texto da conversa. Quando o teto é atingido, eu peço um sim antes de enviar a próxima mensagem.</p>
      {e.recado ? <p role="status" className="mt-1 font-semibold">{e.nivel === "estourou" ? `O teto de ${Math.round(teto / 1000)} mil tokens foi atingido.` : e.recado}</p> : null}
    </details>
  );
}
/** a faixa que aparece em cima do campo quando a pessoa tenta enviar com o teto atingido */
export function SimDoTeto({ aoEnviar, aoDesistir }: { aoEnviar: () => void; aoDesistir: () => void }) {
  const bt = "rounded-full border border-slate-300 px-3 py-0.5 font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 dark:border-white/15";
  return (
    <div role="alert" className="flex flex-wrap items-center gap-2 px-1 pb-2 text-[12px] text-slate-700 dark:text-white/80">
      <span>Esta conversa atingiu o teto de gasto que você definiu.</span>
      <button type="button" className={bt} onClick={aoEnviar}>Enviar mesmo assim</button>
      <button type="button" className={bt} onClick={aoDesistir}>Não enviar</button>
    </div>
  );
}
