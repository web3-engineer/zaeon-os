"use client";
/**
 * PainelConselho — o painel da MESA DO CONSELHO da nave (fatia "conselho" do coworking vivo): a afirmação em debate,
 * o voto e o porquê de cada um dos três, o veredito e o histórico da rodada. Em demonstração, um aviso fixo diz isso.
 */
import { useEffect, useRef } from "react";
import { ASSENTOS, COR_VEREDITO, COR_VOTO, PAPEIS, ROTULO_PENDENCIA, ROTULO_VEREDITO, ROTULO_VOTO, fraseDaMesa, type Debate, type EstadoMesa } from "@/lib/cyber/coworking/mesaConselho";

const hex = (c: number) => `#${c.toString(16).padStart(6, "0")}`;

function Votos({ d, falou }: { d: Debate; falou?: string | null }) {
  return (
    <ul className="mt-3 grid gap-2 sm:grid-cols-3">
      {PAPEIS.map((p) => { const v = d.votos[p]; return (
        <li key={p} data-lugar={p} data-falou={falou === p ? "sim" : undefined} className={`rounded-xl border p-3 ${falou === p ? "border-white/40 bg-white/10" : "border-white/10 bg-white/5"}`}>
          <p className="flex items-center gap-2 text-xs font-semibold" style={{ color: hex(ASSENTOS[p].cor) }}><span aria-hidden className="h-2 w-2 rounded-full" style={{ background: hex(ASSENTOS[p].cor) }} />{ASSENTOS[p].nome}</p>
          <p className="mt-0.5 text-[11px] text-white/50">{ASSENTOS[p].faz}</p>
          {v ? <>
            <p className="mt-2 text-sm font-semibold" style={{ color: hex(COR_VOTO[v.voto]) }}>{ROTULO_VOTO[v.voto]}</p>
            {v.porque && <p className="mt-1 text-xs leading-relaxed text-white/75">{v.porque}</p>}
          </> : <p className="mt-2 text-xs text-white/40">ainda não votou</p>}
        </li>
      ); })}
    </ul>
  );
}

export default function PainelConselho({ mesa, demo, tocando, tocarDemo, fechar, estudoEmFoco }: { mesa: EstadoMesa; demo: boolean; tocando: boolean; tocarDemo: () => void; fechar: () => void; /** há um estudo em foco (o último aberto pela nave)? */ estudoEmFoco: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = dialog.current; if (d && !d.open) d.showModal(); }, []);
  const passados = mesa.historico.filter((d) => d.chave !== mesa.atual?.chave);
  return (
    <dialog ref={dialog} onClose={fechar} onClick={(e) => { if (e.target === dialog.current) fechar(); }} aria-labelledby="painel-conselho-titulo"
      className="m-auto w-[min(94vw,760px)] rounded-3xl border border-violet-300/30 bg-[#0a0a1c]/95 p-0 text-white shadow-2xl backdrop:bg-black/60">
      <div className="flex max-h-[min(88vh,760px)] flex-col p-5 sm:p-6">
        <header className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-violet-200/80">Mesa da nave</p>
            <h2 id="painel-conselho-titulo" className="mt-1 text-xl font-semibold">Conselho</h2>
            <p className="mt-1 text-sm text-white/65">Três IAs conferem cada afirmação de um estudo: uma verifica, uma olha como especialista e uma tenta derrubar.</p>
          </div>
          <button type="button" onClick={fechar} aria-label="Fechar" className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full border border-white/15 text-white/80 hover:bg-white/10">✕</button>
        </header>

        {demo && <p role="note" data-demo className="mt-4 rounded-xl border border-amber-300/40 bg-amber-400/10 px-3 py-2 text-sm text-amber-100"><strong>Demonstração.</strong> Este debate é um exemplo pronto, com um assunto de escola. Não é sobre um estudo seu e nada aqui foi verificado de verdade.</p>}

        <div className="mt-4 min-h-0 flex-1 overflow-y-auto pr-1">
          <p role="status" aria-live="polite" className="text-xs font-semibold uppercase tracking-[0.16em] text-white/55">{fraseDaMesa(mesa)}</p>
          {mesa.atual ? (
            <section className="mt-2 rounded-2xl border border-white/10 bg-white/5 p-4" data-afirmacao-atual>
              <p className="text-base leading-relaxed">“{mesa.atual.afirmacao}”</p>
              <Votos d={mesa.atual} falou={mesa.falou} />
              {mesa.atual.veredito && <p className="mt-3 text-sm font-semibold" style={{ color: hex(COR_VEREDITO[mesa.atual.veredito]) }}>Veredito: {ROTULO_VEREDITO[mesa.atual.veredito]}{mesa.atual.pendencia ? <span className="font-normal text-white/60"> · {ROTULO_PENDENCIA[mesa.atual.pendencia]}</span> : null}</p>}
            </section>
          ) : mesa.fase === "vazia" ? (
            <section className="mt-2 rounded-2xl border border-white/10 bg-white/5 p-4 text-sm leading-relaxed text-white/75">
              <p>Não há debate na mesa agora.</p>
              <p className="mt-2">{estudoEmFoco ? "Quando o Conselho conferir o estudo que você abriu por aqui, o debate aparece nesta mesa, ao vivo." : "Abra um estudo pelos terminais da nave: quando o Conselho conferir esse estudo, o debate aparece nesta mesa, ao vivo."}</p>
              <p className="mt-2 text-white/55">Essa conferência ao vivo ainda está chegando. Enquanto isso, dá pra ver como é com um exemplo.</p>
            </section>
          ) : null}

          {passados.length > 0 && (
            <section className="mt-5">
              <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-white/55">Já decididas nesta rodada</h3>
              <ul className="mt-2 space-y-2">
                {passados.map((d) => (
                  <li key={d.chave} className="rounded-xl border border-white/10 bg-white/5 p-3">
                    <p className="text-sm">“{d.afirmacao}”</p>
                    <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                      {d.veredito ? <span className="font-semibold" style={{ color: hex(COR_VEREDITO[d.veredito]) }}>{ROTULO_VEREDITO[d.veredito]}</span> : <span className="text-white/50">sem veredito</span>}
                      {PAPEIS.map((p) => d.votos[p] && <span key={p} className="text-white/60">{ASSENTOS[p].nome}: <span style={{ color: hex(COR_VOTO[d.votos[p]!.voto]) }}>{ROTULO_VOTO[d.votos[p]!.voto]}</span></span>)}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <footer className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
          <button type="button" onClick={tocarDemo} disabled={tocando} className="min-h-[42px] rounded-full bg-violet-300 px-4 text-sm font-semibold text-slate-950 disabled:opacity-50">{tocando ? "Demonstração em andamento…" : demo ? "Ver a demonstração de novo" : "Ver uma demonstração"}</button>
          <button type="button" onClick={fechar} className="min-h-[42px] rounded-full border border-white/15 px-4 text-sm text-white/80">Fechar</button>
        </footer>
      </div>
    </dialog>
  );
}
