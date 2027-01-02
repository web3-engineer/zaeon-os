/**
 * POST /api/docs/latex/pdf — compila o LaTeX que a pessoa colou e devolve o PDF (services/latex).
 * Sempre pela sessão. O documento vai só para o compilador da casa (contêiner sem rede) e não é guardado.
 * Compilou: o PDF, como anexo e sem cache. Não compilou: 422 com os erros e a linha de cada um.
 */
import { NextResponse } from "next/server";
import { resolveUserId } from "@/lib/agent/transcript";
import { MAX_BIB, MAX_TEX, NOME_DO_BIB, RECADO_DA_FALHA, compilarLatex, ehDocumentoInteiro, latexLigado, motivosDaFalha, nomeDoPdf } from "@/lib/docs/latexServico";
import { podeCompilarAgora } from "@/lib/docs/latexRitmo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 90;

const nao = (status: number, erro: string, extra: Record<string, unknown> = {}) => NextResponse.json({ erro, ...extra }, { status, headers: { "Cache-Control": "no-store" } });

/** Igual ao de lib/estudo/rota (copiado: aquele arquivo traz o banco junto). Sem Origin = não é navegador. */
function mesmaOrigem(req: Request): boolean {
  const origem = req.headers.get("origin");
  if (!origem) return true;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? new URL(req.url).host;
  try { return new URL(origem).host === host; } catch { return false; }
}

/** o texto e a bibliografia no teto, em UTF-8, mais a casca do JSON: acima disso nem lemos */
const MAX_CORPO = 9_000_000;

/** lê o corpo até o teto; passou, para de ler e devolve null (o Content-Length pode mentir ou faltar) */
async function lerCorpo(req: Request, teto: number): Promise<string | null> {
  if (Number(req.headers.get("content-length") ?? 0) > teto) return null;
  const leitor = req.body?.getReader(); if (!leitor) return "";
  const partes: Uint8Array[] = []; let total = 0;
  for (;;) {
    const { done, value } = await leitor.read(); if (done) break;
    total += value.byteLength;
    if (total > teto) { await leitor.cancel().catch(() => {}); return null; }
    partes.push(value);
  }
  return Buffer.concat(partes).toString("utf8");
}

export async function POST(req: Request) {
  // página de outro endereço não compila com a sessão de ninguém (o JSON pode vir disfarçado de text/plain)
  if (!mesmaOrigem(req)) return nao(403, "Pedido de outro endereço.");
  let userId: string | null;
  try { userId = await resolveUserId(); }
  catch (e) {   // banco fora do ar não é "faça login": é a casa que falhou
    console.error(JSON.stringify({ rota: "docs/latex/pdf", falha: "sessao", erro: e instanceof Error ? e.name : "desconhecido" }));
    return nao(503, "Não consegui conferir a sua sessão agora. Tente de novo em instantes.");
  }
  if (!userId) return nao(401, "Entre na sua conta para gerar o PDF.");
  if (!latexLigado()) return nao(503, RECADO_DA_FALHA.desligado);
  const cru = await lerCorpo(req, MAX_CORPO).catch(() => "");
  if (cru === null) return nao(413, "O documento é grande demais para compilar aqui.");
  let corpo: { tex?: unknown; bib?: unknown; nome?: unknown } | null = null;
  try { const j = JSON.parse(cru); corpo = j && typeof j === "object" ? j : null; } catch { corpo = null; }
  const tex = typeof corpo?.tex === "string" ? corpo.tex : "", bib = typeof corpo?.bib === "string" ? corpo.bib : "";
  if (!tex.trim()) return nao(400, "Cole o texto em LaTeX.");
  if (tex.length > MAX_TEX || bib.length > MAX_BIB) return nao(413, "O documento é grande demais para compilar aqui.");
  if (!ehDocumentoInteiro(tex)) return nao(400, "O texto precisa ser o documento inteiro, com \\documentclass e \\begin{document}.");
  if (!podeCompilarAgora(userId)) return nao(429, "Muitas compilações em pouco tempo. Espere um minuto e tente de novo.");
  const r = await compilarLatex({ tex, arquivos: bib.trim() ? [{ nome: NOME_DO_BIB, texto: bib }] : [] });
  if (!r.ok) return nao(r.motivo === "ocupado" ? 429 : r.motivo === "recusado" ? 400 : 503, RECADO_DA_FALHA[r.motivo]);
  const c = r.compilacao;
  if (!c.ok || !c.pdf) return nao(422, "O documento não compilou.", { motivos: motivosDaFalha(c), erros: c.erros, log: c.log });
  const bytes = Buffer.from(c.pdf, "base64");
  return new NextResponse(new Uint8Array(bytes), { status: 200, headers: {
    "Content-Type": "application/pdf", "Content-Length": String(bytes.length), "X-Content-Type-Options": "nosniff",
    "Content-Disposition": `attachment; filename="${nomeDoPdf(corpo?.nome)}"`, "Cache-Control": "private, no-store", Vary: "Cookie",
  } });
}
