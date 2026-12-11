/**
 * GET    /api/estudo/[id]/anexos/<eanx_….ext> — serve o PDF/imagem anexado, SÓ para quem é do estudo e só enquanto o
 *        arquivo do estudo que aponta para ele existir (apagou o cartão, o endereço para de responder).
 * DELETE idem — apaga o arquivo do estudo (mesma regra de quem pode apagar arquivo) e os bytes do disco.
 * Flag ESTUDO_CONSELHO desligada = 404.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { conselhoOn } from "@/lib/conselho/flag";
import { apagarArquivo, papelNoEstudo, prismaDb } from "@/lib/estudo/server";
import { entrarNoEstudo, falhaEstudo, mesmaOrigem, naoExiste, semPermissao } from "@/lib/estudo/rota";
import { ARQ_ANEXO_RE, MIME_ANEXO, chaveDoAnexo } from "@/lib/estudo/anexos";
import { deleteStudioFile, readStudioFile } from "@/lib/studio/storage";

type P = { params: { id: string; arq: string } };

async function achar(req: Request, { params }: P, balde: string) {
  if (!conselhoOn()) return { response: naoExiste() };
  const a = await entrarNoEstudo(req, balde); if ("response" in a) return a;
  const arq = String(params.arq ?? "");
  if (!ARQ_ANEXO_RE.test(arq) || !/^[a-f0-9]{24}$/i.test(params.id)) return { response: naoExiste() };
  const db = await prismaDb();
  if (!(await papelNoEstudo(db, params.id, a.userId))) return { response: naoExiste() };
  const linha = await db.estudoArquivo.findFirst({ where: { estudoId: params.id, chave: chaveDoAnexo(arq) } });
  if (!linha) return { response: naoExiste() };
  const dot = arq.lastIndexOf(".");
  return { db, userId: a.userId, linha, base: arq.slice(0, dot), ext: arq.slice(dot + 1) };
}

export async function GET(req: Request, ctx: P) {
  const x = await achar(req, ctx, "anexo-ler"); if ("response" in x) return x.response;
  let buf: Buffer;
  try { buf = await readStudioFile(x.base, x.ext); } catch { return naoExiste(); }
  return new NextResponse(new Uint8Array(buf), {
    status: 200,
    headers: {
      "Content-Type": MIME_ANEXO[x.ext] ?? "application/octet-stream",
      "Content-Length": String(buf.length),
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(x.linha.nome)}`,
      "Cache-Control": "private, max-age=300",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function DELETE(req: Request, ctx: P) {
  if (!mesmaOrigem(req)) return semPermissao();
  const x = await achar(req, ctx, "anexo-apagar"); if ("response" in x) return x.response;
  const r = await apagarArquivo(x.db, ctx.params.id, x.userId, x.linha.id);
  if (!r.ok) return falhaEstudo(r.motivo);
  await deleteStudioFile(x.base, x.ext).catch(() => undefined);
  return NextResponse.json({ ok: true });
}
