/**
 * GET /api/estudo/[id]/arquivos/[arquivoId]/conteudo — a leitura de um arquivo PELO ESTUDO (só ler).
 * Quem tem papel no estudo abre o artefato do Studio ou o trabalho da pesquisa que o arquivo aponta, mesmo que tenha
 * sido outra pessoa que o gerou (as rotas do Studio e do TCC seguem só do dono). Quem confere é conteudoDoArquivo:
 * papel no estudo, arquivo deste estudo, artefato de quem o salvou. Estranho = 404.
 *   (nada)     → JSON: { tipo: "studio", kind, titulo, status, temArquivo, meta } | { tipo: "research", titulo, secoes }
 *   ?arquivo=1 → o binário do artefato (imagem; o HTML do diagrama sai em sandbox, como em /api/studio/[id]/file)
 *   ?beat=<id> → a narração de um beat da aula
 */
import { NextResponse } from "next/server";
import { conteudoDoArquivo, prismaDb, type ConteudoDb } from "@/lib/estudo/server";
import { entrarNoEstudo, naoExiste } from "@/lib/estudo/rota";
import { readStudioFile, sanitizeId } from "@/lib/studio/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** o resto (imagem, áudio) é de OUTRA pessoa: aberto direto numa aba, nada nele roda (um SVG com script, por exemplo) */
const CSP_BINARIO = "sandbox; default-src 'none'; img-src data:; style-src 'unsafe-inline'";
const CSP_HTML = "sandbox allow-scripts allow-downloads allow-popups; default-src 'none'; style-src 'unsafe-inline' data:; script-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; frame-ancestors 'self'";

function binario(buf: Buffer, tipo: string, extra: Record<string, string> = {}): Response {
  return new Response(new Uint8Array(buf), {
    status: 200,
    headers: { "Content-Type": tipo, "Content-Length": String(buf.length), "Cache-Control": "private, max-age=3600", "Content-Security-Policy": CSP_BINARIO, "X-Content-Type-Options": "nosniff", ...extra },
  });
}

export async function GET(req: Request, { params }: { params: { id: string; arquivoId: string } }) {
  const a = await entrarNoEstudo(req, "arquivo-ler"); if ("response" in a) return a.response;
  const r = await conteudoDoArquivo((await prismaDb()) as ConteudoDb, params.id, a.userId, params.arquivoId);
  if (!r.ok) return naoExiste();
  const q = new URL(req.url).searchParams;

  if (r.tipo === "research") {
    if (q.has("arquivo") || q.has("beat")) return naoExiste();
    return NextResponse.json({ tipo: "research", titulo: r.trabalho.titulo, secoes: r.trabalho.secoes });
  }

  const art = r.artefato;
  if (q.has("beat")) {
    const beat = sanitizeId(q.get("beat") ?? "");
    const ext = (art.meta as { tempos?: Record<string, { audio?: string }> } | null)?.tempos?.[beat]?.audio;
    if (art.kind !== "aula" || !beat || (ext !== "mp3" && ext !== "wav")) return naoExiste();
    try { return binario(await readStudioFile(`${art.id}-${beat}`, ext), ext === "mp3" ? "audio/mpeg" : "audio/wav"); } catch { return naoExiste(); }
  }
  if (q.get("arquivo") === "1") {
    if (!art.storageRef) return naoExiste();
    try {
      const buf = await readStudioFile(art.id, art.storageRef);
      if (art.storageRef === "html") return binario(buf, "text/html; charset=utf-8", { "Content-Security-Policy": CSP_HTML });
      return binario(buf, art.mime || "application/octet-stream");
    } catch { return naoExiste(); }
  }
  return NextResponse.json({ tipo: "studio", kind: art.kind, titulo: art.title, status: art.status, temArquivo: !!art.storageRef, meta: art.meta ?? null });
}
