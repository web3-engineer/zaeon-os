/**
 * #978 PR 2 (itens 8 e 9) — editar, apagar (para mim / para todos) e reagir a uma mensagem.
 * Quem pode: só quem está na conversa; editar e apagar para todos, só a própria mensagem e dentro do prazo.
 * Nada sai do banco: apagar só marca. Prisma/sessão/Pusher mockados.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { PRAZO_APAGAR_TODOS_MS, PRAZO_EDITAR_MS } from "@/lib/mensagens/acoes";

const A = "a".repeat(24), B = "b".repeat(24), C = "c".repeat(24), CANAL = "d".repeat(24), OUTRO = "e".repeat(24);
const MSG = "1".repeat(24), DE_OUTRA = "2".repeat(24);
const st: any = {};

vi.mock("@/lib/estudo/rota", () => ({ mesmaOrigem: () => st.origemOk }));
vi.mock("@/lib/canal/server", () => ({
  isObjectId: (v: unknown) => typeof v === "string" && /^[a-f0-9]{24}$/i.test(v),
  sessaoUsuario: async () => st.user,
  exigirFlag: () => null,
  agentesDoCanal: async () => [],
  pessoas: async (ids: string[]) => new Map(ids.map((id) => [id, { id, nome: id === A ? "Giulia" : "Martinez", avatar: null }])),
  paraWire: (m: any) => ({
    id: m.id, canalId: m.canalId, autorTipo: m.autorTipo, autorId: m.autorId, texto: m.apagadaEm ? "" : m.texto, mencoes: [],
    createdAt: m.createdAt.toISOString(), autorNome: "x", autorAvatar: null,
    ...(m.apagadaEm ? { apagada: true } : {}), ...(m.editadaEm ? { editada: true } : {}),
    ...(m.reacoes && Object.keys(m.reacoes).length ? { reacoes: Object.entries(m.reacoes).map(([emoji, quem]) => ({ emoji, quem })) } : {}),
  }),
  comRespostas: async (_r: unknown, wires: unknown[]) => wires,
  prisma: {
    canal: { findUnique: async ({ where }: any) => (where.id === st.canal?.id ? st.canal : null) },
    // #998 PR 2 (item 15): a reação grava só a de quem tocou ($pull/$addToSet) — aplicado aqui como o banco faria
    $runCommandRaw: async (cmd: any) => {
      for (const { q, u } of cmd.updates) {
        const m = st.msgs.find((x: any) => x.id === q._id.$oid);
        if (!m || ("reacoes" in q && m.reacoes != null)) continue;
        if (u.$set) Object.assign(m, structuredClone(u.$set));
        for (const [k, quem] of Object.entries(u.$pull ?? {})) { const e = k.slice(8); if (m.reacoes[e]) m.reacoes[e] = m.reacoes[e].filter((x: string) => x !== quem); }
        for (const [k, quem] of Object.entries(u.$addToSet ?? {})) { const e = k.slice(8); m.reacoes[e] = [...new Set([...(m.reacoes[e] ?? []), quem])]; }
        for (const k of Object.keys(m.reacoes)) if (!m.reacoes[k].length) delete m.reacoes[k]; // a leitura ignora as vazias
      }
      return { ok: 1 };
    },
    canalMensagem: {
      findUnique: async ({ where }: any) => st.msgs.find((m: any) => m.id === where.id) ?? null,
      findFirst: async ({ where }: any) => st.msgs.find((m: any) => m.id === where.id && m.canalId === where.canalId) ?? null,
      update: async ({ where, data }: any) => {
        st.updates.push({ id: where.id, data });
        const m = st.msgs.find((x: any) => x.id === where.id);
        for (const [k, v] of Object.entries(data)) {
          if (v && typeof v === "object" && "push" in (v as any)) m[k] = [...(m[k] ?? []), (v as any).push];
          else m[k] = v;
        }
        return m;
      },
    },
  },
}));
vi.mock("@/lib/canal/realtime", async () => {
  const real = await vi.importActual<typeof import("@/lib/canal/realtime")>("@/lib/canal/realtime");
  return { ...real, publicarPusher: async (c: string, ev: string, p: unknown) => { st.publicados.push([c, ev, p]); } };
});

import { PATCH, DELETE } from "./route";
import { POST as REAGIR } from "./reacao/route";

const params = (mid = MSG) => ({ params: { id: CANAL, mid } });
const editar = (texto: unknown, mid = MSG) => PATCH(new Request("http://x", { method: "PATCH", body: JSON.stringify({ texto }) }), params(mid));
const apagar = (para: string, mid = MSG) => DELETE(new Request(`http://x?para=${para}`, { method: "DELETE" }), params(mid));
const reagir = (emoji: unknown, mid = MSG) => REAGIR(new Request("http://x", { method: "POST", body: JSON.stringify({ emoji }) }), params(mid));
const user = (id: string) => ({ id, name: "N", image: null, email: "e@x", role: null });
const ha = (ms: number) => new Date(Date.now() - ms);

beforeEach(() => {
  Object.assign(st, {
    origemOk: true, user: user(A), updates: [], publicados: [],
    canal: { id: CANAL, ownerId: A, titulo: "t", acesso: "privado", membros: [B], agentes: [] },
    msgs: [
      { id: MSG, canalId: CANAL, autorTipo: "humano", autorId: A, texto: "oi", createdAt: ha(60_000), apagadaPara: [], mencoes: [] },
      { id: DE_OUTRA, canalId: OUTRO, autorTipo: "humano", autorId: A, texto: "de outra", createdAt: ha(60_000), apagadaPara: [], mencoes: [] },
    ],
  });
});

describe("PATCH — editar (item 9)", () => {
  it("edita a minha, marca editadaEm e manda ao vivo (mensagem-mudou)", async () => {
    const r = await editar("  olá  ");
    expect(r.status).toBe(200);
    expect(st.updates[0].data.texto).toBe("olá");
    expect(st.updates[0].data.editadaEm).toBeInstanceOf(Date);
    expect((await r.json()).mensagem).toMatchObject({ id: MSG, texto: "olá", editada: true });
    expect(st.publicados[0][1]).toBe("mensagem-mudou");
  });
  it("a de outra pessoa, passada de 15 min ou vazia: recusa e não grava", async () => {
    st.user = user(B);
    expect((await editar("x")).status).toBe(403);
    st.user = user(A); st.msgs[0].createdAt = ha(PRAZO_EDITAR_MS + 1000);
    expect((await editar("x")).status).toBe(403);
    st.msgs[0].createdAt = ha(1000);
    expect((await editar("   ")).status).toBe(400);
    expect(st.updates).toHaveLength(0);
  });
  it("mesmo texto: não grava nem marca 'editada'", async () => {
    const r = await editar("oi");
    expect(r.status).toBe(200);
    expect(st.updates).toHaveLength(0);
  });
});

describe("DELETE — apagar (item 9)", () => {
  it("para mim: qualquer mensagem, só some para quem apagou (nada sai do banco, nada vai ao vivo)", async () => {
    st.user = user(B);
    const r = await apagar("mim");
    expect(r.status).toBe(200);
    expect(st.updates[0].data).toEqual({ apagadaPara: { push: B } });
    expect(st.publicados).toHaveLength(0);
    // depois de apagar para mim, a mensagem não existe mais para mim
    expect((await reagir("👍")).status).toBe(404);
  });
  it("para todos: a minha, até 24 h — marca apagadaEm e manda ao vivo", async () => {
    const r = await apagar("todos");
    expect(r.status).toBe(200);
    expect(st.updates[0].data.apagadaEm).toBeInstanceOf(Date);
    expect((await r.json()).mensagem).toMatchObject({ apagada: true, texto: "" });
    expect(st.publicados[0][1]).toBe("mensagem-mudou");
  });
  it("para todos: a de outra pessoa ou passada de 24 h é recusada", async () => {
    st.user = user(B);
    expect((await apagar("todos")).status).toBe(403);
    st.user = user(A); st.msgs[0].createdAt = ha(PRAZO_APAGAR_TODOS_MS + 1000);
    expect((await apagar("todos")).status).toBe(403);
    expect(st.updates).toHaveLength(0);
  });
  it("sem dizer para quem: 400", async () => {
    expect((await apagar("ninguem")).status).toBe(400);
  });
});

describe("POST reacao (item 8)", () => {
  it("reage, troca e tira — uma por pessoa", async () => {
    st.user = user(B);
    expect((await (await reagir("👍")).json()).mensagem.reacoes).toEqual([{ emoji: "👍", quem: [B] }]);
    expect((await (await reagir("❤️")).json()).mensagem.reacoes).toEqual([{ emoji: "❤️", quem: [B] }]);
    expect((await (await reagir("❤️")).json()).mensagem.reacoes).toBeUndefined();
    expect(st.publicados.every(([, ev]: any) => ev === "mensagem-mudou")).toBe(true);
  });
  it("#998 PR 2 (item 15) · com `ligar`, repetir não inverte: tirar duas vezes continua tirada; a de outra pessoa fica", async () => {
    const pedir = (ligar: boolean) => REAGIR(new Request("http://x", { method: "POST", body: JSON.stringify({ emoji: "👍", ligar }) }), params());
    st.user = user(A); await pedir(true);
    st.user = user(B);
    await Promise.all([pedir(true), pedir(true)]);
    expect(st.msgs[0].reacoes["👍"]).toEqual([A, B]);
    await Promise.all([pedir(false), pedir(false)]);
    expect(st.msgs[0].reacoes["👍"]).toEqual([A]);
  });
  it("#981 · figurinha dos agentes: aceita o código da lista (sem os dois-pontos)", async () => {
    st.user = user(B);
    expect((await (await reagir("zaeon-brava")).json()).mensagem.reacoes).toEqual([{ emoji: "zaeon-brava", quem: [B] }]);
    expect((await reagir(":aura-adorei:")).status).toBe(400);
    expect((await reagir("aura-xyz")).status).toBe(400);
  });
  it("emoji fora da lista ou mensagem apagada: 400", async () => {
    expect((await reagir("🐍")).status).toBe(400);
    st.msgs[0].apagadaEm = new Date();
    expect((await reagir("👍")).status).toBe(400);
  });
});

describe("quem pode (IDOR)", () => {
  it("fora da conversa: 404; mensagem de OUTRA conversa: 404; outro site: 403; anônimo: 401", async () => {
    st.user = user(C);
    expect((await reagir("👍")).status).toBe(404);
    expect((await apagar("mim")).status).toBe(404);
    st.user = user(A);
    expect((await editar("x", DE_OUTRA)).status).toBe(404);
    expect((await reagir("👍", "nope")).status).toBe(404);
    st.origemOk = false;
    expect((await editar("x")).status).toBe(403);
    st.origemOk = true; st.user = null;
    expect((await apagar("mim")).status).toBe(401);
    expect(st.updates).toHaveLength(0);
  });
});
