"use client";
/**
 * AvatarConselho — o rosto de quem senta no conselho, com o anel no estado do agente (`EstadoAgente`) e PISCANDO
 * enquanto ele fala (classe `z-cons-falando`). Sem movimento com prefers-reduced-motion; pausa com a aba escondida.
 */
import type { EstadoAgente } from "@/lib/canal/estadoAgente";
import { estaAtivo, rotulo } from "@/lib/canal/estadoAgente";
import { C } from "../estilo";

/** quem está com a palavra: escrevendo a fala */
export const falando = (e: EstadoAgente | undefined): boolean => e === "redigindo" || e === "digitando";
const COR_ESTADO: Partial<Record<EstadoAgente, string>> = { redigindo: C.ambar, digitando: C.ambar, investigando: C.traco, pesquisando: C.traco, planejando: C.traco, entendendo: C.traco, consultando: C.verde, ferramenta: C.verde, descanso: C.coral };

export const CSS_CONSELHO = `
@keyframes z-cons-pisca { 0%, 100% { box-shadow: 0 0 0 0 rgba(255,211,107,.0); opacity: 1; } 50% { box-shadow: 0 0 0 5px rgba(255,211,107,.35); opacity: .78; } }
@keyframes z-cons-pulsa { 0%, 100% { opacity: .55; } 50% { opacity: 1; } }
@media (prefers-reduced-motion: no-preference) {
  .z-cons-falando { animation: z-cons-pisca 1.1s ease-in-out infinite; }
  .z-cons-debatendo { animation: z-cons-pulsa 1.6s ease-in-out infinite; }
}
.z-pausado .z-cons-falando, .z-pausado .z-cons-debatendo { animation-play-state: paused; }
`;

export default function AvatarConselho({ nome, avatar, estado = "ocioso", rotuloPapel, tamanho = 44, conduz }: {
  nome: string; avatar: string | null; estado?: EstadoAgente; rotuloPapel?: string; tamanho?: number; conduz?: boolean;
}) {
  const ativo = estaAtivo(estado), cor = ativo ? COR_ESTADO[estado] ?? C.traco : C.fio;
  const frase = ativo ? rotulo(nome, estado) : "";
  return (
    <span
      data-avatar-conselho data-estado={estado}
      title={`${nome}${rotuloPapel ? ` · ${rotuloPapel}` : ""}${frase ? ` — ${frase}` : ""}`}
      className={`inline-grid flex-none place-items-center overflow-hidden rounded-full${falando(estado) ? " z-cons-falando" : ""}`}
      style={{ width: tamanho, height: tamanho, border: `2px solid ${cor}`, background: C.folha, color: C.tinta, fontSize: tamanho * 0.4, outline: conduz ? `1px solid ${C.ambar}` : undefined, outlineOffset: 2 }}
    >
      {avatar ? <img src={avatar} alt="" width={tamanho} height={tamanho} className="h-full w-full object-cover" /> : <span aria-hidden>{nome.slice(0, 1).toUpperCase()}</span>}
      <span className="sr-only">{frase || nome}</span>
    </span>
  );
}
