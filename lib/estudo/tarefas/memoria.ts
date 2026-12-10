/**
 * Um TarefasDb em memória para os testes (rotas e Fiscal também usam). Entende o pedaço do filtro do Prisma que o
 * repositório usa: igualdade, `{ in }`, `{ isSet }` e `OR`. Índices únicos de EstudoTarefa e EstudoPonto viram P2002.
 */
import type { EstudoRow } from "@/lib/estudo/server";
import type { TarefaRow, TarefasDb } from "./server";

type Obj = Record<string, any>;
const p2002 = () => Object.assign(new Error("Unique constraint"), { code: "P2002" });

export function casa(row: Obj, where: Obj): boolean {
  return Object.entries(where).every(([k, v]) => {
    if (k === "OR") return (v as Obj[]).some((w) => casa(row, w));
    const atual = row[k];
    if (v && typeof v === "object" && !(v instanceof Date)) {
      if ("in" in v) return (v.in as unknown[]).includes(atual);
      if ("isSet" in v) return v.isSet ? atual !== undefined : atual === undefined;
    }
    if (v instanceof Date || atual instanceof Date) return atual instanceof Date && v instanceof Date && atual.getTime() === v.getTime();
    return atual === v || (v === null && atual === null);
  });
}

let seq = 0;
export const oid = () => (++seq).toString(16).padStart(24, "0");

export function dbEmMemoria(a: { estudos?: Obj[]; membros?: { estudoId: string; userId: string; papel: string }[]; users?: { id: string; name: string | null }[] } = {}) {
  const estudos: Obj[] = (a.estudos ?? []).map((e) => ({ ...e }));
  const membros = a.membros ?? [];
  const tarefas: TarefaRow[] = [];
  const pontos: Obj[] = [];
  const users = a.users ?? [];
  const db: TarefasDb & { _tarefas: TarefaRow[]; _pontos: Obj[]; _estudos: Obj[] } = {
    _tarefas: tarefas, _pontos: pontos, _estudos: estudos,
    estudo: {
      findUnique: async ({ where }) => (estudos.find((e) => e.id === where.id) as EstudoRow) ?? null,
      updateMany: async ({ where, data }) => { const l = estudos.filter((e) => casa(e, where)); l.forEach((e) => Object.assign(e, data)); return { count: l.length }; },
    },
    estudoMembro: { findUnique: async ({ where }) => membros.find((m) => m.estudoId === where.estudoId_userId.estudoId && m.userId === where.estudoId_userId.userId) ?? null },
    estudoTarefa: {
      findMany: async ({ where }) => tarefas.filter((t) => casa(t, where)).sort((x, y) => x.indice - y.indice).map((t) => ({ ...t })),
      findFirst: async ({ where }) => { const t = tarefas.find((x) => casa(x, where)); return t ? { ...t } : null; },
      create: async ({ data }) => {
        if (tarefas.some((t) => t.estudoId === data.estudoId && t.indice === data.indice)) throw p2002();
        const agora = new Date();
        const t = { id: oid(), donoId: null, pegaEm: null, ultimaAtividadeEm: null, prova: null, veredito: null, perdas: 0, createdAt: agora, updatedAt: agora, ...data } as TarefaRow;
        tarefas.push(t);
        return { ...t };
      },
      updateMany: async ({ where, data }) => { const l = tarefas.filter((t) => casa(t, where)); l.forEach((t) => Object.assign(t, data)); return { count: l.length }; },
      count: async ({ where }) => tarefas.filter((t) => casa(t, where)).length,
    },
    estudoPonto: {
      create: async ({ data }) => {
        if (pontos.some((p) => p.estudoId === data.estudoId && p.userId === data.userId && p.fonte === data.fonte && p.refId === data.refId)) throw p2002();
        pontos.push({ ...data });
        return data;
      },
      findMany: async ({ where }) => pontos.filter((p) => p.estudoId === where.estudoId) as any,
    },
    user: { findMany: async ({ where }) => users.filter((u) => where.id.in.includes(u.id)) },
  };
  return db;
}
