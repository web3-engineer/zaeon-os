/** #914: /api/notificacoes — sessão obrigatória, lista montada, e o visto / Limpar no mesmo CanalSino do sino. */
import { describe, it, expect, vi, beforeEach } from "vitest";

const A = "a".repeat(24);
const state: { user: any; sinos: any[]; brutos: any[]; sino: any } = { user: null, sinos: [], brutos: [], sino: { vistoEm: null, limpoAte: null } };

vi.mock("@/lib/canal/server", () => ({
  sessaoUsuario: async () => state.user,
  prisma: {
    canalSino: {
      upsert: async ({ where, create, update }: any) => {
        const r = state.sinos.find((x) => x.userId === where.userId);
        if (r) { Object.assign(r, update); return r; }
        const novo = { ...create }; state.sinos.push(novo); return novo;
      },
    },
  },
}));
vi.mock("@/lib/notificacoes/server", () => ({ carregarNotificacoes: async () => ({ brutos: state.brutos, sino: state.sino }) }));

import { GET, POST } from "./route";

const enviar = (body: unknown) => POST(new Request("http://x", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } }));
const pessoa = { id: "s".repeat(24), nome: "Susan", avatar: null };

beforeEach(() => { state.user = { id: A, name: "G", image: null }; state.sinos = []; state.brutos = []; state.sino = { vistoEm: null, limpoAte: null }; });

describe("GET /api/notificacoes", () => {
  it("sem sessão: 401", async () => {
    state.user = null;
    expect((await GET()).status).toBe(401);
  });
  it("devolve a lista e o número do selo", async () => {
    state.brutos = [
      { origem: "board", id: "b1", direcao: "recebido", status: "pendente", pessoa, titulo: "T", papel: "editor", alvoId: "q" },
      { origem: "amizade", id: "a1", direcao: "recebido", status: "PENDING", pessoa },
    ];
    const r = await GET();
    expect(r.headers.get("Cache-Control")).toBe("no-store");
    const j = await r.json();
    expect(j.contador).toBe(2);
    expect(j.itens.map((n: any) => n.chave).sort()).toEqual(["amizade:a1", "board:b1"]);
  });
});

describe("POST /api/notificacoes", () => {
  it("sem sessão: 401; ação estranha: 400", async () => {
    expect((await enviar({ acao: "apagar" })).status).toBe(400);
    state.user = null;
    expect((await enviar({ acao: "visto" })).status).toBe(401);
  });
  it("visto e limpar gravam no registro do sino da própria pessoa", async () => {
    await enviar({ acao: "visto" });
    expect(state.sinos[0].userId).toBe(A);
    expect(state.sinos[0].vistoEm).toBeInstanceOf(Date);
    expect(state.sinos[0].limpoAte).toBeUndefined();
    const j = await (await enviar({ acao: "limpar" })).json();
    expect(j.sino.limpoAte).toBeTypeOf("number");
  });
});
