"use client";
/** Horário de estudo: a pessoa escreve quando quer estudar ("seg a sex 18h"), confere a leitura e leva para o calendário dela.
 *  A frase fica neste aparelho, por estudo. Frase que não dá para ler não vira palpite. */
import { useEffect, useMemo, useState } from "react";
import { descreverAgenda, lerAgenda, proximaVez } from "@/lib/chore/agendaNatural";
import { agendaEmIcs } from "@/lib/chore/agendaIcs";
import { chaveDoEstudo } from "@/lib/estudo/favoritas";
import { nomeDoArquivo } from "@/lib/docs/exportarMd";
import { C } from "../estilo";

export const chaveDoHorario = (titulo: string) => chaveDoEstudo(titulo).replace("favoritas", "horario");
export default function HorarioDeEstudo({ titulo, agora }: { titulo: string; agora?: Date }) {
  const [frase, setFrase] = useState("");
  useEffect(() => { try { setFrase((window.localStorage.getItem(chaveDoHorario(titulo)) ?? "").slice(0, 120)); } catch { /* sem armazenamento */ } }, [titulo]);
  const mudar = (v: string) => { const t = v.slice(0, 120); setFrase(t); try { if (t.trim()) window.localStorage.setItem(chaveDoHorario(titulo), t); else window.localStorage.removeItem(chaveDoHorario(titulo)); } catch { /* sem armazenamento */ } };
  const a = useMemo(() => (frase.trim() ? lerAgenda(frase) : null), [frase]);
  const ref = agora ?? new Date(), ics = a ? agendaEmIcs(`Estudar: ${titulo}`, a, ref, { nota: "Horário de estudo marcado na Zaeon." }) : null;
  const borda = { borderColor: C.fio, background: C.folha };
  const baixar = () => { if (!ics) return; const u = URL.createObjectURL(new Blob([ics], { type: "text/calendar" })); const el = document.createElement("a"); el.href = u; el.download = nomeDoArquivo(`${titulo} horario`, "ics"); el.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); };
  return (
    <details className="mt-5">
      <summary className="z-foco w-fit cursor-pointer text-[14px] font-semibold">Horário de estudo{a && ics ? `: ${descreverAgenda(a)}` : ""}</summary>
      <label className="mt-3 flex flex-col gap-1.5 text-[13px]" style={{ color: C.suave }}>Quando você quer estudar?
        <input value={frase} onChange={(e) => mudar(e.target.value)} placeholder="seg a sex 18h" className="z-foco w-full max-w-sm rounded-xl border px-3 py-2 text-[15px]" style={{ ...borda, color: C.tinta }} />
      </label>
      <p aria-live="polite" className="mt-2 text-[13.5px] leading-relaxed" style={{ color: C.suave }}>
        {!frase.trim() ? "Escreva do seu jeito: \"toda segunda às 8h\", \"todo dia 7h30\", \"dia 5 de cada mês às 9h\"."
          : !a ? "Não entendi esse horário. Diga o dia e a hora, como \"terça e quinta às 19h\"."
          : !ics ? `Entendi ${descreverAgenda(a)}, mas isso não cabe num calendário. Diga um dia e uma hora.`
          : `Entendi: ${descreverAgenda(a)}. A próxima vez é ${proximaVez(a, ref).toLocaleString("pt-BR", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}.`}
      </p>
      <button type="button" className="z-foco z-alvo mt-3 rounded-full border px-4 py-2 text-[14px] font-semibold disabled:opacity-50" style={borda} disabled={!ics} onClick={baixar}>Pôr no meu calendário</button>
    </details>
  );
}
