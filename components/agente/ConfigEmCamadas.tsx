"use client";
/** Configuração em camadas com travas: as camadas escritas são resolvidas e a tela mostra o valor final de cada
 *  ajuste, de onde veio e o que a trava barrou (lib/agent/configEmCamadas). Só resolve; não aplica. Fechado por padrão. */
import { useMemo, useState } from "react";
import { resolucaoEmTexto, resolverCamadas } from "@/lib/agent/configEmCamadas";

const campo = "rounded border border-slate-300 bg-transparent px-2 py-1 text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const rot = "flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60";
const bt = "rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
export default function ConfigEmCamadas() {
  const [texto, setTexto] = useState(""), [recado, setRecado] = useState("");
  const r = useMemo(() => (texto.trim() ? resolverCamadas(texto) : null), [texto]), barradas = r ? r.ajustes.reduce((n, a) => n + a.barradas.length, 0) : 0;
  const copiar = async () => { if (!r) return; try { await navigator.clipboard.writeText(resolucaoEmTexto(r)); setRecado("Resultado copiado."); } catch { setRecado("Não consegui copiar; selecione o texto e copie à mão."); } };
  return (
    <details data-config-em-camadas>
      <summary className="w-fit cursor-pointer select-none rounded text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Configuração em camadas com travas</summary>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Para saber que valor vale no fim quando a casa, a equipe e a pessoa configuram a mesma coisa. Escreva as camadas da mais geral para a mais específica; a de baixo sobrepõe a de cima, menos o que foi travado.</p>
      <label className={`${rot} mt-3`}>Camadas: [nome] numa linha, depois ajuste = valor; comece com ! para travar
        <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={7} spellCheck={false} className={`${campo} w-full max-w-2xl font-mono`} />
      </label>
      {r && r.erros.length ? <ul data-erros className="mt-2 max-w-2xl list-disc pl-5 text-[13px] text-amber-700 dark:text-amber-300">{r.erros.map((e) => <li key={e}>{e}</li>)}</ul> : null}
      {r && !r.ajustes.length ? <p role="alert" className="mt-3 text-sm text-amber-700 dark:text-amber-300">Não li nenhum ajuste. Comece com [nome da camada] e escreva ajuste = valor.</p> : null}
      {r && r.ajustes.length ? (
        <div className="mt-3 max-w-3xl text-sm text-slate-700 dark:text-white/75">
          <p role="status" className="font-semibold text-slate-900 dark:text-white">{r.ajustes.length} {r.ajustes.length === 1 ? "ajuste" : "ajustes"} em {r.camadas.length} {r.camadas.length === 1 ? "camada" : "camadas"}: {r.camadas.join(" > ")}. {barradas ? `${barradas} ${barradas === 1 ? "tentativa barrada" : "tentativas barradas"} por trava.` : "Nenhuma tentativa barrada."}</p>
          <div className="mt-2 overflow-x-auto"><table className="w-full text-left text-[13px]"><thead><tr className="text-slate-600 dark:text-white/60"><th scope="col" className="py-1 pr-3 font-semibold">Ajuste</th><th scope="col" className="py-1 pr-3 font-semibold">Vale</th><th scope="col" className="py-1 pr-3 font-semibold">Vem de</th><th scope="col" className="py-1 font-semibold">Trava e tentativas barradas</th></tr></thead>
            <tbody>{r.ajustes.map((a) => <tr key={a.chave} data-ajuste={a.chave} className="border-t border-slate-200 dark:border-white/10"><th scope="row" className="py-1 pr-3 font-mono font-normal">{a.chave}</th><td className="py-1 pr-3 font-mono">{a.valor}</td><td className="py-1 pr-3">{a.origem}</td><td className="py-1">{a.travadoPor ? `Travado por ${a.travadoPor}.` : "Sem trava."}{a.barradas.length ? ` Barrou ${a.barradas.map((x) => `${x.camada} (${x.valor})`).join(", ")}.` : ""}</td></tr>)}</tbody></table></div>
          <button type="button" className={`${bt} mt-3`} onClick={() => void copiar()}>Copiar o resultado</button>
          <p className="mt-2 text-[13px] text-slate-600 dark:text-white/60">Só resolvo o que você escreveu aqui. Não leio nem mudo a configuração da Zaeon.</p>
        </div>
      ) : null}
      <p aria-live="polite" className="mt-1 text-[13px] text-slate-600 dark:text-white/60">{recado}</p>
    </details>
  );
}
