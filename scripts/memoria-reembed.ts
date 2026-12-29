/**
 * scripts/memoria-reembed.ts — re-embeda a memória L3 no Qwen3 da casa (dez/2026: o gemini-embedding-001 saiu).
 *
 * As lembranças antigas só têm o vetor do Gemini (`embedding`, 1536); a busca agora usa `embeddingLocal` (1024).
 * Isto preenche o campo novo em `memory_drawers` e em `rea_success_drawers`. Nada é apagado; rodar de novo só pega
 * o que ainda falta. ANTES: rodar `scripts/atlas-memory-indexes.mongo.js` (reaponta o índice `memory_drawers_vec`).
 *
 *   docker exec -w /app zaeon_web npx tsx scripts/memoria-reembed.ts                 # só conta
 *   docker exec -w /app zaeon_web npx tsx scripts/memoria-reembed.ts --aplicar       # grava o vetor novo
 *   docker exec -w /app zaeon_web npx tsx scripts/memoria-reembed.ts --aplicar --limite 500
 *
 * Usa o `DATABASE_URL` e o `CONTABO_LLM_URL`/`CONTABO_LLM_KEY` do container. Grava no banco de produção: é do dono rodar.
 */
import { reembedarColecao } from "../lib/agent/memoria-reembed";
import { embedMemoria } from "../lib/rag/embed";

const args = process.argv.slice(2);
const tem = (k: string) => args.includes(k);
const opt = (k: string) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("sem DATABASE_URL: rode no container do web");
  const { MongoClient } = await import("mongodb");
  const cliente = new MongoClient(process.env.DATABASE_URL, { maxPoolSize: 2, serverSelectionTimeoutMS: 8000 });
  await cliente.connect();
  try {
    const aplicar = tem("--aplicar");
    const limite = Number(opt("--limite")) || undefined;
    for (const nome of ["memory_drawers", "rea_success_drawers"]) {
      const r = await reembedarColecao(cliente.db().collection(nome) as never, embedMemoria, { aplicar, limite, aviso: (m) => console.warn(`[${nome}] ${m}`) });
      console.log(aplicar
        ? `${nome}: ${r.faltavam} sem o vetor novo → ${r.feitos} preenchidos, ${r.falhas} pulados`
        : `${nome}: ${r.faltavam} sem o vetor novo (nada mudou — com --aplicar grava)`);
    }
  } finally {
    await cliente.close();
  }
}

main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
