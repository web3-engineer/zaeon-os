/** lib/reuniao/ledger.ts — Progress Ledger por rodada + regra de estagnação (PURO). */
import type { Fala, ProgressLedger } from "./tipos";
import { extrairJson, obj, str } from "./json";

/** Resposta do modelo barato → ledger. Qualquer coisa ilegível = "houve progresso" (uma leitura ruim não encerra o comitê). */
export function normalizarLedger(raw: unknown): ProgressLedger {
  const o = obj(extrairJson(raw));
  return {
    progresso: typeof o.progresso === "boolean" ? o.progresso : true,
    emLoop: o.emLoop === true,
    motivo: str(o.motivo, 300),
  };
}

/** Estagnou = `emLoop` em 2 rodadas seguidas OU `!progresso` em 2 seguidas. Uma só não encerra. */
export function estagnou(ledgers: ProgressLedger[]): boolean {
  const n = ledgers.length;
  if (n < 2) return false;
  const [a, b] = [ledgers[n - 2], ledgers[n - 1]];
  return (a.emLoop && b.emLoop) || (!a.progresso && !b.progresso);
}

export function promptLedger(historico: Fala[], rodada: number): string {
  const falas = historico.filter((f) => f.rodada === rodada && !f.pass).map((f) => `${f.quem}: ${f.texto.slice(0, 600)}`).join("\n\n");
  return (
    `Você audita uma reunião. Abaixo, as falas da rodada ${rodada}. Responda SÓ com JSON ` +
    `{"progresso": boolean, "emLoop": boolean, "motivo": "1 frase"}.\n` +
    `"progresso" = a rodada trouxe decisão, dado ou argumento novo. "emLoop" = os membros repetem o que já foi dito.\n\n${falas}`
  );
}
