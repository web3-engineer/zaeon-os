/** POST /api/mercado/checkout — flag, sessão, validação e o mapa de erros. */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const m = vi.hoisted(() => ({ uid: "a".repeat(24) as string | null, r: null as any, tesouro: "T" as string | null, chamadas: [] as any[] }));
vi.mock("@/src/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/src/lib/ratelimit", () => ({ guard: async () => ({ ok: true }) }));
vi.mock("@/lib/studio/auth", () => ({ studioUid: async () => m.uid }));
vi.mock("@/lib/mercado/rede", () => ({ depsCheckoutReais: async () => ({ tesouro: m.tesouro }) }));
vi.mock("@/lib/mercado/compra", () => ({ abrirCheckout: async (_db: any, e: any) => { m.chamadas.push(e); return m.r; } }));

import { POST } from "./route";
const post = (b: unknown) => POST(new Request("http://x", { method: "POST", body: JSON.stringify(b) }));
const ligar = () => { vi.stubEnv("MARKETPLACE_DEVNET", "1"); vi.stubEnv("QUEST_PROVA", "1"); vi.stubEnv("PUBLICAR_VERIFICADO", "1"); vi.stubEnv("MENSAGENS", "1"); };
beforeEach(() => { ligar(); m.uid = "a".repeat(24); m.tesouro = "T"; m.chamadas = []; });
afterEach(() => vi.unstubAllEnvs());

describe("POST /api/mercado/checkout", () => {
  it("desligado → 404; anônimo → 401; dados ruins → 400; sem tesouro → 503", async () => {
    vi.stubEnv("MARKETPLACE_DEVNET", "0");
    expect((await post({ slug: "a", carteira: "zaeon" })).status).toBe(404);
    ligar(); m.uid = null;
    expect((await post({ slug: "a", carteira: "zaeon" })).status).toBe(401);
    m.uid = "a".repeat(24);
    expect((await post({ slug: "A B", carteira: "zaeon" })).status).toBe(400);
    expect((await post({ slug: "a", carteira: "banco" })).status).toBe(400);
    m.tesouro = null;
    expect((await post({ slug: "a", carteira: "zaeon" })).status).toBe(503);
  });
  it("ok → 201 com o checkout; a Phantom manda o endereço; o userId é da sessão", async () => {
    m.r = { ok: true, compraId: "k", usd: 10, sol: 0.125, lamports: "125000000", expiraEm: "x", mensagem: "M" };
    const r = await post({ slug: "contas", carteira: "externa", endereco: "E", userId: "b".repeat(24) });
    expect(r.status).toBe(201);
    expect(await r.json()).toEqual({ compraId: "k", usd: 10, sol: 0.125, lamports: "125000000", expiraEm: "x", mensagem: "M" });
    expect(m.chamadas[0]).toMatchObject({ userId: "a".repeat(24), slug: "contas", carteira: "externa", enderecoExterno: "E" });
  });
  it.each([["sem_cotacao", 503], ["ja_comprado", 409], ["proprio", 409], ["nao_existe", 404], ["endereco_invalido", 400]])("%s → %i", async (code, status) => {
    m.r = { ok: false, code };
    const r = await post({ slug: "contas", carteira: "zaeon" });
    expect(r.status).toBe(status);
    expect((await r.json()).code).toBe(code);
  });
  describe("estudo", () => {
    const ligarEstudo = () => { vi.stubEnv("ESTUDO_CURSO", "1"); vi.stubEnv("ESTUDO_ARTEFATO", "1"); };
    it("{ estudo } com a flag ligada → 201 e vai como estudoSlug", async () => {
      ligarEstudo();
      m.r = { ok: true, compraId: "k", usd: 9, sol: 0.1, lamports: "1", expiraEm: "x" };
      const r = await post({ estudo: "estudo-de-contas", carteira: "zaeon" });
      expect(r.status).toBe(201);
      expect(m.chamadas[0]).toMatchObject({ userId: "a".repeat(24), estudoSlug: "estudo-de-contas", carteira: "zaeon" });
    });
    it("flag do estudo desligada → 404; junto com slug/item → 400", async () => {
      expect((await post({ estudo: "estudo-de-contas", carteira: "zaeon" })).status).toBe(404);
      ligarEstudo();
      expect((await post({ estudo: "a", slug: "b", carteira: "zaeon" })).status).toBe(400);
      expect((await post({ estudo: "a", item: "b", carteira: "zaeon" })).status).toBe(400);
      expect((await post({ slug: "a", item: "b", carteira: "zaeon" })).status).toBe(400);
      expect((await post({ estudo: "A B", carteira: "zaeon" })).status).toBe(400);
    });
  });
});
