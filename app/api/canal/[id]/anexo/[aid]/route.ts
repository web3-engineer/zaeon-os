/**
 * GET /api/canal/[id]/anexo/[aid] — #991 PR 2 (item 13): abrir o PDF mandado na conversa (`?baixar=1` baixa).
 * Só quem lê a conversa. Sempre como PDF ou, #998 PR 2, como a foto que é (nunca como página), sem cache compartilhado.
 * #1026 (item 19): o PDF grande atende `Range` — o leitor busca o fim do arquivo e a 1ª página sem esperar o resto.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { prisma, sessaoUsuario, exigirFlag, isObjectId } from "@/lib/canal/server";
import { podeLer } from "@/lib/canal/gate";
import { jsonSemCache } from "@/lib/mensagens/acoesServidor";
import { abrirAnexo, disposicao } from "@/lib/mensagens/anexosServidor";

/** abaixo disto o PDF vem inteiro num pedido só */
const PDF_GRANDE = 512 * 1024;

export async function GET(req: Request, { params }: { params: { id: string; aid: string } }) {
  const off = exigirFlag(); if (off) return off;
  const u = await sessaoUsuario();
  if (!u) return jsonSemCache({ error: "Unauthorized" }, 401);
  if (!isObjectId(params.id) || !isObjectId(params.aid)) return jsonSemCache({ error: "Not found" }, 404);
  const canal = await prisma.canal.findUnique({ where: { id: params.id } });
  if (!canal || !podeLer(canal, u.id)) return jsonSemCache({ error: "Not found" }, 404);
  const a = await abrirAnexo(params.aid, canal.id, req.headers.get("range"));
  if (!a) return jsonSemCache({ error: "Not found" }, 404);
  const baixar = new URL(req.url).searchParams.get("baixar") === "1";
  const total = a.info.bytes, f = a.faixa;
  if (f === "fora") { await a.corpo.cancel(); return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${total}`, "Cache-Control": "no-store" } }); }
  const emPartes = a.tipo === "application/pdf" && total > PDF_GRANDE && !baixar;
  return new Response(a.corpo, {
    status: f ? 206 : 200,
    headers: {
      "Content-Type": a.tipo,
      "Content-Length": String(f ? f.fim - f.inicio + 1 : total),
      ...(f ? { "Content-Range": `bytes ${f.inicio}-${f.fim}/${total}` } : {}),
      ...(emPartes ? { "Accept-Ranges": "bytes" } : {}),
      "Content-Disposition": disposicao(a.info.nome, baixar, a.tipo),
      "X-Content-Type-Options": "nosniff",
      // enquanto o navegador guarda um arquivo, os outros pedidos do MESMO endereço esperam ele acabar: com `Range` os
      // trechos ficariam na fila do arquivo inteiro. O PDF grande não é guardado lá (a guarda fica no servidor)
      "Cache-Control": emPartes ? "private, no-store" : "private, max-age=3600",
    },
  });
}
