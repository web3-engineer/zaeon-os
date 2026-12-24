"use client";
/**
 * EngrenagemCircuito + FioCircuito — o desenho "B · Circuito" da árvore do estudo (escolhido pelo dono, 08/12).
 *   Engrenagem metálica (gradiente da cor do estado até o fundo), halo quando feita/agora; SÓ A ETAPA EM
 *   QUE A PESSOA ESTÁ GIRA (`gira`); a feita fica acesa e parada, a de depois apagada e parada: bate o olho e sabe onde
 *   está (dez/2026). Quando a vez chega, ela acende.
 *   Fio = trilho de placa de circuito: o trecho do tronco até a linha, o cotovelo CHANFRADO (45°) e faíscas andando
 *   nele (CSS offset-path). Depois do "agora", o fio é pontilhado e parado; a faísca só corre no caminho até o agora. Só transform/offset animam (GPU);
 *   tudo some com prefers-reduced-motion e pausa com a aba escondida (.z-pausado, em estilo.ts).
 * Decorativos (aria-hidden): o estado continua como texto para o leitor de tela na marca da linha.
 */
import { useId } from "react";
import { caminhoEngrenagem, type EstadoLicao } from "@/lib/estudo/engrenagens";
import { C, tom } from "./estilo";

export const COR_ESTADO: Record<EstadoLicao, string> = { feita: C.traco, agora: C.ambar, depois: tom(C.traco, 34) };
/** o fio aceso é mais fraco que a engrenagem: quem brilha é a faísca */
const COR_FIO: Record<EstadoLicao, string> = { feita: tom(C.traco, 55), agora: "rgba(255,211,107,.62)", depois: tom(C.traco, 28) };
const DENTES = { licao: 8, modulo: 10 } as const;

export function EngrenagemCircuito({ estado, tipo = "licao", sentido = 1, tam, numero, gira = estado === "agora" }: {
  estado: EstadoLicao;
  tipo?: "licao" | "modulo";
  /** 1 = horário; -1 = anti-horário (irmãos alternam) */
  sentido?: 1 | -1;
  /** px; padrão 14 (lição) / 18 (módulo) */
  tam?: number;
  /** é onde a pessoa está (padrão: a de agora) */
  gira?: boolean;
  /** o número dentro da engrenagem (a coluna da árvore minimizada) */
  numero?: string;
}) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const cor = COR_ESTADO[estado], lado = tam ?? (tipo === "modulo" ? 18 : 14);
  const giro = !gira ? "" : ` z-gira-agora${sentido === -1 ? " z-gira-inverso" : ""}`;
  return (
    <svg aria-hidden data-engrenagem={estado} viewBox="-10 -10 20 20" width={lado} height={lado} data-gira={gira ? "" : undefined} className={`shrink-0 overflow-visible ${gira ? "z-acende" : ""}`} style={{ display: "block" }}>
      <defs>
        <radialGradient id={`m${id}`} cx="35%" cy="30%">
          <stop offset="0" stopColor="#ffffff" stopOpacity={estado === "depois" ? 0.35 : 0.9} />
          <stop offset=".45" stopColor={cor} />
          <stop offset="1" stopColor={C.fundo} />
        </radialGradient>
      </defs>
      {estado !== "depois" && <circle r="9.6" fill={cor} opacity=".16" />}
      <g className={`z-gira${giro}`}>
        <path d={caminhoEngrenagem(DENTES[tipo], 9)} fill={`url(#m${id})`} stroke={cor} strokeWidth=".9" strokeLinejoin="round" />
        <circle r={numero ? 5.2 : 2.4} fill={C.fundo} stroke={cor} strokeWidth=".7" />
      </g>
      {numero && (
        <text textAnchor="middle" dominantBaseline="central" fontSize={numero.length > 2 ? 4.2 : 5.4} fontWeight={700} fill={estado === "depois" ? C.suave : cor}
          style={{ fontFamily: "var(--font-space), 'Space Grotesk', system-ui, sans-serif" }}>{numero}</text>
      )}
    </svg>
  );
}

/**
 * o fio de UM nó da árvore aberta: o trecho do tronco desde o topo do `li` até a linha dele, o cotovelo chanfrado até a
 * linha e, se não é o último irmão, o tronco que SEGUE para os de baixo (aceso enquanto houver energia — `energiaSegue`).
 * Vive dentro do `li` (relative) de um `.z-fios`; as medidas vêm das variáveis --z-meio e --z-trilho (estilo.ts).
 */
export function FioCircuito({ estado, segue }: { estado: EstadoLicao; segue: EstadoLicao | null }) {
  const cor = COR_FIO[estado], pontilhado = estado === "depois";
  const borda = (e: EstadoLicao) => `1.4px ${e === "depois" ? "dotted" : "solid"} ${COR_FIO[e]}`;
  return (
    <span aria-hidden data-fio={estado} className="z-fio">
      <span className="z-tronco" style={{ borderLeft: borda(estado) }} />
      <svg className="z-cotovelo" width="12" height="7" viewBox="0 0 12 7">
        <path d="M0.7 0 L5.7 5.6 L12 5.6" fill="none" stroke={cor} strokeWidth="1.4" strokeDasharray={pontilhado ? "1.4 2.6" : undefined} />
      </svg>
      {segue && <span className="z-segue" style={{ borderLeft: borda(segue) }} />}
      {estado === "agora" && (
        <span className="z-faiscas" style={{ color: COR_ESTADO.agora, ["--z-dur" as string]: "1.5s" }}>
          <span className="z-faisca" />
          <span className="z-faisca" style={{ animationDelay: "-.5s" }} />
          <span className="z-faisca" style={{ animationDelay: "-1s" }} />
        </span>
      )}
    </span>
  );
}
