/**
 * #1026 PR 2 — as rotas: remover do grupo (18) e o PDF em pedaços (19). Prisma/sessão/Pusher/GridFS de mentira.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const A = "a".repeat(24), B = "b".repeat(24), C = "c".repeat(24), D = "9".repeat(24), GRUPO = "d".repeat(24), DM = "e".repeat(24), TURMA = "f".repeat(24);
const M1 = "1".repeat(24), ANX = "5".repeat(24);
const NOMES: Record<string, string> = { [A]: "Giulia", [B]: "Duda", [C]: "Ana", [D]: "Zé" };
const st: any = {};
const canal = (id: string) => st.canais.find((c: any) => c.id === id) ?? null;

vi.mock("@/lib/estudo/rota", () => ({ mesmaOrigem: () => st.origemOk }));
vi.mock("@/lib/mensagens/flags", () => ({ exigirMensagens: () => null }));
vi.mock("@/lib/canal/server", () => {
  const prisma = {
    canal: {
      findUnique: async ({ where }: any) => { const c = canal(where.id); return c ? structuredClone(c) : null; },
      findMany: async ({ where }: any) => st.canais.filter((c: any) => where.id ? where.id.in.includes(c.id) : where.OR.some((o: any) =>
        typeof o.ownerId === "string" ? c.ownerId === o.ownerId && o.dmCom.in.includes(c.dmCom) : o.ownerId.in.includes(c.ownerId) && c.dmCom === o.dmCom)),
      updateMany: async ({ where, data }: any) => {
        const c = canal(where.id);
        if (!c || (where.ownerId && c.ownerId !== where.ownerId) || (where.membros && JSON.stringify(c.membros) !== JSON.stringify(where.membros.equals))) return { count: 0 };
        Object.assign(c, data); return { count: 1 };
      },
    },
    canalLeitura: {
      upsert: async ({ where, create, update }: any) => { const k = where.canalId_userId, l = st.leituras.find((x: any) => x.canalId === k.canalId && x.userId === k.userId); if (l) Object.assign(l, update); else st.leituras.push({ ...create }); },
      updateMany: async ({ where, data }: any) => { const ls = st.leituras.filter((l: any) => l.canalId === where.canalId && where.userId.in.includes(l.userId)); ls.forEach((l: any) => Object.assign(l, data)); return { count: ls.length }; },
      findMany: async ({ where }: any) => st.leituras.filter((l: any) => l.userId === where.userId && l.removidoEm && !where.canalId.notIn.includes(l.canalId)),
    },
    canalMensagem: {
      findFirst: async ({ where }: any) => st.msgs.find((m: any) => m.id === where.id && m.canalId === where.canalId) ?? null,
      findMany: async ({ where }: any) => st.msgs.filter((m: any) => m.canalId === where.canalId && (!where.autorTipo || m.autorTipo === where.autorTipo)).reverse(),
      create: async ({ data }: any) => { const r = { id: "8".repeat(24), createdAt: new Date(), ...data }; st.msgs.push(r); return r; },
    },
  };
  return {
    prisma,
    isObjectId: (v: unknown) => typeof v === "string" && /^[a-f0-9]{24}$/i.test(v),
    sessaoUsuario: async () => st.user,
    exigirFlag: () => null,
    agentesDoCanal: async () => [{ agentKey: "aura", nome: "Aura" }],
    pessoas: async (ids: string[]) => new Map(ids.map((id) => [id, { id, nome: NOMES[id], avatar: null }])),
  };
});
vi.mock("@/lib/canal/atomico", async () => ({
  ...(await vi.importActual<any>("@/lib/canal/atomico")),
  entrarComoMembro: async (_db: unknown, id: string, u: string) => { const c = canal(id); if (c.membros.includes(u)) return "ja-estava"; c.membros.push(u); return "entrou"; },
  sairComoMembro: async (_db: unknown, id: string, u: string) => { const c = canal(id); if (!c.membros.includes(u)) return "nao-estava"; c.membros = c.membros.filter((x: string) => x !== u); return "saiu"; },
}));
vi.mock("@/lib/canal/realtime", async () => ({ ...(await vi.importActual<any>("@/lib/canal/realtime")), publicarPusher: async (c: string, ev: string, p: unknown) => { st.publicados.push([c, ev, p]); } }));
vi.mock("@/lib/mensagens/aoVivo.server", () => ({ avisarQueChegou: async (c: any) => { st.avisados.push(c.membros); } }));
vi.mock("@/lib/mensagens/anexosServidor", async () => ({
  ...(await vi.importActual<any>("@/lib/mensagens/anexosServidor")),
  guardarAnexo: async (bytes: Uint8Array, meta: any) => { st.guardados.push(meta); return { id: ANX, nome: meta.nome, bytes: bytes.byteLength }; },
  abrirAnexo: async (_id: string, _c: string, range: string | null) => ({ info: { id: ANX, nome: "a.pdf", bytes: st.total }, tipo: st.tipo, corpo: new Blob(["x"]).stream(), faixa: lerFaixa(range, st.total) }),
}));

import { lerFaixa } from "@/lib/mensagens/lerAnexo";
import { removidosDe } from "@/lib/mensagens/removido";
import { GET as ABRIR } from "./anexo/[aid]/route";
import { POST as FECHAR } from "../../mensagens/removido/route";
import { PATCH as GRUPO_PATCH } from "../../mensagens/grupo/[id]/route";

const user = (id: string) => ({ id, name: NOMES[id], image: null, email: "e@x", role: null });
const pedido = (corpo: unknown, method = "POST") => new Request("http://x", { method, body: JSON.stringify(corpo) });
const ctx = (id = GRUPO) => ({ params: { id } });

beforeEach(() => {
  Object.assign(st, {
    origemOk: true, user: user(A), publicados: [], guardados: [], avisados: [], total: 4_000_000, tipo: "application/pdf",
    canais: [
      { id: GRUPO, ownerId: A, titulo: "Bio", acesso: "turma", membros: [B, C], agentes: ["aura"], fixadaId: null, fixadaPor: null },
      { id: DM, ownerId: D, titulo: "dm", acesso: "privado", membros: [], agentes: [], dmCom: A },
      { id: TURMA, ownerId: A, titulo: "Turma", acesso: "turma", membros: [B], agentes: [], salaColetivaId: M1 },
    ],
    msgs: [], leituras: [],
  });
});

describe("item 18 · remover uma pessoa do grupo", () => {
  const mudar = (corpo: unknown, id = GRUPO) => GRUPO_PATCH(pedido(corpo, "PATCH"), ctx(id));
  it("sai do grupo; os outros veem quem removeu; quem saiu é avisado na hora", async () => {
    const j = await (await mudar({ remover: C })).json();
    expect(j.pessoas.map((p: any) => p.nome)).toEqual(["Giulia", "Duda"]);
    expect(st.msgs.at(-1)).toMatchObject({ autorTipo: "sistema", texto: "Giulia removeu Ana" });
    expect(st.publicados).toContainEqual([GRUPO, "membro-removido", { userId: C, por: "Giulia" }]);
    expect(st.avisados).toEqual([[B, C]]); // a lista de antes: quem saiu também
    await mudar({ remover: C }); // toque duplo
    expect(st.msgs).toHaveLength(1);
  });
  it("o aviso espera quem estava com a Zaeon fechada, até ela fechar", async () => {
    await mudar({ remover: C });
    expect(await removidosDe(C, [])).toEqual([{ canalId: GRUPO, titulo: "Bio", por: "Giulia" }]);
    expect(await removidosDe(C, [GRUPO])).toEqual([]); // já voltou
    expect(await removidosDe(B, [])).toEqual([]);
    st.user = user(B);
    await FECHAR(pedido({ canalId: GRUPO })); // outra pessoa não fecha o aviso dela
    expect(await removidosDe(C, [])).toHaveLength(1);
    st.user = user(C);
    expect((await FECHAR(pedido({ canalId: GRUPO }))).status).toBe(200);
    expect(await removidosDe(C, [])).toEqual([]);
    expect((await FECHAR(pedido({ canalId: "x" }))).status).toBe(400);
    st.origemOk = false;
    expect((await FECHAR(pedido({ canalId: GRUPO }))).status).toBe(403);
  });
  it("só quem criou; não a si mesma, nem na turma de um estudo, nem quem é de fora", async () => {
    expect((await mudar({ remover: A })).status).toBe(400);
    expect((await mudar({ remover: "x" })).status).toBe(400);
    expect((await mudar({ remover: B }, TURMA)).status).toBe(400);
    expect((await mudar({ remover: D }, DM)).status).toBe(404);
    st.user = user(B);
    expect((await mudar({ remover: C })).status).toBe(403);
    st.user = user(D);
    expect((await mudar({ remover: C })).status).toBe(404);
    expect(canal(GRUPO).membros).toEqual([B, C]);
    expect(st.msgs).toEqual([]);
  });
});

describe("item 19 · o PDF em pedaços", () => {
  const abrir = (range?: string, q = "") => ABRIR(new Request(`http://x/${q}`, range ? { headers: { range } } : undefined), { params: { id: GRUPO, aid: ANX } });
  it("o grande diz que atende trechos e manda só o pedido", async () => {
    const r = await abrir();
    expect([r.status, r.headers.get("accept-ranges"), r.headers.get("cache-control"), r.headers.get("content-length")]).toEqual([200, "bytes", "private, no-store", "4000000"]);
    const t = await abrir("bytes=3900000-");
    expect([t.status, t.headers.get("content-range"), t.headers.get("content-length")]).toEqual([206, "bytes 3900000-3999999/4000000", "100000"]);
    const f = await abrir("bytes=5000000-");
    expect([f.status, f.headers.get("content-range")]).toEqual([416, "bytes */4000000"]);
  });
  it("o pequeno, o que baixa e a foto continuam guardados no navegador; de fora: 404", async () => {
    const guardado = async (q = "") => { const r = await abrir(undefined, q); return [r.headers.get("accept-ranges"), r.headers.get("cache-control")]; };
    expect(await guardado("?baixar=1")).toEqual([null, "private, max-age=3600"]);
    st.tipo = "image/jpeg"; expect(await guardado()).toEqual([null, "private, max-age=3600"]);
    st.tipo = "application/pdf"; st.total = 1000; expect(await guardado()).toEqual([null, "private, max-age=3600"]);
    st.user = user(D);
    expect((await abrir("bytes=0-1")).status).toBe(404);
  });
});
