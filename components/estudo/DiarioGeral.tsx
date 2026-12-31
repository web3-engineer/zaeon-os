"use client";
/** O diário de todos os estudos, fechado numa linha em "Meus estudos": os dias estudados somando os estudos, a sequência e qual
 *  estudo está parado há mais tempo. Lê os diários deste aparelho (lib/estudo/diario); sem nenhum diário, não aparece. */
import { useEffect, useState } from "react";
import { panoramaDosEstudos, type Panorama } from "@/lib/estudo/diario";
import { fraseDoDia } from "./modo/DiarioDeEstudo";
import { C } from "./estilo";

const quando = (dia: string) => { const t = new Date(`${dia}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" }); return t.charAt(0).toLocaleUpperCase("pt-BR") + t.slice(1); };
export default function DiarioGeral({ estudos, onAbrir, agora }: { estudos: readonly { id: string; titulo: string }[]; onAbrir?: (id: string) => void; agora?: Date }) {
  const [p, setP] = useState<Panorama | null>(null);
  const chave = estudos.map((e) => e.titulo).join("\n");
  useEffect(() => { try { setP(panoramaDosEstudos(window.localStorage, chave ? chave.split("\n") : [], agora ?? new Date())); } catch { setP(null); } }, [chave, agora]);
  if (!p || !p.dias.length) return null;
  const alvo = p.retomar ? estudos.find((e) => e.titulo === p.retomar!.titulo) : undefined;
  return (
    <details className="mb-3 px-2 text-[13.5px]">
      <summary className="z-foco w-fit cursor-pointer font-semibold">Seu diário ({p.dias.length} {p.dias.length === 1 ? "dia de estudo" : "dias de estudo"}{p.seguidos >= 2 ? `, ${p.seguidos} seguidos` : ""})</summary>
      {p.retomar && (
        <p className="mt-3 leading-relaxed">
          <span className="font-semibold">{p.retomar.titulo}</span> está parado há {p.retomar.diasParado} dias.{" "}
          {alvo && onAbrir ? <button type="button" onClick={() => onAbrir(alvo.id)} className="z-foco rounded underline underline-offset-2">Retomar este estudo</button> : null}
        </p>
      )}
      <ul className="mt-3 space-y-1.5 leading-snug">
        {p.dias.slice(0, 14).map((d) => (<li key={d.dia}><span className="font-semibold">{quando(d.dia)}</span><span style={{ color: C.suave }}>: {fraseDoDia(d)}</span></li>))}
      </ul>
      <p className="mt-3 text-[12.5px] leading-relaxed" style={{ color: C.suave }}>Soma os estudos em que você já abriu o Resumo neste aparelho.{p.dias.length > 14 ? " Aparecem os 14 dias mais recentes." : ""}</p>
    </details>
  );
}
