/**
 * lib/agent/memory-boot.ts — liga a memória L3 (gavetas verbatim no Atlas) no boot do servidor.
 *
 * MEMORY_L3=1 (runtime: .env + recriar o web) → `configureMemory` com a coleção `memory_drawers`
 * (driver `mongodb`, mesma DATABASE_URL do Prisma) e o Qwen3 da casa (1024 dims, lib/rag/embed `embedMemoria`).
 * O índice `memory_drawers_vec` do Atlas tem de estar na definição nova (campo `embeddingLocal`, 1024 —
 * scripts/atlas-memory-indexes.mongo.js); enquanto não estiver, o recall segue só pelo ramo de texto.
 * MEMORY_L3=processo → o mesmo L3, guardado na memória do próprio servidor (lib/agent/memoriaEmProcesso): sem Atlas,
 * para desenvolvimento e instalação própria pequena; apaga ao reiniciar. Ainda precisa do serviço de vetores.
 * Sem a flag (ou com falha aqui) tudo segue em nullMemory: o chat responde sem memória, como antes.
 */
import { configureMemory, mongoDrawerCollection } from "@/lib/agent/memory-provider";
import { embedMemoria } from "@/lib/rag/embed";

type Env = Record<string, string | undefined>;

export const memoriaL3Ligada = (env: Env = process.env): boolean => env.MEMORY_L3 === "1" && Boolean(env.DATABASE_URL);
export const memoriaEmProcessoLigada = (env: Env = process.env): boolean => env.MEMORY_L3 === "processo";

/** Liga o L3 se a flag pedir. Devolve true se ligou. Lança só se a conexão falhar (o chamador loga). */
export async function ligarMemoriaL3(env: Env = process.env): Promise<boolean> {
  if (memoriaEmProcessoLigada(env)) {
    const { colecaoEmProcesso } = await import("@/lib/agent/memoriaEmProcesso");
    configureMemory({ drawers: colecaoEmProcesso(), embed: embedMemoria });
    return true;
  }
  if (!memoriaL3Ligada(env)) return false;
  const { MongoClient, ObjectId } = await import("mongodb");
  // Prazo curto: Atlas fora no boot não pode segurar o servidor (o chat segue sem memória).
  const client = new MongoClient(env.DATABASE_URL!, { maxPoolSize: 5, serverSelectionTimeoutMS: 5000 });
  await client.connect();
  configureMemory({
    drawers: mongoDrawerCollection(client.db().collection("memory_drawers"), ObjectId),
    embed: embedMemoria,
  });
  return true;
}
