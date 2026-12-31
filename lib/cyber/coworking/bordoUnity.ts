/**
 * Cyberespaço — a VIDA A BORDO da nave em Unity (PURO; fatia "bordo"): a tradução entre a sala do site e o jogo.
 *
 * O jogo conta onde a pessoa está (`pose`, em metros na planta dele) e pede o que é do site (`abrir`); a página manda de
 * volta quem está a bordo, as falas, os estudos e o humor da Zaeon, como texto JSON (o jogo lê o que começa com "{").
 * Na rede vai a mesma pose de sempre com o campo `bordo` (posição local + nível): nenhuma mudança no servidor. Quem está
 * na nave em three.js não manda `bordo`, então as duas naves nunca misturam posições.
 */
import type { Pose } from "@/lib/lounge3d/pose";
import type { Presenca } from "@/lib/lounge3d/tipos";
import { corDaArmadura } from "@/lib/cyber/cores";
import { TIPO_NAVE } from "@/lib/cyber/naveUnity";
import type { P3 } from "./vozProximidade";

type Andar = 0 | 1 | 2 | 3 | 4;
/** o que o jogo pede pra abrir: a conversa com a Zaeon, o quadro "A bordo" ou o bate-papo */
export type PedidoNave = "zaeon" | "copa" | "conversa";
export type PoseNave = { evento: "pose"; x: number; z: number; /** graus */ r: number; /** nave do mar: 0 salão, 1 domo, 2 na escada; nave cósmica: 0, 1 e 3 os pavimentos, 2 e 4 as escadas; santuário: 0 */ andar: Andar; sentado: boolean; anda: boolean };
/** os lugares da campanha em que há crew por perto (os outros são viagens: lá ninguém aparece) */
export type LugarNave = "nave" | "cosmica" | "santuario";
export type RecadoDaNave = PoseNave | { evento: "lugar"; /** null = numa viagem */ lugar: LugarNave | null } | { evento: "abrir"; o: PedidoNave };
const PEDIDOS: readonly string[] = ["zaeon", "copa", "conversa"];
const ANDARES: readonly Andar[] = [0, 1, 2, 3, 4];
/** o lugar e o andar cabem no campo `esc` (0 a 50) que a sala já aceita: nave do mar vazio ou 1, nave cósmica 10 a 14, santuário 20 */
const BASE = { cosmica: 10, santuario: 20 } as const;
const num = (v: unknown, max: number): number | null => (typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= max ? v : null);

/** lê os recados novos do jogo; `null` = não é um deles (os antigos são de lib/cyber/naveUnity `lerEventoNave`) */
export function lerRecadoDaNave(data: unknown): RecadoDaNave | null {
  if (typeof data !== "object" || data === null || (data as { type?: unknown }).type !== TIPO_NAVE) return null;
  const d = (data as { dados?: unknown }).dados; if (typeof d !== "object" || d === null) return null;
  const r = d as Record<string, unknown>;
  if (r.evento === "abrir") return typeof r.o === "string" && PEDIDOS.includes(r.o) ? { evento: "abrir", o: r.o as PedidoNave } : null;
  if (r.evento === "lugar") return { evento: "lugar", lugar: r.id === "nave" || r.id === "cosmica" || r.id === "santuario" ? r.id : null };
  if (r.evento !== "pose") return null;
  const x = num(r.x, 80), z = num(r.z, 80), giro = num(r.r, 720);
  if (x === null || z === null || giro === null || !ANDARES.includes(r.andar as Andar)) return null;
  return { evento: "pose", x, z, r: giro, andar: r.andar as Andar, sentado: r.sentado === true, anda: r.anda === true };
}

/** a pose do jogo → a pose da sala */
export function poseDaNave(p: PoseNave, lugar: LugarNave = "nave"): Pose {
  if (lugar !== "nave") return { x: p.x, z: p.z, facing: (p.r * Math.PI) / 180, moving: p.anda, sit: p.sentado, bordo: { x: p.x, z: p.z, nivel: 0, esc: BASE[lugar] + p.andar } };
  return { x: p.x, z: p.z, facing: (p.r * Math.PI) / 180, moving: p.anda, sit: p.sentado, bordo: { x: p.x, z: p.z, nivel: p.andar === 1 ? 1 : 0, ...(p.andar === 2 ? { esc: 1 } : {}) } };
}

/** alguém a bordo, como o jogo espera (Assets/Scripts/Nave/Sala.cs `Colega`) */
export type Colega = { id: string; nome: string; cor: string; ela: boolean; x: number; z: number; r: number; andar: Andar; sentado: boolean; fala: boolean };
export type QuemE = { id: string; name: string; fundador?: boolean; corpo?: string; personagem?: { genero: "f" | "m" } | null };
/** o traje do fundador (o preto): o jogo escurece as placas a partir desta cor */
export const TRAJE_FUNDADOR = "#16181f";
export const trajeDe = (m: Pick<QuemE, "id" | "fundador">): string => (m.fundador ? TRAJE_FUNDADOR : corDaArmadura(m.id));
export const corpoFeminino = (m: Pick<QuemE, "corpo" | "personagem"> | undefined): boolean => m?.personagem?.genero === "f" || m?.corpo === "giulia";
const casas = (v: number, n: number) => Number(v.toFixed(n));
const ondeEsta = (b: NonNullable<Presenca["bordo"]>): { lugar: LugarNave; andar: Andar } => {
  const e = Math.round(b.esc ?? -1), lugar: LugarNave = e >= BASE.santuario ? "santuario" : e >= BASE.cosmica ? "cosmica" : "nave";
  return { lugar, andar: lugar === "nave" ? (b.esc !== undefined ? 2 : b.nivel) : lugar === "cosmica" ? (Math.min(4, e - BASE.cosmica) as Andar) : 0 };
};

/** quem o jogo desenha: os outros que estão no MESMO lugar (mandam `bordo`). x/z vêm da posição já interpolada */
export function genteABordo(remotos: Iterable<Presenca>, membros: ReadonlyMap<string, QuemE>, euId: string, lugar: LugarNave | null = "nave"): Colega[] {
  const lista: Colega[] = []; if (!lugar) return lista;
  for (const p of remotos) {
    if (p.userId === euId || !p.bordo) continue;
    const o = ondeEsta(p.bordo); if (o.lugar !== lugar) continue;
    const m = membros.get(p.userId);
    lista.push({ id: p.userId, nome: (m?.name || p.name || "Alguém").slice(0, 24), cor: trajeDe({ id: p.userId, fundador: m?.fundador }), ela: corpoFeminino(m), x: casas(p.x, 3), z: casas(p.z, 3), r: casas((p.facing * 180) / Math.PI, 1), andar: o.andar, sentado: p.sit === true, fala: p.falando === true });
  }
  return lista.sort((a, b) => (a.id < b.id ? -1 : 1));
}

/** a altura do domo e o trecho da escada, em metros (Assets/Scripts/Nave/Planta.cs) */
const PISO_ALTO = 5.3, ESC = { z0: -5.4, z1: 1.6 };
/** nave cósmica: os três pavimentos; na escada, o meio dela basta para o ouvido */
const ALTO = [0, 6.2, 3.1, 11.2, 8.7];
export const alturaNaNave = (andar: number, z: number, lugar: LugarNave = "nave"): number => (lugar === "cosmica" ? ALTO[andar] ?? 0 : lugar === "santuario" ? 0 : andar === 1 ? PISO_ALTO : andar === 2 ? PISO_ALTO * Math.min(1, Math.max(0, (z - ESC.z0) / (ESC.z1 - ESC.z0))) : 0);
/** eu e os outros no espaço da voz por proximidade */
export function vizinhosNaNave(eu: PoseNave | null, gente: readonly Colega[], lugar: LugarNave = "nave"): { eu: P3; outros: (P3 & { id: string; nome: string; d: number; falando: boolean })[] } {
  const a = { x: eu?.x ?? 0, y: alturaNaNave(eu?.andar ?? 0, eu?.z ?? 0, lugar), z: eu?.z ?? 0 };
  return { eu: a, outros: gente.map((g) => { const y = alturaNaNave(g.andar, g.z, lugar); return { id: g.id, nome: g.nome, x: g.x, y, z: g.z, d: Math.hypot(g.x - a.x, y - a.y, g.z - a.z), falando: g.fala }; }) };
}
/** o volume da voz de alguém a `d` metros: cheio até 3 m, mudo a 28 m (o mesmo de lib/cyber/audio DISTANCIA.voz) */
export const volumeDaVoz = (d: number): number => Math.min(1, Math.max(0, 1 - (d - 3) / 25));

/** o que a página manda pro jogo */
export type RecadoPraNave =
  | { tipo: "eu"; id: string; nome: string; cor: string; ela: boolean }
  | { tipo: "gente"; gente: Colega[] }
  | { tipo: "fala"; id: string; texto: string }
  | { tipo: "humor"; texto: "parada" | "pensando" | "falando" }
  | { tipo: "estudos"; estudos: { titulo: string; pct: number }[] }
  | { tipo: "presa"; sim: boolean }
  | { tipo: "aviso"; texto: string };
