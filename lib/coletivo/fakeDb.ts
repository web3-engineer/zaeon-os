/**
 * lib/coletivo/fakeDb.ts — banco em memória no formato do Prisma (só o que lib/coletivo usa), pros testes.
 * where: igualdade, OR/AND/NOT, { has, in, gte, lt, equals }; chave composta (a_b: {a, b}); data: valor ou { push }.
 */
type Row = Record<string, any>;

const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function casa(row: Row, where: Row | undefined): boolean {
  if (!where) return true;
  return Object.entries(where).every(([k, v]) => {
    if (k === "OR") return (v as Row[]).some((w) => casa(row, w));
    if (k === "AND") return (v as Row[]).every((w) => casa(row, w));
    if (k === "NOT") return !casa(row, v as Row);
    if (k.includes("_") && v && typeof v === "object" && !Array.isArray(v) && !(v instanceof Date) && k.split("_").every((p) => p in (v as Row))) {
      return casa(row, v as Row);
    }
    const atual = row[k];
    if (v && typeof v === "object" && !Array.isArray(v) && !(v instanceof Date)) {
      const op = v as Row;
      if ("has" in op) return Array.isArray(atual) && atual.includes(op.has);
      if ("in" in op) return (op.in as unknown[]).includes(atual);
      if ("equals" in op) return igual(atual, op.equals);
      if ("gte" in op) return atual >= op.gte;
      if ("lt" in op) return atual < op.lt;
      if ("not" in op) return !igual(atual, op.not);
    }
    return igual(atual instanceof Date ? atual.toISOString() : atual, v instanceof Date ? v.toISOString() : v);
  });
}

function aplicar(row: Row, data: Row) {
  for (const [k, v] of Object.entries(data)) {
    if (v && typeof v === "object" && !Array.isArray(v) && "push" in v) row[k] = [...(row[k] ?? []), ...([] as unknown[]).concat(v.push)];
    else row[k] = v;
  }
}

// como o Prisma: quem lê recebe uma CÓPIA (mexer nela não muda o banco)
const copia = (r: Row): Row => ({ ...r, ...Object.fromEntries(Object.entries(r).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, [...v]])) });

let seq = 0;
const novoId = () => (++seq).toString(16).padStart(24, "a");

function colecao(defaults: Row = {}) {
  const linhas: Row[] = [];
  const ordenar = (rs: Row[], orderBy?: Row) => {
    if (!orderBy) return rs;
    const [[campo, dir]] = Object.entries(orderBy);
    return [...rs].sort((a, b) => (a[campo] < b[campo] ? -1 : a[campo] > b[campo] ? 1 : 0) * (dir === "desc" ? -1 : 1));
  };
  return {
    linhas,
    async findUnique(a: { where: Row }) { const r = linhas.find((x) => casa(x, a.where)); return r ? copia(r) : null; },
    async findFirst(a: { where?: Row; orderBy?: Row }) { const r = ordenar(linhas.filter((x) => casa(x, a.where)), a.orderBy)[0]; return r ? copia(r) : null; },
    async findMany(a: { where?: Row; orderBy?: Row; take?: number } = {}) {
      const rs = ordenar(linhas.filter((r) => casa(r, a.where)), a.orderBy);
      return (a.take ? rs.slice(0, a.take) : rs).map(copia);
    },
    async count(a: { where?: Row } = {}) { return linhas.filter((r) => casa(r, a.where)).length; },
    async create(a: { data: Row }) {
      const agora = new Date();
      const r: Row = { id: novoId(), createdAt: agora, updatedAt: agora, ...defaults, ...a.data };
      linhas.push(r);
      return { ...r };
    },
    async update(a: { where: Row; data: Row }) {
      const r = linhas.find((x) => casa(x, a.where));
      if (!r) throw new Error("not found");
      aplicar(r, a.data);
      return { ...r };
    },
    async updateMany(a: { where: Row; data: Row }) {
      const rs = linhas.filter((x) => casa(x, a.where));
      rs.forEach((r) => aplicar(r, a.data));
      return { count: rs.length };
    },
  };
}

export function fakeDb() {
  return {
    salaColetiva: colecao({ membros: [], conviteSalt: null }),
    testeSala: colecao({ prontos: [], respostas: [], notas: [], comentarios: [], resultado: null, encerradoEm: null }),
    quadroTema: colecao(),
    blocoSala: colecao({ largura: 1 }),
    canal: colecao({ membros: [], agentes: [] }),
    canalMensagem: colecao(),
  };
}
export type FakeDb = ReturnType<typeof fakeDb>;
