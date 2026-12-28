/**
 * POST /api/mensagens/saiu — #1026 (item 9): a pessoa fechou, escondeu ou largou a Zaeon (navigator.sendBeacon).
 * Só guarda a hora: se houver outra aba ou outro aparelho em uso, a próxima batida dele apaga (lib/mensagens/presenca).
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { prisma, sessaoUsuario } from "@/lib/canal/server";
import { mesmaOrigem } from "@/lib/estudo/rota";
import { exigirMensagens } from "@/lib/mensagens/flags";
import { marcarSaida, type PresencaDb } from "@/lib/mensagens/presenca";

export async function POST(req: Request) {
  const off = exigirMensagens();
  if (off) return off;
  if (!mesmaOrigem(req)) return new Response(null, { status: 403 });
  const u = await sessaoUsuario();
  if (!u) return new Response(null, { status: 401 });
  await marcarSaida(prisma as unknown as PresencaDb, u.id);
  return new Response(null, { status: 204 });
}
