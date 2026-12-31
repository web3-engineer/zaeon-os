/**
 * lib/orquestra/catalogo.ts — os AGENTES DA ORQUESTRA como o aluno os vê na Loja. PURO (cliente e servidor).
 *
 * Cada item é um motor de lib/orquestra/motores com cara de produto: quem fez, como trabalha, que plano
 * libera. O aluno PLUGA pela Loja (lib/plugins/chatPlugins, o mesmo trilho do Octa Code), o agente
 * aparece no seletor do chat, e o turno passa a PEDIR aquele motor à orquestra (lib/orquestra/roteador
 * `pedido`). A persona continua a da Aura — o motor muda o TRABALHO, não a voz; e conversa rápida
 * ("oi", dúvida de uma linha) segue com a Aura, que é instantânea.
 */
import type { Plan } from "@/lib/plans";

export type AgenteOrquestraId = "orq-deepseek" | "orq-tongyi" | "orq-qwen" | "orq-kimi" | "orq-enxame";

export type AgenteLoja = {
  id: AgenteOrquestraId;
  /** o motor em lib/orquestra/motores */
  motor: string;
  nome: string;
  laboratorio: string;
  /** ícone curto pro seletor e pra Loja (sem avatar 3D) */
  sigla: string;
  cor: string;
  formato: "profundo" | "enxame";
  resumo: string;
  comoTrabalha: string;
  minPlan: Plan;
};

/**
 * Os ids (`orq-*`) são os que ficaram gravados em quem já plugou um agente: NÃO mudam, mesmo com os nomes de
 * laboratório de quando nasceram. O que mudou (dez/2026) é quem trabalha atrás de cada um: todos são Claude, pelo
 * gateway da casa — os laboratórios de fora saíram. O nome e o texto dizem o que o agente faz hoje.
 */
export const AGENTES_ORQUESTRA: readonly AgenteLoja[] = [
  {
    id: "orq-deepseek", motor: "claude-profundo", nome: "Pesquisador profundo", laboratorio: "Claude Opus", sigla: "PP", cor: "#4D6BFE",
    formato: "profundo", minPlan: "pro",
    resumo: "Pesquisador profundo: dezenas de buscas encadeadas antes de escrever.",
    comoTrabalha: "O modelo mais forte da casa raciocina entre cada busca nas bases acadêmicas, na web e na base da Zaeon, e só escreve quando a evidência fecha.",
  },
  {
    id: "orq-tongyi", motor: "claude-folego", nome: "Pesquisador de fôlego", laboratorio: "Claude Sonnet", sigla: "PF", cor: "#FF6A00",
    formato: "profundo", minPlan: "pro",
    resumo: "Pesquisa de horizonte longo: vai fundo num tema só.",
    comoTrabalha: "Um agente com mais passos de pesquisa: muitas consultas, comparando fontes antes de concluir.",
  },
  {
    id: "orq-qwen", motor: "claude-agil", nome: "Pesquisador ágil", laboratorio: "Claude Haiku", sigla: "PA", cor: "#615CED",
    formato: "profundo", minPlan: "pro",
    resumo: "O mesmo laço de pesquisa, mais rápido: bom pra levantamento direto.",
    comoTrabalha: "Planeja, busca nas bases acadêmicas e na base da Zaeon, compara e escreve — com o modelo mais rápido da casa.",
  },
  {
    id: "orq-kimi", motor: "claude-enxame", nome: "Equipe de pesquisa", laboratorio: "Claude Sonnet + Haiku", sigla: "EQ", cor: "#16C2A3",
    formato: "enxame", minPlan: "pro",
    resumo: "Uma equipe: um orquestrador divide o pedido e põe vários subagentes pesquisando ao mesmo tempo.",
    comoTrabalha: "O orquestrador decompõe a tarefa em partes paralelas; cada subagente pesquisa a sua com contexto próprio e o orquestrador junta tudo. Pro: até 4 subagentes · Max: até 12.",
  },
  {
    id: "orq-enxame", motor: "enxame-misto", nome: "Equipe mista", laboratorio: "Claude Opus + Sonnet + Haiku", sigla: "ZX", cor: "#22D3EE",
    formato: "enxame", minPlan: "pro",
    resumo: "Modelos de portes diferentes trabalhando juntos na mesma tarefa.",
    comoTrabalha: "O modelo mais forte orquestra e distribui as partes entre subagentes de dois portes em rodízio — a parte difícil com o mais forte, o volume com o mais rápido. Pro: até 4 · Max: até 12.",
  },
];

export const ehAgenteOrquestra = (id: unknown): id is AgenteOrquestraId => AGENTES_ORQUESTRA.some((a) => a.id === id);
export const agenteOrquestra = (id: unknown): AgenteLoja | undefined => AGENTES_ORQUESTRA.find((a) => a.id === id);

/** id do seletor do chat → motor pedido à orquestra (ou null: agente comum). Aceita o id cru do cliente. */
export function motorDoAgenteChat(id: unknown): string | null {
  const v = typeof id === "string" ? id.trim().toLowerCase() : "";
  return agenteOrquestra(v)?.motor ?? null;
}

/** o plano mínimo pra um MOTOR pedido pelo aluno (motor fora do catálogo = só admin, nunca aluno) */
export function planoMinimoDoMotor(motor: string): Plan | null {
  return AGENTES_ORQUESTRA.find((a) => a.motor === motor)?.minPlan ?? null;
}
