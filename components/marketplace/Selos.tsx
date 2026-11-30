/**
 * Selos — os ícones dos cards do marketplace, ORIGINAIS no estilo dos marcadores de mapa de jogo de mundo aberto (pedido
 * do dono: "inspirados em GTA"): disco de cor chapada, contorno preto grosso, sombra dura deslocada, símbolo branco com
 * contorno preto. Nenhum desenho é copiado de jogo nenhum — só a linguagem (radar, HUD, estrelas de nível).
 *
 *   <Selo tipo="professor" />          um marcador redondo, com o nome no title/aria-label
 *   <Nivel n={3} />                     a fileira de estrelas (raridade/dificuldade), estilo HUD
 */
import type { ReactNode } from "react";

export type TipoSelo =
  | "agentes" | "professor" | "onchain" | "gratis" | "pago" | "comprado" | "novo" | "em_revisao" | "prova" | "em_alta";

type Def = { nome: string; explica: string; cor: string; simbolo: ReactNode };

/** o traço do símbolo: branco com contorno preto por baixo (paint-order) — o "adesivo" do HUD */
const S = { fill: "#fff", stroke: "#0b0b0f", strokeWidth: 3.2, strokeLinejoin: "round" as const, strokeLinecap: "round" as const, paintOrder: "stroke" as const };
const L = { fill: "none", stroke: "#fff", strokeWidth: 3.4, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
/** a linha branca com borda preta: desenha a preta mais grossa embaixo */
function Linha({ d }: { d: string }) {
  return <g><path d={d} {...L} stroke="#0b0b0f" strokeWidth={7.4} /><path d={d} {...L} /></g>;
}

export const SELOS: Record<TipoSelo, Def> = {
  agentes: {
    nome: "Revisado pelos agentes", explica: "Os agentes da Zaeon conferiram o conteúdo.", cor: "#2fb35a",
    simbolo: <g>
      <Linha d="M32 13v5" /><circle cx="32" cy="12" r="2.6" {...S} strokeWidth={2.4} />
      <rect x="18" y="19" width="28" height="22" rx="7" {...S} />
      <circle cx="26" cy="30" r="3.2" fill="#2fb35a" stroke="#0b0b0f" strokeWidth={1.6} />
      <circle cx="38" cy="30" r="3.2" fill="#2fb35a" stroke="#0b0b0f" strokeWidth={1.6} />
      <Linha d="M23 49l6 5 12-11" />
    </g>,
  },
  professor: {
    nome: "Revisado por professor", explica: "Um professor formado na área revisou e aprovou.", cor: "#2f7bff",
    simbolo: <g>
      <path d="M32 14 54 24 32 34 10 24z" {...S} />
      <path d="M20 29v9c0 4 6 7 12 7s12-3 12-7v-9l-12 5z" {...S} />
      <Linha d="M50 26v12" /><circle cx="50" cy="41" r="2.6" {...S} strokeWidth={2.2} />
    </g>,
  },
  onchain: {
    nome: "Selo na blockchain", explica: "A credencial deste estudo está registrada on-chain.", cor: "#8b4dff",
    simbolo: <g>
      <rect x="11" y="22" width="24" height="14" rx="7" transform="rotate(-35 23 29)" fill="none" stroke="#0b0b0f" strokeWidth={9} />
      <rect x="29" y="28" width="24" height="14" rx="7" transform="rotate(-35 41 35)" fill="none" stroke="#0b0b0f" strokeWidth={9} />
      <rect x="11" y="22" width="24" height="14" rx="7" transform="rotate(-35 23 29)" fill="none" stroke="#fff" strokeWidth={4.4} />
      <rect x="29" y="28" width="24" height="14" rx="7" transform="rotate(-35 41 35)" fill="none" stroke="#fff" strokeWidth={4.4} />
    </g>,
  },
  gratis: {
    nome: "Grátis", explica: "Liberado pra todo mundo, sem pagar.", cor: "#12b8c9",
    simbolo: <g>
      <path d="M22 30v-6a10 10 0 0 1 19-4" fill="none" stroke="#0b0b0f" strokeWidth={9} strokeLinecap="round" />
      <path d="M22 30v-6a10 10 0 0 1 19-4" fill="none" stroke="#fff" strokeWidth={4.4} strokeLinecap="round" />
      <rect x="16" y="29" width="32" height="22" rx="5" {...S} />
      <circle cx="32" cy="38.5" r="3" fill="#12b8c9" stroke="#0b0b0f" strokeWidth={1.6} /><path d="M32 41v5" stroke="#0b0b0f" strokeWidth={2.6} strokeLinecap="round" />
    </g>,
  },
  pago: {
    nome: "Pago em SOL", explica: "Compra em SOL na devnet; 90% vai pro autor.", cor: "#0f9f87",
    simbolo: <g>
      <ellipse cx="32" cy="40" rx="16" ry="6" {...S} />
      <path d="M16 33v7c0 3.3 7.2 6 16 6s16-2.7 16-6v-7" {...S} />
      <ellipse cx="32" cy="33" rx="16" ry="6" {...S} />
      <path d="M16 24v9c0 3.3 7.2 6 16 6s16-2.7 16-6v-9" {...S} />
      <ellipse cx="32" cy="24" rx="16" ry="6" {...S} />
      <path d="M26 24h12" stroke="#0f9f87" strokeWidth={2.6} strokeLinecap="round" />
    </g>,
  },
  comprado: {
    nome: "Você já tem", explica: "Este item está na sua conta.", cor: "#e0a516",
    simbolo: <g>
      <circle cx="22" cy="30" r="9" {...S} /><circle cx="22" cy="30" r="3.2" fill="#e0a516" stroke="#0b0b0f" strokeWidth={1.6} />
      <Linha d="M31 30h20M44 30v7M50 30v5" />
    </g>,
  },
  novo: {
    nome: "Novo", explica: "Chegou nos últimos 7 dias.", cor: "#ffbf1f",
    simbolo: <g>
      <path d="M32 10 37 25 53 25 40 34 45 50 32 40 19 50 24 34 11 25 27 25z" {...S} />
    </g>,
  },
  em_revisao: {
    nome: "Em revisão", explica: "Esperando a revisão dos agentes ou de um professor.", cor: "#5f6f88",
    simbolo: <g>
      <path d="M20 13h24M20 51h24" {...L} stroke="#0b0b0f" strokeWidth={7.4} /><path d="M20 13h24M20 51h24" {...L} />
      <path d="M22 14c0 10 10 12 10 18s-10 8-10 18h20c0-10-10-12-10-18s10-8 10-18z" {...S} />
      <path d="M27 46c1-4 5-6 5-6s4 2 5 6z" fill="#5f6f88" />
    </g>,
  },
  prova: {
    nome: "Trilha com prova", explica: "Cada módulo termina numa prova corrigida no servidor.", cor: "#e23b4a",
    simbolo: <g>
      <circle cx="32" cy="32" r="15" fill="none" stroke="#0b0b0f" strokeWidth={8.4} />
      <circle cx="32" cy="32" r="15" fill="none" stroke="#fff" strokeWidth={4} />
      <circle cx="32" cy="32" r="4.5" {...S} strokeWidth={2.4} />
      <Linha d="M32 9v8M32 47v8M9 32h8M47 32h8" />
    </g>,
  },
  em_alta: {
    nome: "Em alta", explica: "Muita gente comprando ou estudando agora.", cor: "#ff6a1a",
    simbolo: <g>
      <path d="M33 10c2 9 14 14 14 27a15 15 0 0 1-30 0c0-6 3-10 6-13 0 5 2 8 5 9-2-9 2-17 5-23z" {...S} />
      <path d="M32 52a7 7 0 0 1-7-7c0-4 3-6 5-9 1 3 3 4 4 4 1-2 1-4 0-6 3 2 5 6 5 11a7 7 0 0 1-7 7z" fill="#ff6a1a" stroke="#0b0b0f" strokeWidth={1.6} />
    </g>,
  },
};

export const ORDEM_SELOS: TipoSelo[] = ["professor", "agentes", "onchain", "prova", "em_revisao", "pago", "gratis", "comprado", "novo", "em_alta"];

/** um marcador: o disco de cor com contorno preto e sombra dura, o símbolo por cima */
export function Selo({ tipo, tamanho = 32, className }: { tipo: TipoSelo; tamanho?: number; className?: string }) {
  const d = SELOS[tipo];
  return (
    <svg viewBox="0 0 68 68" width={tamanho} height={tamanho} role="img" aria-label={d.nome} className={className}>
      <title>{`${d.nome}: ${d.explica}`}</title>
      <circle cx="36" cy="36" r="29" fill="#0b0b0f" />
      <circle cx="32" cy="32" r="29" fill={d.cor} stroke="#0b0b0f" strokeWidth={4} />
      <path d="M12 26a22 22 0 0 1 30-16" fill="none" stroke="#fff" strokeOpacity={0.32} strokeWidth={3} strokeLinecap="round" />
      {d.simbolo}
    </svg>
  );
}

/** as estrelas de nível (raridade/dificuldade), fileira de HUD: cheias brancas com contorno, vazias apagadas */
export function Nivel({ n, de = 5, tamanho = 16, nome = "Nível" }: { n: number; de?: number; tamanho?: number; nome?: string }) {
  const estrela = "M12 2.5 14.8 8.9 21.7 9.5 16.5 14.1 18 21 12 17.4 6 21 7.5 14.1 2.3 9.5 9.2 8.9z";
  return (
    <span role="img" aria-label={`${nome} ${n} de ${de}`} className="inline-flex gap-[2px]">
      {Array.from({ length: de }, (_, i) => (
        <svg key={i} viewBox="0 0 24 24" width={tamanho} height={tamanho} aria-hidden>
          <path d={estrela} transform="translate(1.2 1.2)" fill="#0b0b0f" />
          <path d={estrela} fill={i < n ? "#fff" : "rgba(255,255,255,.14)"} stroke="#0b0b0f" strokeWidth={2} strokeLinejoin="round" />
        </svg>
      ))}
    </span>
  );
}
