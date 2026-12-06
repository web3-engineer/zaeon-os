/**
 * GET /api/mercado/estudos/[slug]/arquivos/[arquivoId] — um arquivo COPIADO do curso do estudo (versão atual), só pra
 * quem comprou ou pro dono (arquivoDoCurso). Sem acesso = 404, nunca o conteúdo. Como a rota de conteúdo da peça 1:
 *   (nada)     → Studio: { tipo: "studio", kind, titulo, status, temArquivo, meta } (o `meta.arquivo` interno nunca sai)
 *                texto / trabalho da pesquisa (markdown): { tipo: "texto", conteudo }
 *   ?arquivo=1 → o binário copiado (`curso-<cursoId>-<arquivoId>`), CSP sandbox (o HTML do diagrama com a CSP dele)
 *   ?beat=<id> → a narração copiada de um beat da aula (`curso-<cursoId>-<arquivoId>-<beat>`)
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/prisma";
import { guard } from "@/src/lib/ratelimit";
import { studioUid } from "@/lib/studio/auth";
import { exigirMercado } from "@/lib/mercado/flags";
import { indisponivel } from "@/lib/mercado/resposta";
import { estudoCursoOn } from "@/lib/estudo/flag";
import { CSP_HTML, binario } from "@/lib/estudo/csp";
import { readStudioFile, sanitizeId } from "@/lib/studio/storage";
import { arquivoDoCurso, type DbCursoEstudo } from "@/lib/mercado/cursoEstudo";

const SLUG = /^[a-z0-9-]{1,80}$/;
const naoExiste = () => NextResponse.json({ error: "Not found" }, { status: 404 });

type MetaStudio = {
  tipo: "studio"; kind?: unknown; titulo?: unknown; status?: unknown; temArquivo?: unknown; meta?: unknown;
  arquivo?: { storageRef?: unknown; mime?: unknown } | null;
};
const studioDe = (meta: unknown): MetaStudio | null =>
  meta && typeof meta === "object" && (meta as { tipo?: unknown }).tipo === "studio" ? (meta as MetaStudio) : null;

export async function GET(req: Request, { params }: { params: { slug: string; arquivoId: string } }) {
  const off = exigirMercado(); if (off) return off;
  if (!estudoCursoOn()) return naoExiste();
  const uid = await studioUid();
  if (!uid || !SLUG.test(params.slug)) return naoExiste();
  const rl = await guard(req, "mercado-estudo-arquivo", "ai-light");
  if (!rl.ok) return rl.response;
  let r: Awaited<ReturnType<typeof arquivoDoCurso>>;
  try { r = await arquivoDoCurso(prisma as unknown as DbCursoEstudo, uid, params.slug, params.arquivoId); } catch (e) { return indisponivel("ler arquivo do curso do estudo", e); }
  if (!r) return naoExiste();
  const q = new URL(req.url).searchParams;
  const id = `curso-${r.cursoId}-${r.arquivo.id}`;
  const s = studioDe(r.arquivo.meta);

  if (!s) {
    if (q.has("arquivo") || q.has("beat")) return naoExiste();
    return NextResponse.json({ tipo: "texto", conteudo: r.arquivo.conteudo ?? "" }, { headers: { "Cache-Control": "no-store" } });
  }
  if (q.has("beat")) {
    const beat = sanitizeId(q.get("beat") ?? "").slice(0, 64);
    const ext = (s.meta as { tempos?: Record<string, { audio?: unknown }> } | null)?.tempos?.[beat]?.audio;
    if (s.kind !== "aula" || !beat || (ext !== "mp3" && ext !== "wav")) return naoExiste();
    try { return binario(await readStudioFile(`${id}-${beat}`, ext), ext === "mp3" ? "audio/mpeg" : "audio/wav"); } catch { return naoExiste(); }
  }
  if (q.get("arquivo") === "1") {
    const ref = s.arquivo?.storageRef;
    if (typeof ref !== "string" || !ref) return naoExiste();
    try {
      const buf = await readStudioFile(id, ref);
      if (ref === "html") return binario(buf, "text/html; charset=utf-8", { "Content-Security-Policy": CSP_HTML });
      return binario(buf, typeof s.arquivo?.mime === "string" && s.arquivo.mime ? s.arquivo.mime : "application/octet-stream");
    } catch { return naoExiste(); }
  }
  return NextResponse.json(
    { tipo: "studio", kind: s.kind ?? null, titulo: s.titulo ?? null, status: s.status ?? null, temArquivo: !!s.temArquivo, meta: s.meta ?? null },
    { headers: { "Cache-Control": "no-store" } },
  );
}
