/**
 * lib/conselho/acompanhar/simulador.ts — 30 dias de acompanhamento em laço PURO (§8.3): a prova de A1–A6.
 * Avança o relógio de 15 em 15 min, chama ritmoDe / proximoDegrau / cabeNoOrcamento e aplica o comportamento
 * de uma persona sintética. Não toca em banco, rede nem modelo.
 */
import { inQuietHours } from "@/lib/whatsapp/policy";
import { canalDoDegrau, proximoDegrau, ritmoDe, LIMIARES, type Canal, type Degrau, type EstadoPessoa, type Limiares, type Ritmo } from "./ritmo";
import { cabeNoOrcamento, orcamentoDe, type ContatoFeito } from "./orcamento";

const MIN = 60_000, HORA = 3600_000, DIA = 24 * HORA;

export type Persona = {
  nome: string;
  estudos: string[];
  /** a pessoa deu sinal de vida neste instante? (t = ms desde o início da simulação) */
  sinal(t: number, estudoId: string): boolean;
  /** está na sala agora (presença)? */
  online?(t: number, horaLocal: number): boolean;
  /** responde a todo contato depois de N horas (sem fazer nada de novo) */
  respondeEmHoras?: number;
  temWhatsApp?: boolean;
  ehDonoDoEstudo?: boolean;
  /** horário de silêncio do WhatsApp dela, no formato do WhatsAppLink.quietHours */
  quiet?: { start: number; end: number; tz?: string };
};
export type ContatoSimulado = { em: number; dia: number; estudoId: string; degrau: Degrau; canal: Canal; ritmo: Ritmo; quiet: boolean; online: boolean };
export type Simulacao = { contatos: ContatoSimulado[]; pulados: { orcamento: number; quiet: number }; passos: number };

export function simular(p: Persona, o: { dias?: number; passoMin?: number; inicio?: number; limiares?: Limiares; tz?: string } = {}): Simulacao {
  const dias = o.dias ?? 30, passo = (o.passoMin ?? 15) * MIN, l = o.limiares ?? LIMIARES;
  const inicio = o.inicio ?? Date.UTC(2026, 0, 5, 3, 0, 0); // 00:00 em America/Sao_Paulo
  const tz = o.tz ?? p.quiet?.tz ?? "America/Sao_Paulo";
  const quiet = { start: p.quiet?.start ?? 22, end: p.quiet?.end ?? 7, tz }; // o padrão da casa: 22h–7h
  const est = new Map(p.estudos.map((e) => [e, { ultimoSinal: inicio as number | null, ultimoContato: null as EstadoPessoa["ultimoContato"] }]));
  const feitos: ContatoFeito[] = [];
  const respostas: { em: number; estudoId: string }[] = [];
  const out: Simulacao = { contatos: [], pulados: { orcamento: 0, quiet: 0 }, passos: 0 };

  for (let agora = inicio; agora < inicio + dias * DIA; agora += passo) {
    out.passos++;
    const t = agora - inicio;
    const horaLocal = new Date(agora - 3 * HORA).getUTCHours() + new Date(agora).getUTCMinutes() / 60;
    const online = !!p.online?.(t, horaLocal);
    const quietAgora = inQuietHours(quiet, new Date(agora));
    for (const estudoId of p.estudos) {
      const e = est.get(estudoId)!;
      if (p.sinal(t, estudoId)) e.ultimoSinal = agora;
      // a resposta combinada chega: marca o contato como respondido e conta como sinal (respondeu_contato)
      const i = respostas.findIndex((r) => r.estudoId === estudoId && r.em <= agora);
      if (i >= 0) { respostas.splice(i, 1); if (e.ultimoContato) e.ultimoContato = { ...e.ultimoContato, respondido: true }; e.ultimoSinal = agora; }

      const s: EstadoPessoa = {
        ultimoSinal: e.ultimoSinal, ultimoContato: e.ultimoContato, online, silenciado: false,
        temWhatsApp: !!p.temWhatsApp, ehDonoDoEstudo: !!p.ehDonoDoEstudo, estudoConcluido: false, quietAgora,
      };
      const ritmo = ritmoDe(s, agora, l);
      const { degrau, motivo } = proximoDegrau(s, ritmo, agora, l);
      if (degrau === 0) { if (motivo === "quiet") out.pulados.quiet++; continue; }
      if (!cabeNoOrcamento(orcamentoDe(feitos, { userId: p.nome, estudoId, agora, tz }))) { out.pulados.orcamento++; continue; }
      const canal = canalDoDegrau(degrau, s)!;
      feitos.push({ userId: p.nome, estudoId, em: agora, kind: `conselho:${degrau}` });
      e.ultimoContato = { em: agora, degrau, respondido: false };
      out.contatos.push({ em: agora, dia: Math.floor(t / DIA), estudoId, degrau, canal, ritmo, quiet: quietAgora, online });
      if (p.respondeEmHoras != null) respostas.push({ em: agora + p.respondeEmHoras * HORA, estudoId });
    }
  }
  return out;
}

const todoDia = (hora: number) => (t: number) => Math.floor((t % DIA) / (15 * MIN)) === hora * 4;
const nunca = () => false;

/** As 8 personas sintéticas do plano (§8.3). */
export const PERSONAS_SINTETICAS: Record<string, Persona> = {
  assidua: { nome: "assidua", estudos: ["e1"], sinal: todoDia(19), temWhatsApp: true },
  some_e_volta: { nome: "some_e_volta", estudos: ["e1"], sinal: (t) => (t < 1 * DIA || t >= 6 * DIA) && todoDia(19)(t), temWhatsApp: true },
  fantasma: { nome: "fantasma", estudos: ["e1"], sinal: nunca, temWhatsApp: true },
  responde_e_nao_faz: { nome: "responde_e_nao_faz", estudos: ["e1"], sinal: nunca, respondeEmHoras: 3, temWhatsApp: true },
  sem_whatsapp: { nome: "sem_whatsapp", estudos: ["e1"], sinal: nunca, temWhatsApp: false },
  // faz lição à noite nos 8 primeiros dias; depois só deixa a sala aberta das 23h às 2h, sem fazer nada
  coruja: { nome: "coruja", estudos: ["e1"], sinal: (t) => t < 8 * DIA && todoDia(23.5)(t), online: (_t, h) => h >= 23 || h < 2, temWhatsApp: true, quiet: { start: 22, end: 7 } },
  multiestudo: { nome: "multiestudo", estudos: ["e1", "e2", "e3"], sinal: nunca, temWhatsApp: true },
  dona_sumida: { nome: "dona_sumida", estudos: ["e1"], sinal: nunca, temWhatsApp: true, ehDonoDoEstudo: true },
};
