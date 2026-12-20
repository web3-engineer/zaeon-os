/**
 * /api/mensagens/previa-link — a prévia de um link das Mensagens (#988, ideia 8).
 *   GET ?url=…  → { previa: { url, site, titulo, descricao, imagem } | null }
 *   GET ?img=…  → os bytes da imagem da prévia (o aparelho da pessoa não visita o site de ninguém)
 * Só para quem está logado, com a flag MENSAGENS ligada. O endereço passa pelo mesmo filtro de endereço público das
 * mensagens (lib/agent/urls) e a busca é a segura (lib/mensagens/previaLink.server: nada de endereço interno).
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { sessaoUsuario } from "@/lib/canal/server";
import { exigirMensagens } from "@/lib/mensagens/flags";
import { linkDaMensagem } from "@/lib/mensagens/previaLink";
import { imagemDoLink, previaDoLink } from "@/lib/mensagens/previaLink.server";

const MAX_URL = 2_000;

/** o endereço pedido, se ele é um endereço público de verdade (o mesmo filtro das mensagens); senão null */
const urlValida = (bruta: string | null): string | null => {
  if (!bruta || bruta.length > MAX_URL) return null;
  const u = linkDaMensagem(bruta);
  return u === bruta ? u : null;
};

export async function GET(req: Request) {
  const off = exigirMensagens();
  if (off) return off;
  const u = await sessaoUsuario();
  if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const q = new URL(req.url).searchParams;

  if (q.has("img")) {
    const url = urlValida(q.get("img"));
    if (!url) return NextResponse.json({ error: "Endereço inválido." }, { status: 400 });
    const img = await imagemDoLink(url);
    if (!img) return new NextResponse(null, { status: 404 });
    return new NextResponse(new Uint8Array(img.bytes), {
      headers: { "Content-Type": img.tipo, "Cache-Control": "private, max-age=21600", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'" },
    });
  }

  const url = urlValida(q.get("url"));
  if (!url) return NextResponse.json({ error: "Endereço inválido." }, { status: 400 });
  const previa = await previaDoLink(url);
  return NextResponse.json({ previa }, { headers: { "Cache-Control": "private, max-age=3600" } });
}
