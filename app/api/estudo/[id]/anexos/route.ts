/**
 * POST /api/estudo/[id]/anexos — multipart { file, noId }: a pessoa anexa um PDF (até 10 MB) ou uma imagem (até 4 MB;
 * png, jpg, gif, webp, avif) pelo "Seu espaço" do Conselho. Os bytes vão para o disco persistente e o estudo ganha um
 * arquivo (origem "voce") apontando para eles. Só quem edita o estudo. Flag ESTUDO_CONSELHO desligada = 404.
 * O mesmo arquivo subido duas vezes no mesmo estudo é o mesmo anexo (o nome no disco sai do conteúdo).
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
import crypto from "crypto";
import { NextResponse } from "next/server";
import { podeEscrever } from "@/lib/cartolina/access";
import { conselhoOn } from "@/lib/conselho/flag";
import { criarArquivo, papelNoEstudo, prismaDb } from "@/lib/estudo/server";
import { entrarNoEstudo, falhaEstudo, invalido, mesmaOrigem, naoExiste, semPermissao } from "@/lib/estudo/rota";
import { MAX_BYTES_ANEXO_PDF, chaveDoAnexo, conteudoDoAnexo, extDoAnexo, nomeDoAnexo, tetoDoAnexo, urlDoAnexo } from "@/lib/estudo/anexos";
import { writeStudioFile } from "@/lib/studio/storage";

const J = (error: string, status: number) => NextResponse.json({ error }, { status });

export async function POST(req: Request, { params }: { params: { id: string } }) {
  if (!conselhoOn()) return naoExiste();
  const a = await entrarNoEstudo(req, "anexo-criar"); if ("response" in a) return a.response;
  if (!mesmaOrigem(req)) return semPermissao();
  if (!/^[a-f0-9]{24}$/i.test(params.id)) return naoExiste();
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES_ANEXO_PDF + 64 * 1024) return J("Arquivo grande demais (PDF até 10 MB, imagem até 4 MB).", 413);
  const db = await prismaDb();
  const r = await papelNoEstudo(db, params.id, a.userId);
  if (!r) return naoExiste();
  if (!podeEscrever(r.papel)) return semPermissao();
  let form: FormData;
  try { form = await req.formData(); } catch { return invalido(); }
  const file = form.get("file"), noId = form.get("noId");
  if (!(file instanceof Blob) || !file.size || typeof noId !== "string" || !noId) return invalido();
  if (file.size > MAX_BYTES_ANEXO_PDF) return J("Arquivo grande demais (PDF até 10 MB, imagem até 4 MB).", 413);
  const buf = Buffer.from(await file.arrayBuffer());
  const ext = extDoAnexo(buf);
  if (!ext) return J("Formato não suportado. Dá para anexar PDF, PNG, JPG, GIF, WEBP ou AVIF.", 415);
  if (buf.length > tetoDoAnexo(ext)) return J("Imagem grande demais (até 4 MB).", 413);
  const estudoId = params.id.toLowerCase();
  const arq = `eanx_${crypto.createHash("sha256").update(estudoId).update(buf).digest("hex").slice(0, 32)}.${ext}`;
  const nome = nomeDoAnexo((file as File).name ?? "", ext);
  await writeStudioFile(arq.slice(0, arq.lastIndexOf(".")), ext, buf);
  const c = await criarArquivo(db, { estudoId: params.id, noId, nome, tipo: "texto", conteudo: conteudoDoAnexo(estudoId, arq, nome), origem: "voce", autorId: a.userId, chave: chaveDoAnexo(arq) });
  return c.ok ? NextResponse.json({ ok: true, id: c.id, url: urlDoAnexo(estudoId, arq) }, { status: 201 }) : falhaEstudo(c.motivo);
}
