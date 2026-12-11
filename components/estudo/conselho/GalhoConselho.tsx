"use client";
/**
 * GalhoConselho — o galho "Conselho" do mapa: os 7 níveis do ciclo (Interpretar → Lançar). Decidido = aceso;
 * debatendo = pulsando; ainda não chegou = apagado. As opções NÃO escolhidas do nível ficam apagadas e clicáveis.
 */
import { useState } from "react";
import { NIVEIS, ROTULO_NIVEL } from "@/lib/conselho/referencias";
import type { NoVisto } from "@/lib/conselho/server";
import { C, LETRA } from "../estilo";

const NOME_ESTADO: Record<string, string> = { aberto: "na fila", debatendo: "debatendo", decidido: "decidido", humano: "espera o dono do estudo", vetado: "vetado", falhou: "não concluiu" };
const corDo = (estado: string | undefined) => (estado === "decidido" ? C.verde : estado === "debatendo" ? C.ambar : estado === "humano" || estado === "vetado" ? C.coral : estado ? C.traco : C.fio);

export default function GalhoConselho({ nos, ciclo, compacto }: { nos: NoVisto[]; ciclo: number; compacto?: boolean }) {
  const [aberta, setAberta] = useState<string | null>(null);
  // por nível, o nó mais novo do ciclo (o veto reabre o mesmo nível)
  const porNivel = new Map<number, NoVisto>();
  for (const n of nos) if (n.ciclo === ciclo && n.estado !== "vetado") porNivel.set(n.nivel, n);
  return (
    <section aria-label={`Galho do conselho, ciclo ${ciclo}`} data-galho-conselho style={{ fontFamily: LETRA, color: C.tinta }}>
      <ol className={`m-0 list-none p-0 ${compacto ? "flex flex-wrap items-start gap-x-1 gap-y-2" : "grid gap-0"}`}>
        {NIVEIS.map((nivel, i) => {
          const n = porNivel.get(i + 1), cor = corDo(n?.estado), escolhida = n?.registro?.escolhida ?? null;
          const titulo = n?.opcoes.find((o) => o.id === escolhida)?.titulo;
          const outras = n?.estado === "decidido" ? n.opcoes.filter((o) => o.id !== escolhida) : [];
          return (
            <li key={nivel} data-nivel={i + 1} data-estado={n?.estado ?? "futuro"} className={compacto ? "flex items-center gap-1" : "relative pb-3 pl-7"} style={{ opacity: n ? 1 : 0.5 }}>
              {!compacto && i < NIVEIS.length - 1 && <span aria-hidden className="absolute bottom-0 left-[8px] top-[18px] w-px" style={{ background: n?.estado === "decidido" ? C.verde : C.linha }} />}
              <span aria-hidden className={`${compacto ? "" : "absolute left-0 top-[2px] "}inline-grid h-[17px] w-[17px] flex-none place-items-center rounded-full text-[10px] font-semibold${n?.estado === "debatendo" ? " z-cons-debatendo" : ""}`}
                style={{ border: `1.5px solid ${cor}`, background: n?.estado === "decidido" ? cor : "transparent", color: n?.estado === "decidido" ? C.fundo : cor }}>{i + 1}</span>
              <span className="text-[13px]">
                <span className="font-semibold" style={{ color: n ? C.tinta : C.apagado }}>{ROTULO_NIVEL[nivel]}</span>
                {!compacto && <span style={{ color: C.apagado }}> · {n ? NOME_ESTADO[n.estado] ?? n.estado : "ainda não chegou"}</span>}
                {compacto && i < NIVEIS.length - 1 && <span aria-hidden className="mx-1" style={{ color: C.fio }}>—</span>}
              </span>
              {!compacto && titulo && <div className="mt-0.5 text-[13px]" style={{ color: C.verde }}>Escolhido: {titulo}</div>}
              {!compacto && outras.length > 0 && (
                <ul className="m-0 mt-1 flex list-none flex-wrap gap-1.5 p-0">
                  {outras.map((o) => (
                    <li key={o.id}>
                      <button type="button" aria-expanded={aberta === `${n!.id}:${o.id}`} onClick={() => setAberta(aberta === `${n!.id}:${o.id}` ? null : `${n!.id}:${o.id}`)}
                        className="z-foco rounded-[3px] border px-2 py-0.5 text-left text-[12px]" style={{ borderColor: C.linha, color: C.apagado }}>
                        {o.titulo}
                      </button>
                      {aberta === `${n!.id}:${o.id}` && <p className="mt-1 max-w-[52ch] text-[12.5px] leading-snug" style={{ color: C.suave }}>Não escolhida. {o.racional}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
