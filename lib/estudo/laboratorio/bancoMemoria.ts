/**
 * O banco EM MEMÓRIA do laboratório: atende só o que o gerador usa (estudo, estudoArquivo, estudoGeracaoUso e os dois
 * comandos crus de `geracao`). Nada vai pro Mongo — é o ponto do laboratório.
 */
type Row = Record<string, any>;
let seq = 0;
const novoId = () => (++seq).toString(16).padStart(24, "0");

function casa(r: Row, where: Row = {}): boolean {
  return Object.entries(where).every(([k, v]) => r[k] === v);
}
function setPath(o: Row, path: string, f: (atual: any) => any) {
  const ps = path.split("."); let cur = o;
  for (const p of ps.slice(0, -1)) cur = cur[p] ??= {};
  const last = ps[ps.length - 1]!;
  cur[last] = f(cur[last]);
}

export function bancoMemoria() {
  const estudos = new Map<string, Row>();
  const arquivos: Row[] = [];
  const usos: Row[] = [];
  const idDe = (q: Row) => String(q?._id?.$oid ?? q?._id ?? "");
  function aplicar(e: Row, u: Row) {
    for (const [k, v] of Object.entries(u.$set ?? {})) setPath(e, k, () => v);
    for (const [k, v] of Object.entries(u.$addToSet ?? {})) setPath(e, k, (a) => (Array.isArray(a) ? (a.includes(v) ? a : [...a, v]) : [v]));
    for (const [k, v] of Object.entries(u.$max ?? {})) setPath(e, k, (a) => Math.max(Number(a ?? -Infinity), v as number));
  }
  function bate(e: Row, q: Row) {
    return Object.entries(q).every(([k, v]) => {
      if (k === "_id") return true;
      const atual = k.split(".").reduce((o: any, p) => o?.[p], e);
      if (v && typeof v === "object" && "$lt" in v) return atual < (v as Row).$lt;
      return atual === v;
    });
  }
  const db = {
    estudo: {
      findUnique: async ({ where }: Row) => estudos.get(where.id) ?? null,
      create: async ({ data }: Row) => { const id = novoId(); const r = { id, ...data }; estudos.set(id, r); return r; },
    },
    estudoArquivo: {
      findFirst: async ({ where }: Row) => arquivos.find((a) => casa(a, where)) ?? null,
      findMany: async ({ where }: Row = {}) => arquivos.filter((a) => casa(a, where)),
      findUnique: async ({ where }: Row) => arquivos.find((a) => a.id === where.id) ?? null,
      create: async ({ data }: Row) => { const r = { id: novoId(), criadoEm: new Date(), ...data }; arquivos.push(r); return r; },
      update: async ({ where, data }: Row) => { const a = arquivos.find((x) => x.id === where.id)!; Object.assign(a, data); return a; },
    },
    estudoGeracaoUso: {
      create: async ({ data }: Row) => { const r = { id: novoId(), ...data }; usos.push(r); return r; },
      count: async () => usos.length,
      delete: async () => ({}),
      update: async () => ({}),
    },
    async $runCommandRaw(cmd: Row): Promise<unknown> {
      if (cmd.findAndModify === "estudos") {
        const e = estudos.get(idDe(cmd.query));
        if (!e || !bate(e, cmd.query)) return { value: null };
        aplicar(e, cmd.update);
        return { value: { geracao: structuredClone(e.geracao) } };
      }
      if (cmd.update === "estudos") {
        for (const u of cmd.updates as Row[]) { const e = estudos.get(idDe(u.q)); if (e && bate(e, u.q)) aplicar(e, u.u); }
        return { ok: 1 };
      }
      throw new Error(`comando cru não suportado no laboratório: ${JSON.stringify(cmd).slice(0, 120)}`);
    },
  };
  return { db, estudos, arquivos };
}
