"use client";
/**
 * TelaSkins — a TELA DE SKINS da nave inicial (fatia "skins" do coworking vivo): ver as skins e trocar na hora.
 * Abre com F no painel da cabine. Cada cartão desenha a PLANTA da nave naquela skin (lib/cyber/coworking/skinNave).
 */
import { useEffect, useRef } from "react";
import type { SkinMini } from "@/lib/cyber/naveMini";
import { CARTOES_SKIN, plantaDaSkin, type CartaoSkin } from "@/lib/cyber/coworking/skinNave";

function Planta({ c }: { c: CartaoSkin }) {
  const p = plantaDaSkin(c.id);
  return (
    <svg viewBox={p.caixa.join(" ")} role="img" aria-label={`Planta da nave na skin ${c.nome}`} className="h-[190px] w-full rounded-xl" style={{ background: c.cores.fundo }}>
      <polygon points={p.casco} fill="none" stroke={c.cores.casco} strokeWidth={0.28} />
      {p.moveis.map((m, i) => <rect key={i} x={m.x} y={m.y} width={m.w} height={m.h} rx={0.18} fill={m.destaque ? c.cores.destaque : c.cores.movel} opacity={m.destaque ? 0.95 : 0.7} />)}
    </svg>
  );
}

export default function TelaSkins({ atual, podeTrocar, escolher, fechar }: { atual: SkinMini; podeTrocar: boolean; escolher: (s: SkinMini) => void; fechar: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = dialog.current; if (d && !d.open) d.showModal(); }, []);
  return (
    <dialog ref={dialog} onClose={fechar} onClick={(e) => { if (e.target === dialog.current) fechar(); }} aria-labelledby="tela-skins-titulo"
      className="m-auto w-[min(92vw,720px)] rounded-3xl border border-cyan-300/30 bg-[#060a1e]/95 p-0 text-white shadow-2xl backdrop:bg-black/60">
      <div className="p-5 sm:p-6">
        <header className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-cyan-200/80">Painel da cabine</p>
            <h2 id="tela-skins-titulo" className="mt-1 text-xl font-semibold">Skin da nave</h2>
          </div>
          <button type="button" onClick={fechar} aria-label="Fechar" className="flex h-[40px] w-[40px] items-center justify-center rounded-full border border-white/15 text-white/80 hover:bg-white/10">✕</button>
        </header>
        <p className="mt-2 text-sm text-white/70">{podeTrocar ? "Escolha como a nave fica por dentro. Troca na hora, e quem estiver a bordo vê a mesma nave." : "Só quem criou esta nave troca a skin. Você vê a que ela escolheu."}</p>
        <ul className="mt-4 grid gap-4 sm:grid-cols-2">
          {CARTOES_SKIN.map((c) => {
            const marcada = c.id === atual;
            return (
              <li key={c.id} className={`rounded-2xl border p-3 ${marcada ? "border-cyan-300 bg-cyan-400/10" : "border-white/10 bg-white/5"}`}>
                <Planta c={c} />
                <div className="mt-3 flex items-center justify-between gap-2">
                  <h3 className="text-base font-semibold">{c.nome}</h3>
                  {marcada && <span className="rounded-full bg-cyan-300 px-2.5 py-0.5 text-[11px] font-bold text-slate-950">Em uso</span>}
                </div>
                <p className="mt-1 min-h-[40px] text-xs leading-relaxed text-white/65">{c.resumo}</p>
                <button type="button" disabled={marcada || !podeTrocar} onClick={() => escolher(c.id)} aria-pressed={marcada}
                  className="mt-3 min-h-[42px] w-full rounded-full bg-cyan-300 px-4 text-sm font-semibold text-slate-950 disabled:bg-white/10 disabled:text-white/45">
                  {marcada ? "Esta é a skin atual" : podeTrocar ? `Usar ${c.nome}` : "Só o dono da nave troca"}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </dialog>
  );
}
