/**
 * lib/chat/modelos.ts — os modelos que o aluno pode escolher no chat, e o nome de quem respondeu DE VERDADE.
 * PURO (cliente e servidor importam): o route só aceita ids daqui — nunca um nome de modelo solto do cliente.
 *
 * Dez/2026 (decisão do dono): o chat roda só no Claude (Anthropic), pelo gateway, com o HARNESS INTEIRO (plano →
 * raciocínio → resposta estruturada, ferramentas, anexos, artefatos). Os modelos do Google saíram do seletor.
 * Zaeon (local, CPU na Contabo): FORA do seletor desde 2026-10-22 — o dono testou no chat e achou lento demais
 * pra resposta; os locais ficam nas tarefas de fundo (lib/llm/papeis). O caminho enxuto (lib/agent/turnoLocal)
 * segue no runChatTurn: volta a valer se um modelo "zaeon" entrar aqui.
 */
import { GRUPO_CLAUDE, nomeClaude } from "@/lib/llm/modelos";

export type ProvedorModelo = "zaeon" | "anthropic";

export type ModeloChat = {
  id: string;
  nome: string;
  /** símbolo do provedor na pílula do composer */
  simbolo: string;
  provedor: ProvedorModelo;
  /** uma linha pro menu */
  descricao: string;
  /** O grupo do gateway (infra/litellm.config.yaml). */
  grupo: string;
};

export const MODELOS_CHAT: readonly ModeloChat[] = [
  { id: "claude-sonnet", nome: "Claude Sonnet", simbolo: "◆", provedor: "anthropic", descricao: "Padrão · forte e equilibrado", grupo: GRUPO_CLAUDE.padrao },
  { id: "claude-haiku", nome: "Claude Haiku", simbolo: "◆", provedor: "anthropic", descricao: "Mais rápido · respostas mais simples", grupo: GRUPO_CLAUDE.rapido },
  // Opus: só plano Max com o premium ligado (lib/chat/premiumChat) — sem direito, o turno responde com o Sonnet.
  { id: "claude-opus", nome: "Claude Opus", simbolo: "◆", provedor: "anthropic", descricao: "Raciocínio máximo · plano Max", grupo: GRUPO_CLAUDE.profundo },
];

/** Vai pelo caminho ENXUTO (lib/agent/turnoLocal, sem as tools do harness)? Só um modelo local — o Claude usa o harness. */
export const viaGateway = (m: ModeloChat | null | undefined): m is ModeloChat => m?.provedor === "zaeon";

export const MODELO_PADRAO = MODELOS_CHAT[0].id;

/** O id veio do cliente: só vale se estiver no catálogo. (Id antigo guardado no aparelho — "gemini-…" — vira o padrão.) */
export function modeloDoId(id: unknown): ModeloChat | null {
  return typeof id === "string" ? MODELOS_CHAT.find((m) => m.id === id) ?? null : null;
}

/**
 * Nome pra tela a partir do que o SERVIDOR usou (ledger: model + alvo) — inclusive quando a reserva serviu.
 *   "claude-sonnet-5-5"/anthropic → "Claude Sonnet" · "zaeon-local-lfm2"/contabo → "lfm2 · local"
 */
export function nomeDoModeloServido(model: string | null | undefined, alvo?: string | null): string {
  const m = String(model ?? "").trim();
  const doCatalogo = MODELOS_CHAT.find((x) => x.grupo === m);
  if (doCatalogo) return doCatalogo.provedor === "zaeon" ? `${doCatalogo.nome} · local` : doCatalogo.nome;
  const claude = nomeClaude(m);
  if (claude) return claude;
  if (alvo === "contabo" || m.startsWith("zaeon-local-")) return `${m.replace(/^zaeon-local-/, "") || "Zaeon"} · local`;
  if (alvo === "huggingface") return m.replace(/^.*\//, "") || "?";   // linhas antigas do ledger
  return m || "?";
}

/** Chave do localStorage da escolha (por aparelho). */
export const CHAVE_MODELO = "zaeon.chat.modelo.v1";
