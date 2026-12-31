"use client";
/** O diário do estudo, fechado numa linha: o que a pessoa fez em cada dia e quantos dias seguidos ela vem estudando. */
import { useEffect, useState } from "react";
import { anotarNoDiario, diasDoDiario, sequencia, type DiaDoDiario } from "@/lib/estudo/diario";
import { tempoEmPalavras } from "@/lib/estudo/infografico";
import type { ResumoDoEstudo } from "@/lib/estudo/resultado";
import { C } from "../estilo";

const quando = (dia: string) => { const t = new Date(`${dia}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" }); return t.charAt(0).toLocaleUpperCase("pt-BR") + t.slice(1); };
export function fraseDoDia(d: DiaDoDiario): string {
  const p = [d.licoes ? `${d.licoes} ${d.licoes === 1 ? "lição feita" : "lições feitas"}` : "", d.perguntas ? `${d.perguntas} ${d.perguntas === 1 ? "pergunta respondida" : "perguntas respondidas"}` : "", d.seg >= 60 ? `${tempoEmPalavras(d.seg)} de estudo` : ""].filter(Boolean);
  return p.join(", ");
}
export default function DiarioDeEstudo({ titulo, resumo, agora }: { titulo: string; resumo: ResumoDoEstudo; agora?: Date }) {
  const [dias, setDias] = useState<DiaDoDiario[]>([]);
  const hoje = agora ?? new Date(), { feitas, respondidas, seg } = resumo;
  useEffect(() => { try { setDias(diasDoDiario(anotarNoDiario(window.localStorage, titulo, { feitas, respondidas, seg }, agora ?? new Date()))); } catch { /* sem armazenamento */ } }, [titulo, feitas, respondidas, seg, agora]);
  if (!dias.length) return null;
  const seguidos = sequencia(dias, hoje);
  return (
    <details className="mt-5">
      <summary className="z-foco w-fit cursor-pointer text-[14px] font-semibold">Diário do estudo ({dias.length} {dias.length === 1 ? "dia" : "dias"}{seguidos >= 2 ? `, ${seguidos} seguidos` : ""})</summary>
      <ul className="mt-3 space-y-2 text-[14.5px] leading-snug">
        {dias.slice(0, 30).map((d) => (<li key={d.dia}><span className="font-semibold">{quando(d.dia)}</span><span style={{ color: C.suave }}>: {fraseDoDia(d)}</span></li>))}
      </ul>
      <p className="mt-3 text-[13px] leading-relaxed" style={{ color: C.suave }}>O diário é anotado quando você abre o Resumo e fica só neste aparelho.{dias.length > 30 ? " Aparecem os 30 dias mais recentes." : ""}</p>
    </details>
  );
}
