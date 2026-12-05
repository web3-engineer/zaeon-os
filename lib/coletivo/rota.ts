/**
 * Porta comum das rotas /api/coletivo: flag desligada = 404 (antes de tudo), depois rate-limit + SESSÃO
 * (o userId vem sempre da sessão, nunca do corpo). Motivos do servidor → HTTP.
 */
import { NextResponse } from "next/server";
import { entrarNoBoard } from "@/lib/estudos/rota";
import { coletivoOn } from "./flag";

export async function entrarNoColetivo(req: Request, balde: string, limite: "ai-heavy" | "ai-light" = "ai-light"): Promise<{ userId: string } | { response: Response }> {
  if (!coletivoOn()) return { response: NextResponse.json({ error: "Not found" }, { status: 404 }) };
  return entrarNoBoard(req, `coletivo-${balde}`, limite);
}

const MOTIVOS: Record<string, [number, string]> = {
  not_found: [404, "Not found"],
  invalid: [400, "Inválido"],
  travado: [409, "Este tema ainda não está pronto pro teste: domine o tema no chat primeiro."],
  limite: [429, "Você já fez 3 testes deste tema nas últimas 24 h. Revise no chat e tente amanhã."],
  modelo: [503, "Não consegui preparar agora. Tente de novo em instantes."],
  arvore_indisponivel: [503, "Não consegui montar os temas agora. Tente de novo em instantes."],
  repetir: [409, "Essa pergunta já foi respondida em outra aba."],
};
export function falhaColetivo(motivo: string): Response {
  const [status, error] = MOTIVOS[motivo] ?? MOTIVOS.invalid;
  return NextResponse.json({ error, motivo }, { status });
}
