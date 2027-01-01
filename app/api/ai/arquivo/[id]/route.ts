/**
 * GET /api/ai/arquivo/<id> — o arquivo que o código da agente gravou (lib/agent/arquivosDoCodigo-server).
 * Sempre pela sessão: só quem gerou baixa. Quem não é o dono recebe o mesmo 404 de um arquivo que não existe.
 * Sai sempre como ANEXO (nunca como página): o navegador baixa, não abre. E não fica em cache: outra conta no
 * mesmo navegador não recebe a cópia guardada sem passar por esta conferência.
 */
import { NextResponse } from "next/server";
import { resolveUserId } from "@/lib/agent/transcript";
import { lerArquivo } from "@/lib/agent/arquivosDoCodigo-server";
import { TIPO_DO_ARQUIVO } from "@/lib/chat/arquivoDoCodigo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const userId = await resolveUserId().catch(() => null);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const a = await lerArquivo(String(params?.id ?? ""), userId);
  if (!a) return NextResponse.json({ error: "Arquivo não encontrado." }, { status: 404 });
  return new NextResponse(new Uint8Array(a.bytes), { status: 200, headers: {
    "Content-Type": TIPO_DO_ARQUIVO[a.ext] ?? "application/octet-stream", "Content-Length": String(a.bytes.length), "X-Content-Type-Options": "nosniff",
    "Content-Disposition": "attachment", "Content-Security-Policy": "default-src 'none'; sandbox", "Cache-Control": "private, no-store", Vary: "Cookie",
  } });
}
