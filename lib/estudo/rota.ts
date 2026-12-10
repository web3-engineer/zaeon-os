/**
 * Porta comum das rotas /api/estudo: flag desligada = 404 (antes de tudo), depois rate-limit + SESSÃO
 * (o userId vem sempre da sessão, nunca do corpo).
 */
import { NextResponse } from "next/server";
import { entrarNoBoard } from "@/lib/estudos/rota";
import { estudoArtefatoOn, estudoCursoOn, estudoGeradorOn } from "./flag";

const J = (error: string, status: number, extra?: object) => NextResponse.json({ error, ...extra }, { status });
export const naoExiste = () => J("Not found", 404);
export const invalido = () => J("Inválido", 400);
export const semPermissao = () => J("Sem permissão", 403);

export async function entrarNoEstudo(req: Request, balde: string, limite: "ai-heavy" | "ai-light" = "ai-light"): Promise<{ userId: string } | { response: Response }> {
  if (!estudoArtefatoOn()) return { response: naoExiste() };
  return entrarNoBoard(req, `estudo-${balde}`, limite);
}

/** rotas do curso do estudo: igual à porta comum, mas 404 antes de tudo se ESTUDO_CURSO (ou o marketplace) estiver desligado */
export async function entrarNoEstudoCurso(req: Request, balde: string, limite: "ai-heavy" | "ai-light" = "ai-light"): Promise<{ userId: string } | { response: Response }> {
  if (!estudoCursoOn()) return { response: naoExiste() };
  return entrarNoEstudo(req, balde, limite);
}

/** rotas do GERADOR (fatia 2): 404 antes de tudo com ESTUDO_GERADOR desligada; senão a porta comum */
export async function entrarNoGerador(req: Request, balde: string, limite: "ai-heavy" | "ai-light" = "ai-light"): Promise<{ userId: string } | { response: Response }> {
  if (!estudoGeradorOn()) return { response: naoExiste() };
  return entrarNoEstudo(req, balde, limite);
}

/** CSRF: um POST de navegador traz `Origin`; tem que ser o nosso host (o que o Caddy repassa em x-forwarded-host).
 *  Igual ao de /api/estudos/pedidos/[slug]/apoiar. Sem Origin = não é navegador; o cookie SameSite barra o resto. */
export function mesmaOrigem(req: Request): boolean {
  const origem = req.headers.get("origin");
  if (!origem) return true;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? new URL(req.url).host;
  try { return new URL(origem).host === host; } catch { return false; }
}

/** motivos do repositório → HTTP (sem_permissao só chega aqui quando a pessoa TEM papel; estranho é nao_existe) */
export function falhaEstudo(motivo: string, extra?: object): Response {
  switch (motivo) {
    case "nao_existe": case "not_found": return naoExiste();
    case "sem_permissao": case "forbidden": return semPermissao();
    case "conflito": case "conflict": return J("Conflito", 409, extra);
    case "falha": return J("Falhou", 503);
    default: return invalido(); // invalida / no_invalido / invalid
  }
}
