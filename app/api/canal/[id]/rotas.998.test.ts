/**
 * #998 PR 1 — no servidor: as mensagens antigas e a busca na conversa toda (item 2), encaminhar com o PDF (item 3) e
 * o que não se edita (item 4). O "banco" aqui aplica os filtros de verdade (data, id, "apagada para mim").
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const A = "a".repeat(24), B = "b".repeat(24), C = "c".repeat(24), CANAL = "d".repeat(24), DM = "e".repeat(24), ANX = "5".repeat(24);
const st: any = {};
const idDe = (n: number) => n.toString(16).padStart(24, "0");

const valor = (x: any) => (x instanceof Date ? x.getTime() : x);
const casa = (m: any, w: any): boolean => Object.entries(w ?? {}).every(([k, v]: [string, any]) => {
  if (k === "AND") return v.every((x: any) => casa(m, x));
  if (k === "OR") return v.some((x: any) => casa(m, x));
  if (v && typeof v === "object" && !(v instanceof Date)) return Object.entries(v).every(([op, y]) => {
    const a = valor(m[k]), b = valor(y);
    if (op === "in") return (y as any[]).includes(m[k]);
    return op === "lt" ? a < b : op === "lte" ? a <= b : op === "gt" ? a > b : op === "gte" ? a >= b : (() => { throw new Error(op); })();
  });
  return valor(m[k]) === valor(v);
});

vi.mock("@/lib/estudo/rota", () => ({ mesmaOrigem: () => true }));
vi.mock("@/lib/canal/server", () => ({
  isObjectId: (v: unknown) => typeof v === "string" && /^[a-f0-9]{24}$/i.test(v),
  sessaoUsuario: async () => st.user,
  exigirFlag: () => null,
  agentesDoCanal: async () => [],
  agentesPublicos: (l: any[]) => l,
  pessoas: async (ids: string[]) => new Map(ids.map((id) => [id, { id, nome: "x", avatar: null }])),
  paraWire: (m: any) => ({ id: m.id, canalId: m.canalId, autorTipo: m.autorTipo, autorId: m.autorId, texto: m.texto, mencoes: [], createdAt: m.createdAt.toISOString() }),
  comRespostas: async (_r: unknown, w: unknown[]) => w,
  prisma: {
    canal: { findUnique: async ({ where }: any) => st.canais.find((c: any) => c.id === where.id) ?? null, updateMany: async () => ({ count: 1 }) },
    canalLeitura: { findUnique: async () => (st.apagadaAte ? { apagadaAte: st.apagadaAte } : null) },
    canalMensagem: {
      findFirst: async ({ where }: any) => st.msgs.find((m: any) => casa(m, where)) ?? null,
      count: async ({ where }: any) => st.msgs.filter((m: any) => casa(m, where)).length,
      findMany: async ({ where, take }: any) => st.msgs.filter((m: any) => casa(m, where))
        .sort((x: any, y: any) => +y.createdAt - +x.createdAt || (y.id < x.id ? -1 : 1)).slice(0, take),
      create: async ({ data }: any) => { const r = { id: idDe(9999), createdAt: new Date(), ...data }; st.criadas.push(r); return r; },
      update: async ({ where, data }: any) => ({ ...st.msgs.find((m: any) => m.id === where.id), ...data }),
    },
  },
}));
vi.mock("@/lib/canal/atomico", () => ({ atualizarAgentes: async () => null }));
vi.mock("@/lib/canal/realtime", async () => ({ ...(await vi.importActual<any>("@/lib/canal/realtime")), publicarPusher: async () => undefined }));
vi.mock("@/lib/mensagens/aoVivo.server", () => ({ avisarQueChegou: async () => undefined }));
vi.mock("@/lib/canal/queue", () => ({ dispararTurnos: async (j: any[]) => j.map(() => "inline"), depsReais: {} }));
vi.mock("@/lib/mensagens/anexosServidor", () => ({
  meusAnexos: async () => [],
  liberarAnexos: async (ids: string[], de: string, para: string) => { st.liberados.push({ ids, de, para }); return ids.map((id) => ({ id, nome: "Resumo.pdf", bytes: 10, paginas: 1 })); },
}));

import { GET as ABRIR } from "./route";
import { GET as ANTIGAS } from "./antigas/route";
import { GET as BUSCAR } from "./buscar/route";
import { POST } from "./mensagem/route";
import { PATCH } from "./mensagem/[mid]/route";

const user = (id: string) => ({ id, name: "Giulia", image: null, email: "e@x", role: null });
const base = Date.now() - 3_600_000;
const msg = (n: number, extra: any = {}) => ({ id: idDe(n), canalId: CANAL, autorTipo: "humano", autorId: B, texto: `m${n}`, mencoes: [], createdAt: new Date(base + n * 1000), apagadaPara: [], ...extra });
const ctx = (id = CANAL) => ({ params: { id } });
const antigas = (q: Record<string, string>, id = CANAL) => ANTIGAS(new Request(`http://x?${new URLSearchParams(q)}`), ctx(id));
const nums = (j: any) => j.mensagens.map((m: any) => Number(m.texto.slice(1)));

beforeEach(() => {
  Object.assign(st, {
    user: user(A), apagadaAte: null, criadas: [], liberados: [],
    canais: [
      { id: CANAL, ownerId: A, titulo: "Turma", acesso: "privado", membros: [B], agentes: [] },
      { id: DM, ownerId: A, titulo: "dm", acesso: "privado", membros: [], agentes: [], dmCom: B },
    ],
    msgs: Array.from({ length: 150 }, (_, i) => msg(i + 1)),
  });
});

describe("#998 · item 2: as mensagens antigas", () => {
  it("abre nas 60 últimas e, página a página, chega à primeira sem repetir nem pular", async () => {
    let j = await (await ABRIR(new Request("http://x"), ctx())).json();
    expect(nums(j)[0]).toBe(91);
    const vistas = [...nums(j)];
    const tamanhos: number[] = [];
    while (j.antigas) { j = await (await antigas({ antes: j.antigas })).json(); tamanhos.push(j.mensagens.length); vistas.unshift(...nums(j)); }
    expect(tamanhos).toEqual([60, 30]);
    expect(vistas).toEqual(Array.from({ length: 150 }, (_, i) => i + 1));
  });
  it("mensagens no mesmo milésimo não somem na virada da página", async () => {
    st.msgs = Array.from({ length: 100 }, (_, i) => msg(i + 1, { createdAt: new Date(base) }));
    const j = await (await ABRIR(new Request("http://x"), ctx())).json();
    const k = await (await antigas({ antes: j.antigas })).json();
    expect(new Set([...nums(j), ...nums(k)]).size).toBe(100);
  });
  it("conversa curta: não há antigas", async () => {
    st.msgs = st.msgs.slice(0, 20);
    expect((await (await ABRIR(new Request("http://x"), ctx())).json()).antigas).toBeNull();
  });
  it("`ate` traz tudo até a mensagem pedida (com uma folga acima dela)", async () => {
    st.msgs = Array.from({ length: 300 }, (_, i) => msg(i + 1));
    const cursor = (await (await ABRIR(new Request("http://x"), ctx())).json()).antigas;
    const n = nums(await (await antigas({ antes: cursor, ate: idDe(50) })).json());
    expect(n[0]).toBe(30);
    expect(n.at(-1)).toBe(240);
  });
  it("apagada para mim não vem; antes do 'apagar conversa' também não; `ate` nelas: 404", async () => {
    st.msgs[9].apagadaPara = [A];
    st.apagadaAte = new Date(base + 5_500);
    const j = await (await antigas({ antes: new Date(base + 20_000).toISOString() })).json();
    expect(nums(j)).toEqual([6, 7, 8, 9, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
    expect(j.antigas).toBeNull();
    const antes = new Date(base + 20_000).toISOString();
    expect((await antigas({ antes, ate: idDe(10) })).status).toBe(404);
    expect((await antigas({ antes, ate: idDe(3) })).status).toBe(404);
  });
  it("sem cursor: 400; quem não é da conversa não lê nem busca: 404", async () => {
    expect((await antigas({})).status).toBe(400);
    st.user = user(C);
    expect((await antigas({ antes: new Date().toISOString() })).status).toBe(404);
    expect((await BUSCAR(new Request("http://x?q=m1"), ctx())).status).toBe(404);
  });
  it("a busca acha na conversa toda, sem acento, da mais antiga para a mais nova — e só o que eu vejo", async () => {
    st.msgs[2].texto = "Prova de Física"; st.msgs[140].texto = "a FISICA de amanhã";
    st.msgs[4].texto = "física"; st.msgs[4].apagadaPara = [A];
    st.msgs[5].texto = "física"; st.msgs[5].apagadaEm = new Date();
    const j = await (await BUSCAR(new Request("http://x?q=fisica"), ctx())).json();
    expect(j.ids).toEqual([idDe(3), idDe(141)]);
    expect((await (await BUSCAR(new Request("http://x?q=%20"), ctx())).json()).ids).toEqual([]);
  });
});

describe("#998 · item 3: encaminhar leva o PDF", () => {
  const anexos = [{ id: ANX, nome: "Resumo.pdf", bytes: 10, paginas: 1 }];
  const mandar = (corpo: unknown) => POST(new Request("http://x", { method: "POST", body: JSON.stringify(corpo) }), ctx(DM));
  const encaminhar = { canalId: CANAL, mensagemId: idDe(1) };
  beforeEach(() => { st.msgs[0].anexos = anexos; });
  it("o PDF é liberado na outra conversa e vai na mensagem (sem legenda, o texto é o nome)", async () => {
    const r = await mandar({ texto: "", encaminhar });
    expect(r.status).toBe(201);
    expect(st.liberados).toEqual([{ ids: [ANX], de: CANAL, para: DM }]);
    expect(st.criadas[0]).toMatchObject({ canalId: DM, texto: "📎 Resumo.pdf", anexos });
  });
  it("quem não lê a conversa de origem, ou a mensagem apagada: 404 e nada é liberado nem enviado", async () => {
    st.canais[0] = { ...st.canais[0], ownerId: C, membros: [B] };
    expect((await mandar({ texto: "", encaminhar })).status).toBe(404);
    st.canais[0].ownerId = A;
    st.msgs[0].apagadaEm = new Date();
    expect((await mandar({ texto: "", encaminhar })).status).toBe(404);
    st.msgs[0].apagadaEm = null; st.apagadaAte = new Date();
    expect((await mandar({ texto: "", encaminhar })).status).toBe(404);
    expect(st.liberados).toEqual([]);
    expect(st.criadas).toEqual([]);
  });
});

describe("#998 · item 4: o que não se edita", () => {
  const editar = (extra: any) => {
    st.msgs = [msg(1, { autorId: A, createdAt: new Date(), ...extra })];
    return PATCH(new Request("http://x", { method: "PATCH", body: JSON.stringify({ texto: "novo" }) }), { params: { id: CANAL, mid: idDe(1) } });
  };
  const anexos = [{ id: ANX, nome: "Resumo.pdf", bytes: 10, paginas: 1 }];
  it("a enquete e o PDF sem legenda são recusados; o PDF com legenda e o texto passam", async () => {
    expect((await editar({ enquete: { pergunta: "x", opcoes: ["a", "b"], votos: {} } })).status).toBe(400);
    expect((await editar({ texto: "📎 Resumo.pdf", anexos })).status).toBe(403);
    expect((await editar({ texto: "olha isso", anexos })).status).toBe(200);
    expect((await editar({ texto: "oi" })).status).toBe(200);
  });
});
