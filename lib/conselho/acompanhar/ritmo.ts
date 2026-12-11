/**
 * lib/conselho/acompanhar/ritmo.ts — o ritmo de uma pessoa num estudo e o degrau da escada (K7). PURO, relógio injetado.
 *
 * A escada (A5: escada, não martelo): 0 nada · 1 recado in-app · 2 WhatsApp · 3 avisa o dono (privado) · 4 pausa.
 * O degrau só sobe se o anterior não teve resposta E o sinal não voltou. Depois do 4 o padrinho se cala.
 */
export type Ritmo = "ativo" | "devagar" | "parado" | "sumido" | "pausa";
export type Degrau = 0 | 1 | 2 | 3 | 4;
export type EstadoPessoa = {
  ultimoSinal: number | null;
  ultimoContato: { em: number; degrau: Degrau; respondido: boolean } | null;
  online: boolean; silenciado: boolean; temWhatsApp: boolean; ehDonoDoEstudo: boolean; estudoConcluido: boolean; quietAgora: boolean;
};
export const LIMIARES = { devagarDias: 2, paradoDias: 4, sumidoDias: 7, pausaDias: 14, esperaRespostaHoras: 36 } as const;
export type Limiares = { -readonly [K in keyof typeof LIMIARES]: number };

const DIA = 24 * 3600_000, HORA = 3600_000;
/** "Sem contato nos últimos 2 dias" (K7): o espaçamento mínimo entre dois recados leves. */
export const FOLGA_ENTRE_RECADOS_MS = 2 * DIA;

/** env `CONSELHO_LIMIARES` (JSON) sobrescreve chave a chave; valor torto ou fora de ordem é ignorado. */
export function limiaresDe(env: Record<string, string | undefined> = process.env): Limiares {
  let raw: unknown = null;
  try { raw = env.CONSELHO_LIMIARES ? JSON.parse(env.CONSELHO_LIMIARES) : null; } catch { raw = null; }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ...LIMIARES };
  const l: Limiares = { ...LIMIARES };
  for (const k of Object.keys(LIMIARES) as (keyof Limiares)[]) {
    const v = (raw as Record<string, unknown>)[k];
    if (typeof v === "number" && Number.isFinite(v) && v > 0 && v <= 365) l[k] = v;
  }
  return l.devagarDias < l.paradoDias && l.paradoDias < l.sumidoDias && l.sumidoDias < l.pausaDias ? l : { ...LIMIARES };
}

/** De quando contamos a ausência: o último sinal — ou o último contato, se a pessoa respondeu a ele. */
export function baseDoRitmo(s: Pick<EstadoPessoa, "ultimoSinal" | "ultimoContato">): number | null {
  const resposta = s.ultimoContato?.respondido ? s.ultimoContato.em : null;
  if (s.ultimoSinal == null) return resposta;
  return resposta == null ? s.ultimoSinal : Math.max(s.ultimoSinal, resposta);
}

/** Sem NENHUM sinal conhecido a pessoa é tratada como "devagar": o máximo que isso rende é um recado leve. */
export function ritmoDe(s: EstadoPessoa, agora: number, l: Limiares = LIMIARES): Ritmo {
  const base = baseDoRitmo(s);
  if (base == null) return "devagar";
  const dias = (agora - base) / DIA;
  if (dias >= l.pausaDias) return "pausa";
  if (dias >= l.sumidoDias) return "sumido";
  if (dias >= l.paradoDias) return "parado";
  if (dias >= l.devagarDias) return "devagar";
  return "ativo";
}

export function proximoDegrau(s: EstadoPessoa, ritmo: Ritmo, agora: number, l: Limiares = LIMIARES): { degrau: Degrau; motivo: string } {
  const nada = (motivo: string) => ({ degrau: 0 as Degrau, motivo });
  if (s.estudoConcluido) return nada("concluido");
  if (s.silenciado) return nada("silenciado");
  if (ritmo === "ativo") return nada("ativo");

  const c = s.ultimoContato;
  const base = baseDoRitmo(s);
  // o contato "desta ausência": feito DEPOIS do último sinal e sem resposta. Sinal voltou ou respondeu ⇒ a escada recomeça.
  const daAusencia = c && !c.respondido && (base == null || c.em > base) ? c : null;
  if (daAusencia?.degrau === 4) return nada("pausa");

  // A3: quem está na sala agora recebe recado no BOARD — nunca WhatsApp, e vale mesmo no horário de silêncio
  if (s.online) return c && agora - c.em < FOLGA_ENTRE_RECADOS_MS ? nada("recente") : { degrau: 1, motivo: "online" };
  if (s.quietAgora) return nada("quiet");
  if (daAusencia && agora - daAusencia.em < l.esperaRespostaHoras * HORA) return nada("esperando");

  if (ritmo === "pausa") return { degrau: 4, motivo: "pausa" };
  if (!daAusencia) return c && agora - c.em < FOLGA_ENTRE_RECADOS_MS ? nada("recente") : { degrau: 1, motivo: ritmo };
  if (ritmo === "devagar") return nada("ja_avisado");

  if (daAusencia.degrau <= 1) {
    if (s.temWhatsApp) return { degrau: 2, motivo: ritmo };
    // sem WhatsApp: repete o recado UMA vez — só se o primeiro saiu antes de a pessoa virar "parada"
    const primeiroFoiCedo = base != null && daAusencia.em < base + l.paradoDias * DIA;
    return primeiroFoiCedo ? { degrau: 1, motivo: "repete" } : nada("sem_whatsapp");
  }
  if (daAusencia.degrau === 2 && ritmo === "sumido") return s.ehDonoDoEstudo ? nada("e_o_dono") : { degrau: 3, motivo: "sumido" };
  return nada("aguardando");
}

export type Canal = "board" | "dm" | "whatsapp" | "dono";
/** Por onde sai cada degrau. O 4 (a última mensagem) é in-app: não acorda ninguém. */
export function canalDoDegrau(degrau: Degrau, s: Pick<EstadoPessoa, "online">): Canal | null {
  if (degrau === 1) return s.online ? "board" : "dm";
  if (degrau === 2) return "whatsapp";
  if (degrau === 3) return "dono";
  if (degrau === 4) return "dm";
  return null;
}
