"use client";
/** Trazer de outro agente: a pessoa cola o que usava em outro app e vê o plano antes de aplicar. Nada sai do aparelho
 *  (lib/agent/migrarDeOutroAgente). Fechado por padrão, dentro dos Ajustes do chat. */
import { useMemo, useState } from "react";
import { NOME_MOTIVO, planejarMigracao, resumoDoPlano } from "@/lib/agent/migrarDeOutroAgente";
import { PACOTES_DE_REGRAS, type Preferencias } from "@/lib/agent/preferenciasDoTurno";

const anel = "focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
export function TrazerDeOutroAgente({ valor, aoMudar }: { valor: Preferencias; aoMudar: (p: Preferencias) => void }) {
  const [texto, setTexto] = useState(""), [feito, setFeito] = useState("");
  const plano = useMemo(() => (texto.trim() ? planejarMigracao(texto, valor) : null), [texto, valor]);
  const aplicar = () => { if (!plano?.entra.length) return; aoMudar(plano.preferencias); setTexto(""); setFeito("Aplicado. Confira em Suas instruções para as respostas e em Regras sempre ligadas."); };
  return (
    <details className="basis-full" data-trazer-de-outro-agente>
      <summary className={`w-fit cursor-pointer select-none rounded ${anel}`}>Trazer de outro agente</summary>
      <label className="mt-1.5 block">Cole o que você usava em outro app: instruções personalizadas, um CLAUDE.md ou AGENTS.md, regras do editor ou memórias exportadas. Eu mostro o que entra antes de mudar qualquer coisa:
        <textarea value={texto} onChange={(e) => { setTexto(e.target.value); setFeito(""); }} rows={4} spellCheck={false} className={`mt-1 block w-full max-w-xl rounded border border-slate-300 bg-transparent p-1.5 text-slate-800 dark:border-white/15 dark:text-white/85 ${anel}`} />
      </label>
      {plano ? (
        <div className="mt-1.5" data-plano-de-migracao>
          <ul role="status" className="flex flex-col gap-0.5">{resumoDoPlano(plano).map((f) => <li key={f}>{f}</li>)}</ul>
          {plano.entra.length ? (
            <details className="mt-1"><summary className={`w-fit cursor-pointer select-none rounded ${anel}`}>O que entra ({plano.entra.length})</summary>
              <ul className="mt-1 flex flex-col gap-0.5">{plano.entra.map((e) => <li key={`${e.linha}:${e.texto}`}>Linha {e.linha}: {e.texto} <span className="opacity-80">→ {e.destino.tipo === "instrucoes" ? "suas instruções" : e.destino.tipo === "regra" ? `regra ${PACOTES_DE_REGRAS[e.destino.regra].nome}` : "sem perguntas de volta"}</span></li>)}</ul>
            </details>
          ) : null}
          {plano.fora.length ? (
            <details className="mt-1"><summary className={`w-fit cursor-pointer select-none rounded ${anel}`}>O que fica de fora ({plano.fora.length})</summary>
              <ul className="mt-1 flex flex-col gap-0.5">{plano.fora.map((f) => <li key={`${f.linha}:${f.motivo}`}>Linha {f.linha}: {f.texto} <span className="opacity-80">({NOME_MOTIVO[f.motivo]})</span></li>)}</ul>
            </details>
          ) : null}
          <button type="button" disabled={!plano.entra.length} onClick={aplicar} className={`mt-1.5 rounded border border-slate-300 px-2 py-0.5 disabled:opacity-50 dark:border-white/15 ${anel}`}>Aplicar aos meus ajustes</button>
        </div>
      ) : null}
      <p aria-live="polite" className="mt-1">{feito}</p>
    </details>
  );
}
