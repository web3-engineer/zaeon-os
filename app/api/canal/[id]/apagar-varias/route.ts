/**
 * POST /api/canal/[id]/apagar-varias { ids, para } — #991 PR 2 (achado 16): apagar várias mensagens de uma vez.
 * Antes a seleção apagava uma por uma (um pedido por mensagem, esperando cada um): com muitas, demorava.
 *   para "mim"   → somem só da minha tela (qualquer mensagem desta conversa)
 *   para "todos" → só as MINHAS, até 24 h; se alguma não pode, nenhuma é apagada (403) — a tela só oferece "Para todos"
 *                  quando todas podem
 * Nada sai do banco (as mesmas marcas do apagar uma: apagadaPara / apagadaEm). Apagar para todos vai ao vivo.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { prisma, sessaoUsuario, exigirFlag, isObjectId } from "@/lib/canal/server";
import { podeLer, podeEscrever } from "@/lib/canal/gate";
import { podeApagarParaTodos } from "@/lib/mensagens/acoes";
import { jsonSemCache, publicarMudanca } from "@/lib/mensagens/acoesServidor";
import { mesmaOrigem } from "@/lib/estudo/rota";

/** no máximo isto de uma vez (a seleção da tela não passa disso na prática) */
export const MAX_APAGAR_VARIAS = 100;

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const off = exigirFlag(); if (off) return off;
  if (!mesmaOrigem(req)) return jsonSemCache({ error: "Forbidden" }, 403);
  const u = await sessaoUsuario();
  if (!u) return jsonSemCache({ error: "Unauthorized" }, 401);
  if (!isObjectId(params.id)) return jsonSemCache({ error: "Not found" }, 404);
  const body = (await req.json().catch(() => ({}))) as { ids?: unknown; para?: unknown };
  const para = body?.para;
  if (para !== "mim" && para !== "todos") return jsonSemCache({ error: "Diga para quem apagar (mim ou todos)." }, 400);
  const ids = Array.isArray(body?.ids) ? [...new Set(body.ids.filter(isObjectId))] : [];
  if (!ids.length) return jsonSemCache({ error: "Nenhuma mensagem escolhida." }, 400);
  if (ids.length > MAX_APAGAR_VARIAS) return jsonSemCache({ error: `Dá para apagar até ${MAX_APAGAR_VARIAS} de uma vez.` }, 413);
  const canal = await prisma.canal.findUnique({ where: { id: params.id } });
  if (!canal || !podeLer(canal, u.id)) return jsonSemCache({ error: "Not found" }, 404);
  if (para === "todos" && !podeEscrever(canal, u.id)) return jsonSemCache({ error: "Forbidden" }, 403);
  // só desta conversa, e as que já sumiram da minha tela não contam
  const achadas = (await prisma.canalMensagem.findMany({ where: { id: { in: ids }, canalId: canal.id } }))
    .filter((m) => !(m.apagadaPara ?? []).includes(u.id));
  if (!achadas.length) return jsonSemCache({ error: "Not found" }, 404);

  if (para === "mim") {
    await Promise.all(achadas.map((m) => prisma.canalMensagem.update({ where: { id: m.id }, data: { apagadaPara: { push: u.id } } })));
    return jsonSemCache({ ok: true, para, ids: achadas.map((m) => m.id) });
  }
  const agora = Date.now();
  if (achadas.some((m) => !podeApagarParaTodos(m, u.id, agora))) {
    return jsonSemCache({ error: "Só dá para apagar para todos as suas mensagens, nas primeiras 24 horas." }, 403);
  }
  const quando = new Date(agora);
  await prisma.canalMensagem.updateMany({ where: { id: { in: achadas.map((m) => m.id) }, canalId: canal.id }, data: { apagadaEm: quando } });
  const mensagens = await Promise.all(achadas.map((m) => publicarMudanca(canal, { ...m, apagadaEm: quando })));
  return jsonSemCache({ ok: true, para, ids: achadas.map((m) => m.id), mensagens });
}
