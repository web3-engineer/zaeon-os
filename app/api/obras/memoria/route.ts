/**
 * DELETE /api/obras/memoria?id=<memória>[&obraId=<obra>] — a pessoa manda na própria memória.
 *   sem obraId → ESQUECE a memória: a gaveta do L3 é aposentada (sai do recall do agente) e as ligações dela saem.
 *   com obraId → só desfaz a ligação com aquela obra ("esta memória não é desta obra"); a memória continua.
 * PATCH /api/obras/memoria { id, texto } — CORRIGE uma memória de conversa: a antiga fica superada e a nova entra.
 * Sempre pela sessão: o id da pessoa nunca vem do cliente. Ligada por padrão (MEMORIA_OBRAS=0 desliga).
 */
import { NextResponse } from "next/server";
import { entrar, erro, ID_OBRA } from "@/lib/obras/route-auth";
import { corrigirMemoria, esquecerMemoria, obrasDb } from "@/lib/obras/server";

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

const MOTIVO: Record<string, [number, string]> = {
  nao_e_conversa: [409, "Só dá para corrigir memórias de conversa. As de estudo se corrigem no próprio estudo."],
  memoria_desligada: [503, "A memória do agente está desligada neste servidor; nada foi mudado."],
  vazio: [400, "Escreva a memória corrigida com pelo menos 40 letras."],
  igual: [400, "O texto está igual ao que já estava."],
};
export async function PATCH(req: Request) {
  const a = await entrar(req, "obras-memoria-corrigir");
  if ("response" in a) return a.response;
  const corpo = await req.json().catch(() => ({}));
  const id = typeof corpo?.id === "string" ? corpo.id : "", texto = typeof corpo?.texto === "string" ? corpo.texto : "";
  if (!ID_MEMORIA.test(id)) return erro(400, "Inválido.");
  try {
    const r = await corrigirMemoria(a.userId, id, texto);
    if ("motivo" in r) return erro(MOTIVO[r.motivo][0], MOTIVO[r.motivo][1]);
    return NextResponse.json(r);
  } catch { return erro(503, "Não deu para corrigir a memória agora. Tente de novo em instantes."); }
}
