/**
 * GET /api/ilustracao/[chave]/[camada] — a página de uma camada de um desenho do ACERVO (lib/ilustracao/acervo), para o
 * iframe isolado da Sala de Estudos. `?palco=1` = só o desenho. O acervo é material de estudo, igual para todos (nada da
 * pessoa): por isso não pede login e pode ficar em cache. A página sai com a mesma política do HTML de terceiros
 * (lib/estudo/csp): sandbox sem origem, sem rede, só dentro da Zaeon.
 */
import { paginaDoAcervo } from "@/lib/ilustracao/acervo";
import { CSP_HTML } from "@/lib/estudo/csp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: { chave: string; camada: string } }) {
  const camada = /^[0-3]$/.test(params.camada) ? Number(params.camada) : -1;
  const html = /^[a-z0-9-]{1,60}$/.test(params.chave) && camada >= 0 ? paginaDoAcervo(params.chave, camada, { palco: new URL(req.url).searchParams.get("palco") === "1" }) : null;
  if (!html) return new Response("Não existe.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  return new Response(html, { status: 200, headers: {
    "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": CSP_HTML, "X-Content-Type-Options": "nosniff",
    // o desenho de uma chave pode ser refeito: um dia de cache, e a troca aparece no dia seguinte
    "Cache-Control": "public, max-age=86400",
  } });
}
