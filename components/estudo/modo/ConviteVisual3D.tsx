"use client";
/**
 * ConviteVisual3D — o fecho de um módulo: quando o módulo tem o seu 3D (o que o gerador escreveu para ele, ou um do
 * acervo de lib/visual3d), o estudo para aqui e convida a ver tudo junto. O 3D abre na página viva, em outra aba, e o
 * estudo fica onde está. O link é público e não diz de quem é o estudo: dá para mandar para quem não está nele.
 * Mesmo vidro do "Novo estudo" (.z-novo, em estilo.ts): segue o tema e a skin da sala.
 */
import { useState } from "react";
import { Box, Link2 } from "lucide-react";
import { C } from "../estilo";
import { enderecoDoVisual, type Visual3D } from "@/lib/visual3d/acervo";

export default function ConviteVisual3D({ visual, fase, onSeguir }: { visual: Visual3D; fase: string; /** ausente = era a última lição do estudo */ onSeguir?: () => void }) {
  const [aviso, setAviso] = useState("");
  const endereco = enderecoDoVisual(visual);
  const copiar = async () => {
    try { await navigator.clipboard.writeText(`${window.location.origin}${endereco}`); setAviso("Link copiado"); }
    catch { setAviso("Não deu para copiar o link"); }
  };
  return (
    <section aria-label="Visual 3D do módulo" className="z-recado flex w-[min(440px,100%)] flex-col gap-3 rounded-[20px] border p-4 text-left" style={{ borderColor: C.fio, background: C.folha, color: C.tinta }}>
      <div>
        <p className="text-[12.5px] font-medium" style={{ color: C.suave }}>Fase “{fase}” completa</p>
        <h2 className="mt-0.5 text-[17px] font-semibold leading-snug">Veja tudo junto em 3D</h2>
        <p className="mt-1 text-[13.5px] leading-relaxed" style={{ color: C.suave }}>{visual.resumo}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <a href={endereco} target="_blank" rel="noopener" className="z-novo z-alvo" aria-label={`Ver em 3D: ${visual.titulo} (abre em outra aba)`}>
          <span className="z-novo-mais"><Box className="h-5 w-5" strokeWidth={2.2} aria-hidden /></span>
          <span className="flex flex-col">
            <span className="text-[15px] font-semibold leading-tight">Ver em 3D</span>
            <span aria-hidden className="text-[12.5px] leading-tight" style={{ color: C.suave }}>{visual.titulo} · abre em outra aba</span>
          </span>
        </a>
        <button type="button" onClick={() => void copiar()} className="z-foco z-alvo inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-[13.5px] font-medium" style={{ borderColor: C.fio, color: C.tinta }}>
          <Link2 className="h-4 w-4" aria-hidden />Copiar link
        </button>
      </div>
      <div className="flex min-h-[20px] items-center justify-between gap-3">
        <p role="status" className="text-[12.5px]" style={{ color: C.suave }}>{aviso}</p>
        {onSeguir && <button type="button" onClick={onSeguir} className="z-foco rounded-full px-2 py-1 text-[14px] font-semibold underline underline-offset-4" style={{ color: C.traco }}>Seguir estudando</button>}
      </div>
    </section>
  );
}
