/**
 * MEMÓRIA EM PROCESSO: um segundo armazenamento para as gavetas da memória L3, sem Atlas. Guarda tudo na memória do
 * próprio servidor e responde às mesmas buscas que `createMongoMemory` faz (vetor por cosseno, texto por termos),
 * então a curadoria, o peso de recência e o isolamento por dono são os mesmos. Serve para desenvolvimento e para
 * instalação própria pequena: APAGA ao reiniciar, não é partilhada entre processos e tem teto de gavetas.
 */
import { VECTOR_PATH, type DrawerCollection, type RecallHit } from "@/lib/agent/memory";

export const MAX_GAVETAS_EM_PROCESSO = 5000;
type Doc = Record<string, unknown> & { _id: string };

const cosseno = (a: readonly number[], b: readonly number[]): number => {
  let p = 0, na = 0, nb = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) { p += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return na && nb ? p / Math.sqrt(na * nb) : 0;
};
const termos = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().match(/[a-z0-9]{3,}/g) ?? [];
/** filtro plano de igualdade, como o `baseFilter` da memória monta (null casa com campo ausente) */
const casa = (d: Doc, filtro: Record<string, unknown>) => Object.entries(filtro).every(([k, v]) => (v === null ? d[k] == null : d[k] === v));
const paraHit = (d: Doc, score: number): RecallHit => ({
  id: d._id, userId: d.userId, room: d.room, kind: d.kind, text: d.text, sourceRef: d.sourceRef ?? undefined, meta: d.meta ?? undefined, at: d.at,
  importance: d.importance ?? undefined, lastAccessedAt: d.lastAccessedAt ?? undefined, accessCount: d.accessCount,
  wing: { kind: d.wingKind, label: d.wingLabel }, score,
} as unknown as RecallHit);

export function colecaoEmProcesso(opts: { max?: number } = {}): DrawerCollection & { tamanho(): number } {
  const max = opts.max ?? MAX_GAVETAS_EM_PROCESSO;
  let docs: Doc[] = [], serie = 0;
  const idsDe = (f: Record<string, unknown>): string[] | null => {
    const id = f._id as unknown;
    if (typeof id === "string") return [id];
    if (id && typeof id === "object" && Array.isArray((id as { $in?: unknown }).$in)) return ((id as { $in: unknown[] }).$in).map(String);
    return null;
  };
  return {
    tamanho: () => docs.length,
    async insertMany(novos) {
      for (const d of novos) docs.push({ ...d, _id: `p${++serie}` });
      // cheio: saem primeiro as aposentadas, depois as mais antigas
      if (docs.length > max) docs = [...docs].sort((a, b) => Number(a.invalidatedAt != null) - Number(b.invalidatedAt != null) || String(b.at ?? "").localeCompare(String(a.at ?? ""))).slice(0, max);
      return { insertedCount: novos.length };
    },
    async aggregate(pipeline) {
      const etapas = pipeline as Record<string, any>[];
      const vs = etapas[0]?.$vectorSearch, ts = etapas[0]?.$search;
      if (vs) {
        return docs.filter((d) => casa(d, vs.filter ?? {}) && Array.isArray(d[VECTOR_PATH]))
          .map((d) => paraHit(d, cosseno(vs.queryVector, d[VECTOR_PATH] as number[])))
          .sort((a, b) => b.score - a.score).slice(0, vs.limit ?? 8);
      }
      if (ts) {
        const filtro = (etapas.find((e) => e.$match)?.$match ?? {}) as Record<string, unknown>, limite = etapas.find((e) => e.$limit)?.$limit ?? 8;
        const pedidos = [...new Set(termos(String(ts.text?.query ?? "")))];
        if (!pedidos.length) return [];
        const campos: string[] = Array.isArray(ts.text?.path) ? ts.text.path : ["text"];
        return docs.filter((d) => casa(d, filtro))
          .map((d) => { const tem = new Set(termos(campos.map((c) => String(d[c] ?? "")).join(" "))); return paraHit(d, pedidos.filter((p) => tem.has(p)).length / pedidos.length); })
          .filter((h) => h.score > 0).sort((a, b) => b.score - a.score).slice(0, limite);
      }
      throw new Error("memória em processo: busca não suportada (só vetor e texto)");
    },
    async updateMany(filtro, update) {
      const ids = idsDe(filtro); let n = 0;
      for (const d of docs) {
        if (ids ? !ids.includes(d._id) : !casa(d, filtro)) continue;
        Object.assign(d, (update.$set ?? {}) as object);
        for (const [k, v] of Object.entries((update.$inc ?? {}) as Record<string, number>)) d[k] = (Number(d[k]) || 0) + v;
        n++;
      }
      return { modifiedCount: n };
    },
  };
}
