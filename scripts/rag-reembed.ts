/**
 * scripts/rag-reembed.ts — põe na fila `rag-index` os documentos que ainda NÃO têm vetor na coluna do embedder
 * ligado (#499). Depois de virar `RAG_EMBED=local`, é isto que re-embeda a base no nosso Qwen3 (coluna
 * `embedding_local`); os vetores do Vertex ficam onde estão.
 *
 *   docker exec -w /app zaeon_web npx tsx scripts/rag-reembed.ts --sem-areas --dry   # só conta
 *   docker exec -w /app zaeon_web npx tsx scripts/rag-reembed.ts --sem-areas         # arquivos dos alunos
 *   docker exec -w /app zaeon_web npx tsx scripts/rag-reembed.ts --limite 500        # parcela (bases por área inclusas)
 *
 * Cada documento volta a "indexando" (com `com_vetor` recontado na coluna nova) e o worker devolve o "pronto" quando
 * todos os trechos têm vetor. Idempotente: rodar de novo só pega o que ainda falta. Precisa do MESMO `RAG_EMBED` do
 * worker (o do container) — senão enfileira pra coluna errada.
 */
import { colunaVetor } from "../lib/rag/embedEscolha";
import { PREFIXO_AREA } from "../lib/rag/areas";

const args = process.argv.slice(2);
const tem = (k: string) => args.includes(k);
const opt = (k: string) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };

async function main() {
  const { ragPg } = await import("../lib/rag/pg");
  const { prepararReembed } = await import("../lib/rag/store");
  const { enfileirarIndexacao, filaRagLigada, PRIORIDADE_BASE_AREA } = await import("../lib/queue/rag");
  // sem fila a indexação seria INLINE em segundo plano — e morreria com o fim deste script
  if (!tem("--dry") && !filaRagLigada()) throw new Error("sem fila (RAG_QUEUE=1 + REDIS_URL): rode no container do web/worker");
  const db = ragPg();
  const o = { semPrefixoTurma: tem("--sem-areas") ? PREFIXO_AREA : undefined, limite: Number(opt("--limite")) || undefined };

  console.log(`coluna do embedder ligado: ${colunaVetor()} (RAG_EMBED=${process.env.RAG_EMBED ?? ""})`);
  if (tem("--dry")) {
    const ids = await prepararReembed(db, { ...o, soContar: true });
    console.log(`${ids.length} documento(s) a re-embedar (nada mudou — sem --dry enfileira)`);
    return;
  }
  const ids = await prepararReembed(db, o);
  const modos: Record<string, number> = {};
  // re-embedar é carga em massa: prioridade baixa, pra não atrasar o arquivo que um aluno sobe agora
  for (const id of ids) { const m = await enfileirarIndexacao(id, { prioridade: PRIORIDADE_BASE_AREA }); modos[m] = (modos[m] ?? 0) + 1; }
  console.log(`${ids.length} documento(s) voltaram a "indexando" e foram pra fila:`, modos);
}

main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
