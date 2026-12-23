/**
 * lib/agent/anexos-fila.ts — o anexo atravessa a FILA do chat (CHAT_BG) por referência, não por valor. Server-only.
 *
 * Sem o corte de 40 páginas, um documento tem até 2 milhões de caracteres, e o objeto carrega o texto três vezes (corrido,
 * por página e por bloco). O BullMQ guarda os últimos 300 jobs, e o Redis de produção tem 768 MB com `noeviction`: cheio,
 * ele recusa escrita e TODAS as filas param. Então, com a pasta compartilhada (`ANEXOS_CACHE_DIR`), vai só o hash e o
 * worker lê de lá. Sem ela, documento pequeno vai inteiro (como antes) e o grande roda inline.
 */
import type { AnexoDoTurno } from "@/lib/agent/anexos";
import { anexosCache, pastaCompartilhadaDosAnexos } from "@/lib/agent/anexos-cache";

/** Quanto os anexos podem pesar (em JSON) dentro de um job. O teto antigo de um anexo era 120 mil caracteres. */
export const MAX_CHARS_NA_FILA = 400_000;

type Cache = Pick<typeof anexosCache, "get" | "estaNoDisco">;
type Opcoes = { cache?: Cache; compartilhada?: boolean };

/** Os anexos como vão pro job. `null` = não cabem na fila: o turno roda inline. */
export async function anexosParaFila(
  anexos: readonly AnexoDoTurno[],
  userId: string | null,
  o: Opcoes = {},
): Promise<AnexoDoTurno[] | null> {
  const cache = o.cache ?? anexosCache;
  const compartilhada = o.compartilhada ?? !!pastaCompartilhadaDosAnexos();
  const out = await Promise.all(anexos.map(async (a): Promise<AnexoDoTurno> =>
    compartilhada && a.hash && (await cache.estaNoDisco(a.hash, userId))
      ? { id: a.id, nome: a.nome, tipo: a.tipo, texto: "", hash: a.hash, noCache: true }
      : a));
  return JSON.stringify(out).length <= MAX_CHARS_NA_FILA ? out : null;
}

/** No worker: a referência volta a ser o documento. `naoLidos` = venceu ou sumiu do cache (o turno avisa a pessoa). */
export async function anexosDaFila(
  anexos: readonly AnexoDoTurno[] | undefined,
  userId: string | null,
  o: Opcoes = {},
): Promise<{ anexos: AnexoDoTurno[]; naoLidos: string[] }> {
  const cache = o.cache ?? anexosCache;
  const out: AnexoDoTurno[] = [];
  const naoLidos: string[] = [];
  for (const a of anexos ?? []) {
    if (!a.noCache) { out.push(a); continue; }
    const inteiro = (await cache.get(a.hash ?? "", userId))?.[0];
    if (inteiro) out.push({ ...inteiro, id: a.id, nome: a.nome });
    else naoLidos.push(a.nome);
  }
  return { anexos: out, naoLidos };
}
