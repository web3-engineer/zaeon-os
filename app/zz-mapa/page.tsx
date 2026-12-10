"use client";
// PRÉVIA LOCAL do MAPA VIVO do estudo (dados de mentira, sem login nem banco): os quatro estudos de exemplo
// (código, hardware, saúde, pesquisa), um por vez, no estilo escolhido no Painel de visão — o mesmo da sala.
import { useState } from "react";
import MapaDoEstudo from "@/components/estudo/mapa/MapaDoEstudo";
import { AUTORES_EXEMPLO, EXEMPLOS_MAPA } from "@/lib/estudo/mapa/exemplos";
import { C, LETRA } from "@/components/estudo/estilo";

export default function PreviaMapa() {
  const [i, setI] = useState(0);
  const ex = EXEMPLOS_MAPA[i];
  return (
    <main className="fixed inset-0 z-[110] flex flex-col" style={{ background: C.fundo, fontFamily: LETRA, color: C.tinta }}>
      <nav className="flex flex-wrap items-center gap-2 border-b px-4 py-2 text-[13px]" style={{ borderColor: C.linha }} aria-label="Estudos de exemplo">
        <span style={{ color: C.apagado }}>Prévia · Mapa vivo</span>
        {EXEMPLOS_MAPA.map((e, k) => (
          <button key={e.dominio} type="button" aria-pressed={k === i} onClick={() => setI(k)} className="z-foco rounded-full border px-3 py-0.5"
            style={{ borderColor: k === i ? C.ambar : C.fio, color: k === i ? C.ambar : C.suave }}>
            {e.rotulo}
          </button>
        ))}
        <span className="ml-auto text-[12px]" style={{ color: C.apagado }}>{ex.obs}</span>
      </nav>
      <div className="min-h-0 flex-1">
        <MapaDoEstudo key={ex.dominio} mapa={ex.mapa} userId={null}
          nomeDoAutor={(id) => (id ? AUTORES_EXEMPLO[id]?.nome : undefined)}
          corDoAutor={(id) => (id && AUTORES_EXEMPLO[id]?.cor) || "rgba(127,224,255,.45)"} />
      </div>
    </main>
  );
}
