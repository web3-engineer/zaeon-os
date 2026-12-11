/**
 * lib/conselho/memoriaDb.ts — um banco EM MEMÓRIA para os testes do Conselho (molde: lib/estudo/tarefas/memoria).
 * Entende o pedaço do filtro do Prisma que o Conselho usa (igualdade, `in`, `gte`, `gt`, `lt`, `OR`) e os índices
 * únicos (P2002). Toda ESCRITA fica registrada em `_escritas` (o teste da lei L1 espia por aqui).
 */
import { oid } from "@/lib/estudo/tarefas/memoria";
import type { ConselhoDb } from "./server";

type Obj = Record<string, any>;
const p2002 = () => Object.assign(new Error("Unique constraint"), { code: "P2002" });
const num = (v: unknown) => (v instanceof Date ? v.getTime() : (v as number));

export function casa(row: Obj, where: Obj): boolean {
  return Object.entries(where ?? {}).every(([k, v]) => {
    if (k === "OR") return (v as Obj[]).some((w) => casa(row, w));
    const atual = row[k];
    if (v && typeof v === "object" && !(v instanceof Date)) {
      if ("in" in v) return (v.in as unknown[]).includes(atual);
      if ("not" in v) return atual !== v.not;
      if ("isSet" in v) return (atual !== undefined) === v.isSet; // Mongo: campo ausente ≠ null
      let ok = true;
      if ("gte" in v) ok &&= atual != null && num(atual) >= num(v.gte);
      if ("gt" in v) ok &&= atual != null && num(atual) > num(v.gt);
      if ("lte" in v) ok &&= atual != null && num(atual) <= num(v.lte);
      if ("lt" in v) ok &&= atual != null && num(atual) < num(v.lt);
      if ("startsWith" in v) ok &&= typeof atual === "string" && atual.startsWith(v.startsWith);
      return ok;
    }
    if (v instanceof Date || atual instanceof Date) return atual instanceof Date && v instanceof Date && atual.getTime() === v.getTime();
    return atual === v; // como no Prisma/Mongo: `null` NÃO casa com campo ausente
  });
}

export type Escrita = { modelo: string; op: string; data?: Obj; where?: Obj };

export function conselhoDbEmMemoria(a: {
  estudos?: Obj[]; membros?: { estudoId: string; userId: string; papel: string }[]; users?: Obj[]; agora?: () => number;
} = {}) {
  const agora = () => new Date(a.agora ? a.agora() : Date.now());
  const t = {
    estudos: (a.estudos ?? []).map((e) => ({ rev: 0, status: "rascunho", arvore: [], createdAt: agora(), updatedAt: agora(), ...e })) as Obj[],
    membros: [...(a.membros ?? [])] as Obj[], users: [...(a.users ?? [])] as Obj[],
    arquivos: [] as Obj[], conselhos: [] as Obj[], nos: [] as Obj[], falas: [] as Obj[], padrinhos: [] as Obj[], contatos: [] as Obj[],
    tarefas: [] as Obj[], lembretes: [] as Obj[], canais: [] as Obj[], mensagens: [] as Obj[], conversas: [] as Obj[], links: [] as Obj[], whats: [] as Obj[],
  };
  const escritas: Escrita[] = [];
  const anota = (modelo: string, op: string, x: { data?: Obj; where?: Obj }) => escritas.push({ modelo, op, ...x });
  const ordenar = (rows: Obj[], orderBy?: Obj) => {
    if (!orderBy) return rows;
    const [campo, dir] = Object.entries(orderBy)[0] as [string, string];
    return [...rows].sort((x, y) => (num(x[campo]) - num(y[campo])) * (dir === "desc" ? -1 : 1));
  };
  let relogio = 0; // createdAt estritamente crescente (a ordem das falas não depende do relógio do teste)
  const criar = (modelo: string, lista: Obj[], data: Obj, unico?: (r: Obj) => boolean) => {
    if (unico && lista.some(unico)) throw p2002();
    const quando = new Date(agora().getTime() + relogio++);
    const row = { id: oid(), createdAt: quando, updatedAt: quando, ...data };
    lista.push(row); anota(modelo, "create", { data });
    return { ...row };
  };
  const mudar = (modelo: string, lista: Obj[], where: Obj, data: Obj) => {
    const rows = lista.filter((r) => casa(r, where));
    rows.forEach((r) => Object.assign(r, data, { updatedAt: agora() }));
    anota(modelo, "update", { where, data });
    return rows;
  };
  const um = (modelo: string, lista: Obj[], where: Obj, data: Obj) => {
    const [r] = mudar(modelo, lista, where, data);
    if (!r) throw Object.assign(new Error("Record not found"), { code: "P2025" });
    return { ...r };
  };
  const achar = (lista: Obj[], where: Obj, orderBy?: Obj) => ordenar(lista.filter((r) => casa(r, where)), orderBy).map((r) => ({ ...r }));

  const db = {
    _t: t, _escritas: escritas,
    estudo: {
      findUnique: async ({ where }: Obj) => achar(t.estudos, { id: where.id })[0] ?? null,
      findMany: async ({ where }: Obj) => achar(t.estudos, where),
      updateMany: async ({ where, data }: Obj) => ({ count: mudar("estudo", t.estudos, where, data).length }),
    },
    estudoMembro: {
      findUnique: async ({ where }: Obj) => achar(t.membros, where.estudoId_userId)[0] ?? null,
      findMany: async ({ where }: Obj) => achar(t.membros, where),
    },
    estudoArquivo: {
      findUnique: async ({ where }: Obj) => achar(t.arquivos, where)[0] ?? null,
      findFirst: async ({ where }: Obj) => achar(t.arquivos, where)[0] ?? null,
      findMany: async ({ where, orderBy }: Obj) => achar(t.arquivos, where, orderBy),
      create: async ({ data }: Obj) => criar("estudoArquivo", t.arquivos, data, (r) => r.estudoId === data.estudoId && r.chave === data.chave),
    },
    estudoTarefa: {
      findMany: async ({ where }: Obj) => achar(t.tarefas, where),
      create: async ({ data }: Obj) => criar("estudoTarefa", t.tarefas, data),
      updateMany: async ({ where, data }: Obj) => ({ count: mudar("estudoTarefa", t.tarefas, where, data).length }),
    },
    user: {
      findMany: async ({ where }: Obj) => t.users.filter((u) => (where?.id?.in ?? []).includes(u.id)).map((u) => ({ ...u })),
      findUnique: async ({ where }: Obj) => achar(t.users, { id: where.id })[0] ?? null,
      update: async ({ where, data }: Obj) => um("user", t.users, where, data),
    },
    conselhoEstudo: {
      findUnique: async ({ where }: Obj) => achar(t.conselhos, where)[0] ?? null,
      findMany: async ({ where }: Obj) => achar(t.conselhos, where ?? {}),
      create: async ({ data }: Obj) => criar("conselhoEstudo", t.conselhos, data, (r) => r.estudoId === data.estudoId),
      count: async ({ where }: Obj) => achar(t.conselhos, where ?? {}).length,
      update: async ({ where, data }: Obj) => um("conselhoEstudo", t.conselhos, where, data),
    },
    conselhoNo: {
      findUnique: async ({ where }: Obj) => achar(t.nos, where)[0] ?? null,
      findFirst: async ({ where }: Obj) => achar(t.nos, where)[0] ?? null,
      findMany: async ({ where, orderBy }: Obj) => achar(t.nos, where, orderBy),
      create: async ({ data }: Obj) => criar("conselhoNo", t.nos, { opcoes: null, registro: null, encerradaPor: null, ataArquivoId: null, ...data },
        (r) => r.estudoId === data.estudoId && r.ciclo === data.ciclo && r.nivel === data.nivel),
      update: async ({ where, data }: Obj) => um("conselhoNo", t.nos, where, data),
    },
    conselhoFala: {
      create: async ({ data }: Obj) => criar("conselhoFala", t.falas, data),
      findMany: async ({ where, orderBy, take, skip }: Obj) => { const r = achar(t.falas, where, orderBy).slice(skip ?? 0); return take ? r.slice(0, take) : r; },
      deleteMany: async ({ where }: Obj) => { const antes = t.falas.length; t.falas = t.falas.filter((f) => !casa(f, where)); db._t.falas = t.falas; anota("conselhoFala", "deleteMany", { where }); return { count: antes - t.falas.length }; },
    },
    canal: {
      findMany: async ({ where, orderBy, take }: Obj) => { const r = achar(t.canais, where, orderBy); return take ? r.slice(0, take) : r; },
      create: async ({ data }: Obj) => criar("canal", t.canais, data),
      delete: async ({ where }: Obj) => { t.canais = t.canais.filter((c) => c.id !== where.id); db._t.canais = t.canais; return {}; },
      updateMany: async ({ where, data }: Obj) => ({ count: mudar("canal", t.canais, where, data).length }),
    },
    canalMensagem: {
      create: async ({ data }: Obj) => criar("canalMensagem", t.mensagens, data),
      findMany: async ({ where, orderBy }: Obj) => achar(t.mensagens, where, orderBy),
    },
    conversation: { findMany: async ({ where }: Obj) => achar(t.conversas, where) },
    whatsAppLink: { findMany: async ({ where }: Obj) => t.links.filter((l) => (where?.userId?.in ?? []).includes(l.userId)).map((l) => ({ ...l })) },
    whatsAppMessage: { findMany: async ({ where }: Obj) => achar(t.whats, where) },
    conselhoPadrinho: {
      findUnique: async ({ where }: Obj) => achar(t.padrinhos, where.estudoId_userId ?? where)[0] ?? null,
      findMany: async ({ where }: Obj) => achar(t.padrinhos, where ?? {}),
      create: async ({ data }: Obj) => criar("conselhoPadrinho", t.padrinhos, { silenciado: false, ...data }, (r) => r.estudoId === data.estudoId && r.userId === data.userId),
      update: async ({ where, data }: Obj) => um("conselhoPadrinho", t.padrinhos, where.estudoId_userId ?? where, data),
      updateMany: async ({ where, data }: Obj) => ({ count: mudar("conselhoPadrinho", t.padrinhos, where, data).length }),
    },
    zaeonLembrete: {
      createMany: async ({ data }: Obj) => { for (const x of data as Obj[]) criar("zaeonLembrete", t.lembretes, { ativo: true, ...x }); return { count: (data as Obj[]).length }; },
    },
    conselhoContato: {
      findUnique: async ({ where }: Obj) => achar(t.contatos, where)[0] ?? null,
      findFirst: async ({ where, orderBy }: Obj) => achar(t.contatos, where, orderBy)[0] ?? null,
      findMany: async ({ where, orderBy }: Obj) => achar(t.contatos, where ?? {}, orderBy),
      create: async ({ data }: Obj) => criar("conselhoContato", t.contatos, { ...data }, (r) => r.chave === data.chave),
      update: async ({ where, data }: Obj) => um("conselhoContato", t.contatos, where, data),
      updateMany: async ({ where, data }: Obj) => ({ count: mudar("conselhoContato", t.contatos, where, data).length }),
      count: async ({ where }: Obj) => achar(t.contatos, where).length,
    },
  };
  return db as typeof db & ConselhoDb;
}
