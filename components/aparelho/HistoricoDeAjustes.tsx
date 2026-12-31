"use client";
/** Histórico dos ajustes do chat neste aparelho: cada mudança em frases, com "voltar a como estava antes".
 *  Tudo no navegador (lib/aparelho/historicoDeAjustes). Fechado por padrão. */
import { useEffect, useState } from "react";
import { CHAVE_HISTORICO, diferencas, gravarAjustes, lerHistorico, type Versao } from "@/lib/aparelho/historicoDeAjustes";

const BOTAO = "rounded-full border border-slate-300 px-3 py-1 text-[13px] text-slate-800 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-500 dark:border-white/20 dark:text-white/90 dark:hover:bg-white/10";
const quando = (iso: string) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
export default function HistoricoDeAjustes() {
  const [hist, setHist] = useState<Versao[] | null>(null), [recado, setRecado] = useState("");
  const reler = () => { try { setHist(lerHistorico(window.localStorage.getItem(CHAVE_HISTORICO))); } catch { setHist([]); } };
  useEffect(reler, []);
  const voltar = (v: Versao) => { try { setHist(gravarAjustes(window.localStorage, v.antes)); setRecado("Pronto: os ajustes voltaram a como estavam antes dessa mudança. Vale na próxima vez que você abrir o chat."); } catch { setRecado("Não consegui gravar neste aparelho."); } };
  const apagar = () => { try { window.localStorage.removeItem(CHAVE_HISTORICO); setHist([]); setRecado("Histórico apagado. Os ajustes atuais continuam como estão."); } catch { setRecado("Não consegui apagar neste aparelho."); } };
  return (
    <details data-historico-de-ajustes className="mt-3 rounded-xl border border-slate-200 p-4 dark:border-white/10" onToggle={(e) => { if ((e.currentTarget as HTMLDetailsElement).open) reler(); }}>
      <summary className="cursor-pointer select-none text-sm font-semibold text-slate-900 dark:text-white">Histórico dos ajustes do chat</summary>
      <p className="mt-2 text-sm text-slate-600 dark:text-white/60">Cada mudança que você fez nos ajustes do chat neste aparelho, da mais recente para a mais antiga. Guardo as últimas 30. Nada disso é enviado.</p>
      {hist && !hist.length ? <p className="mt-2 text-sm text-slate-600 dark:text-white/60">Ainda não há mudanças registradas neste aparelho.</p> : null}
      {hist?.length ? (
        <>
          <ol className="mt-3 flex flex-col gap-3">
            {hist.map((v, i) => (
              <li key={v.quando + i} className="text-sm text-slate-700 dark:text-white/75">
                <p className="font-semibold text-slate-900 dark:text-white">{quando(v.quando)}</p>
                <ul className="mt-0.5 list-disc pl-5">{diferencas(v.antes, v.depois).map((f) => <li key={f}>{f}</li>)}</ul>
                <button type="button" className={`${BOTAO} mt-1.5`} onClick={() => voltar(v)}>Voltar a como estava antes</button>
              </li>
            ))}
          </ol>
          <button type="button" className={`${BOTAO} mt-4`} onClick={apagar}>Apagar o histórico</button>
        </>
      ) : null}
      <p aria-live="polite" className="mt-2 text-sm text-slate-700 dark:text-white/75">{recado}</p>
    </details>
  );
}
