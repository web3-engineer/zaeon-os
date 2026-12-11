/**
 * lib/reuniao/tipos.ts — contrato K1 do motor de reunião (PURO).
 *
 * Porte do `run_meeting` do virtual-lab (zou-group, MIT) + voto/decision record inspirados no
 * agent-council (andrewvaughan, MIT). Atribuição em docs/FONTES_BASE.md ("Conselho da Sala").
 */
import type { EstadoAgente } from "@/lib/canal/estadoAgente";
import type { Voto } from "./voto";

export type PapelFala = "pi" | "membro" | "critico" | "sistema";
export type Fala = { quem: string; papel: PapelFala; rodada: number; texto: string; pass?: boolean };
/** `papel` = rótulo do especialista; `system` = persona + leis. */
export type Membro = { agentKey: string; nome: string; papel: string; system: string };
export type Opcao = { id: string; titulo: string; racional: string };
export type Pauta = {
  titulo: string; contexto: string[]; perguntas: string[]; regras: string[];
  opcoes?: Opcao[]; resumosAnteriores?: string[];
};
export type ProgressLedger = { progresso: boolean; emLoop: boolean; motivo: string };
export type Mensagem = { role: "user" | "model"; text: string };
export type EncerradaPor = "fim" | "estagnacao" | "cancelada" | "teto" | "bloqueio";
export type EventoReuniao =
  | { tipo: "fala"; fala: Fala }
  | { tipo: "estado"; agentKey: string; estado: EstadoAgente }
  | { tipo: "ledger"; rodada: number; ledger: ProgressLedger }
  | { tipo: "voto"; voto: Voto }
  | { tipo: "fim"; encerradaPor: EncerradaPor };
export type Orcamento = { restante(): number; gastar(n: number): void };
export type DepsReuniao = {
  falar(quem: Membro | "critico", mensagens: Mensagem[], o: { papel: PapelFala; rodada: number }): Promise<string>;
  ledger?(historico: Fala[], rodada: number): Promise<ProgressLedger>;
  cancelado?(): boolean;
  /** Teto de chamadas (L7). */
  orcamento?: Orcamento;
  emitir?(e: EventoReuniao): void;
};
export type SecaoAta = "Agenda" | "Team Member Input" | "Recommendation" | "Answers" | "Next Steps";
export const SECOES_ATA: readonly SecaoAta[] = ["Agenda", "Team Member Input", "Recommendation", "Answers", "Next Steps"];
export type ReuniaoResult = {
  falas: Fala[]; resumo: string; secoes: Record<SecaoAta, string>;
  rodadasExecutadas: number; encerradaPor: EncerradaPor; chamadas: number;
};
export type ReuniaoArgs = { tipo: "comite" | "critico"; pi: Membro; membros: Membro[]; pauta: Pauta; rodadas: number };

export const MEMBROS_MAX = 7;
export const RODADAS_MAX = 3;
