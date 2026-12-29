/**
 * /api/ai/pdf/cache — o cache de PDF era do Vertex (cachedContents) e saiu junto com o Google (dez/2026).
 * A rota fica para os clientes já abertos: responde sempre { cacheName: null }, que é o sinal de "sem cache —
 * mande o PDF junto da pergunta" (o caminho inline que a tela já tem).
 */
import { getServerSession } from "next-auth";
import { authOptions } from "@/src/lib/auth";

export const runtime = "nodejs";

export async function POST() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) return new Response("Unauthorized", { status: 401 });
  return new Response(JSON.stringify({ cacheName: null }), { status: 200, headers: { "Content-Type": "application/json" } });
}
