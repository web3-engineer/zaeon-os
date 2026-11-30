"use client";
/** CardEstudoChat — o estudo que o chat criou/moveu (answer.estudo): título, o que aconteceu e o botão que abre o estudo. */
import { abrirEstudo } from "@/lib/chat/conversasNav";
import type { StructuredAnswer } from "@/lib/agent/contracts";

const MOTIVO: Record<string, string> = {
  sem_estudo: "Esta conversa ainda não está num estudo (ou você não pode escrever nele).",
  licao_nao_encontrada: "Não achei essa lição no estudo.",
};

export default function CardEstudoChat({ estudo }: { estudo: NonNullable<StructuredAnswer["estudo"]> }) {
  const linha = estudo.motivo === "ja_tem_estudo" ? `Esta conversa já está no estudo ${estudo.titulo}.` : estudo.motivo ? (MOTIVO[estudo.motivo] ?? "Não consegui mexer no estudo agora.") : estudo.acao === "criado" ? "Estudo criado" : `Vou salvar em ${estudo.licao ?? "outra lição"}`;
  return (
    <div className="mt-3 flex items-center gap-3 rounded-xl border border-cyan-400/30 bg-[#0b2c4d]/90 px-3 py-2.5 text-sky-50">
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13.5px] font-semibold">{estudo.titulo}</div>
        <div className="text-[11.5px] text-sky-200/80">{linha}</div>
      </div>
      {estudo.estudoId ? (
        <button type="button" onClick={() => abrirEstudo(estudo.estudoId)}
          className="flex-none rounded-lg border border-cyan-300/60 px-3 py-1.5 text-[12.5px] font-medium text-cyan-100 transition hover:bg-white/10">Abrir o estudo</button>
      ) : null}
    </div>
  );
}
