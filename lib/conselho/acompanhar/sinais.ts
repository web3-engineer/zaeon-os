/**
 * lib/conselho/acompanhar/sinais.ts — os sinais de vida de uma pessoa num estudo (K7). PURO.
 * Nada de tabela de eventos: os sinais são LIDOS das fontes que já existem e normalizados aqui.
 */
import type { Degrau, EstadoPessoa } from "./ritmo";

export type FonteSinal = "abriu_sala" | "licao_feita" | "arquivo" | "tarefa" | "chat_licao" | "respondeu_contato" | "mensagem_grupo";
export type Sinal = { userId: string; estudoId: string; fonte: FonteSinal; em: number };

type Quando = Date | number | string | null | undefined;
const ms = (q: Quando): number | null => {
  if (q == null) return null;
  const n = q instanceof Date ? q.getTime() : typeof q === "number" ? q : Date.parse(q);
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** O que as fontes existentes dizem sobre UMA pessoa em UM estudo. Tudo opcional; data torta é ignorada. */
export type FontesDaPessoa = {
  vistoEm?: Quando;                 // ConselhoPadrinho.vistoEm (entrou no canal de presença)
  progressoEm?: Quando;             // progressoEstudos[estudoId].em
  arquivos?: Quando[];              // EstudoArquivo do autor (updatedAt)
  tarefas?: { ultimaAtividadeEm?: Quando; pegaEm?: Quando }[]; // EstudoTarefa do dono da tarefa
  conversas?: Quando[];             // Conversation com estudoId (updatedAt)
  respondidos?: Quando[];           // ConselhoContato.respondidoEm
  mensagensGrupo?: Quando[];        // mensagens no canal do estudo
};

export function sinaisDasFontes(userId: string, estudoId: string, f: FontesDaPessoa, agora: number): Sinal[] {
  const out: Sinal[] = [];
  const add = (fonte: FonteSinal, q: Quando) => { const em = ms(q); if (em != null && em <= agora) out.push({ userId, estudoId, fonte, em }); };
  add("abriu_sala", f.vistoEm);
  add("licao_feita", f.progressoEm);
  for (const q of f.arquivos ?? []) add("arquivo", q);
  for (const t of f.tarefas ?? []) { add("tarefa", t.ultimaAtividadeEm); add("tarefa", t.pegaEm); }
  for (const q of f.conversas ?? []) add("chat_licao", q);
  for (const q of f.respondidos ?? []) add("respondeu_contato", q);
  for (const q of f.mensagensGrupo ?? []) add("mensagem_grupo", q);
  return out.sort((a, b) => a.em - b.em);
}

export function ultimoSinal(sinais: Sinal[], userId: string, estudoId: string): number | null {
  let m: number | null = null;
  for (const s of sinais) if (s.userId === userId && s.estudoId === estudoId && (m == null || s.em > m)) m = s.em;
  return m;
}

/** Monta o `EstadoPessoa` que o ritmo e a escada consomem. `desde` = quando a pessoa entrou (o piso da ausência). */
export function estadoDaPessoa(a: {
  userId: string; estudoId: string; sinais: Sinal[]; desde?: Quando;
  ultimoContato?: { em: Quando; degrau: number; respondidoEm?: Quando } | null;
  online?: boolean; silenciado?: boolean; temWhatsApp?: boolean; ehDonoDoEstudo?: boolean; estudoConcluido?: boolean; quietAgora?: boolean;
}): EstadoPessoa {
  const sinal = ultimoSinal(a.sinais, a.userId, a.estudoId);
  const desde = ms(a.desde);
  const em = ms(a.ultimoContato?.em);
  const degrau = Math.min(4, Math.max(0, Math.trunc(Number(a.ultimoContato?.degrau ?? 0)))) as Degrau;
  return {
    ultimoSinal: sinal == null ? desde : desde == null ? sinal : Math.max(sinal, desde),
    ultimoContato: em != null && degrau > 0 ? { em, degrau, respondido: ms(a.ultimoContato?.respondidoEm) != null } : null,
    online: !!a.online, silenciado: !!a.silenciado, temWhatsApp: !!a.temWhatsApp,
    ehDonoDoEstudo: !!a.ehDonoDoEstudo, estudoConcluido: !!a.estudoConcluido, quietAgora: !!a.quietAgora,
  };
}
