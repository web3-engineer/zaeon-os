/**
 * lib/coletivo/baloes.ts — a lógica (pura) dos BALÕES DE FALA e de quem está no ÁUDIO na roda da turma.
 *   Balão: a última mensagem de cada um na conversa da turma, em cima do rosto, por ~8 s.
 *   Áudio: quem entrou (🎧) e quem está com o microfone aberto; quem já estava responde uma vez a quem chega.
 */
export const DURACAO_BALAO_MS = 8_000;
const MAX_BALAO = 160;

export type Balao = { texto: string; ate: number; nome: string };
/** a chave do balão: o userId de uma pessoa, ou "agente:<key>" */
export type Baloes = Record<string, Balao>;
export type MsgTurma = { autorTipo: string; autorId: string; autorNome?: string; texto: string };

export const chaveDoBalao = (m: Pick<MsgTurma, "autorTipo" | "autorId">): string | null =>
  m.autorTipo === "humano" ? m.autorId : m.autorTipo === "agente" ? `agente:${m.autorId}` : null;

/** texto do balão: uma linha, sem markdown pesado, cortado com reticências */
export function textoDoBalao(t: string): string {
  const limpo = String(t ?? "").replace(/```[\s\S]*?```/g, "[código]").replace(/[*_`#>]/g, "").replace(/\s+/g, " ").trim();
  return limpo.length > MAX_BALAO ? `${limpo.slice(0, MAX_BALAO - 1)}…` : limpo;
}

export function comMensagem(b: Baloes, m: MsgTurma, agora: number): Baloes {
  const k = chaveDoBalao(m);
  const texto = textoDoBalao(m.texto);
  if (!k || !texto) return b;
  return { ...b, [k]: { texto, ate: agora + DURACAO_BALAO_MS, nome: m.autorNome || "Alguém" } };
}

export function vivos(b: Baloes, agora: number): Baloes {
  return Object.fromEntries(Object.entries(b).filter(([, v]) => v.ate > agora));
}

export type EventoVoz = { userId: string; on: boolean; mic: boolean; eco?: boolean };
export type EstadoVoz = { naVoz: string[]; mic: string[] };

/** aplica um aviso "voz" da sala; `responder` = eu estou no áudio e alguém acabou de entrar (não é eco) */
export function comEventoVoz(s: EstadoVoz, ev: EventoVoz, euId: string, euNaVoz: boolean): { estado: EstadoVoz; responder: boolean } {
  if (!ev?.userId || ev.userId === euId) return { estado: s, responder: false };
  const naVoz = new Set(s.naVoz), mic = new Set(s.mic);
  const chegou = ev.on && !naVoz.has(ev.userId);
  if (ev.on) naVoz.add(ev.userId); else naVoz.delete(ev.userId);
  if (ev.on && ev.mic) mic.add(ev.userId); else mic.delete(ev.userId);
  return { estado: { naVoz: [...naVoz], mic: [...mic] }, responder: euNaVoz && ev.on && !ev.eco && chegou };
}

/** saiu da sala (presença): sai do áudio também */
export const semPessoa = (s: EstadoVoz, userId: string): EstadoVoz => ({ naVoz: s.naVoz.filter((u) => u !== userId), mic: s.mic.filter((u) => u !== userId) });

/**
 * Junta os pedaços da negociação por destinatário e manda em LOTE (os candidatos ICE chegam aos montes): menos
 * pedidos ao servidor. `enviar` recebe (to, itens).
 */
export function criarLote(enviar: (to: string, itens: unknown[]) => void, ms = 120) {
  const fila = new Map<string, unknown[]>();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const soltar = (to: string) => {
    timers.delete(to);
    const itens = fila.get(to); fila.delete(to);
    if (itens?.length) enviar(to, itens);
  };
  return {
    por(to: string, item: unknown) {
      const l = fila.get(to) ?? []; l.push(item); fila.set(to, l);
      if (l.length >= 30) { clearTimeout(timers.get(to)); soltar(to); return; }
      if (!timers.has(to)) timers.set(to, setTimeout(() => soltar(to), ms));
    },
    parar() { for (const t of timers.values()) clearTimeout(t); timers.clear(); fila.clear(); },
  };
}
