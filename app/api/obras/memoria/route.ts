/**
 * DELETE /api/obras/memoria?id=<memória>[&obraId=<obra>] — a pessoa manda na própria memória.
 *   sem obraId → ESQUECE a memória: a gaveta do L3 é aposentada (sai do recall do agente) e as ligações dela saem.
 *   com obraId → só desfaz a ligação com aquela obra ("esta memória não é desta obra"); a memória continua.
 * Sempre pela sessão: o id da pessoa nunca vem do cliente. Ligada por padrão (MEMORIA_OBRAS=0 desliga).
 */
import { NextResponse } from "next/server";
import { entrar, erro, ID_OBRA } from "@/lib/obras/route-auth";
import { esquecerMemoria, obrasDb } from "@/lib/obras/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ID_MEMORIA = /^[\w:.\-]{4,200}$/;

export async function DELETE(req: Request) {
  const a = await entrar(req, "obras-memoria-esquecer");
  if ("response" in a) return a.response;
  const q = new URL(req.url).searchParams;
  const id = q.get("id") ?? "", obraId = q.get("obraId");
  if (!ID_MEMORIA.test(id) || (obraId !== null && !ID_OBRA.test(obraId))) return erro(400, "Inválido.");
  try {
    if (obraId) {
      const { store } = await obrasDb();
      return NextResponse.json({ ok: true, ligacoes: await store.desligar(a.userId, id, obraId) });
    }
    return NextResponse.json({ ok: true, ...(await esquecerMemoria(a.userId, id)) });
  } catch { return erro(503, "Não deu para mudar a memória agora. Tente de novo em instantes."); }
}
