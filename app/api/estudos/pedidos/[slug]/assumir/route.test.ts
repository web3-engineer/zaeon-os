/** P4 · POST /api/estudos/pedidos/[slug]/assumir */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const m = vi.hoisted(() => ({ user: { id: "a".repeat(24) } as any, r: null as any, elegivel: true, chamadas: [] as any[] }));
vi.mock("@/lib/canal/server", () => ({ sessaoUsuario: async () => m.user, prisma: {} }));
vi.mock("@/src/lib/ratelimit", () => ({ guard: async () => ({ ok: true }) }));
vi.mock("@/lib/pedidos/server", () => ({ assumir: async (_db: any, slug: string, userId: string, eleg: any) => { m.chamadas.push({ slug, userId, eleg: await eleg("solana-basico") }); return m.r; } }));
vi.mock("@/lib/publicacao/server", () => ({ modulosDaTrilha: () => [{ id: "mod:0", titulo: "A" }] }));
vi.mock("@/lib/quest/server", () => ({ aprovadosDe: async () => new Set(m.elegivel ? ["mod:0"] : []) }));

import { POST } from "./route";
const post = (slug: string) => POST(new Request("http://x", { method: "POST" }), { params: { slug } });
const liga = () => { vi.stubEnv("PUBLICAR_VERIFICADO", "1"); vi.stubEnv("MENSAGENS", "1"); vi.stubEnv("QUEST_PROVA", "1"); vi.stubEnv("PEDIDOS_ESTUDO", "1"); };
beforeEach(() => { liga(); m.user = { id: "a".repeat(24) }; m.chamadas = []; m.elegivel = true; });
afterEach(() => vi.unstubAllEnvs());

describe("assumir", () => {
  it("flag desligada → 404; anônimo → 401; slug inválido → 404", async () => {
    vi.stubEnv("PUBLICAR_VERIFICADO", "0");
    expect((await post("solana-zero")).status).toBe(404);
    liga(); m.user = null;
    expect((await post("solana-zero")).status).toBe(401);
    m.user = { id: "a".repeat(24) };
    expect((await post("../x")).status).toBe(404);
  });
  it("ok → 200 com o prazo; a elegibilidade é calculada pela trilha concluída da sessão", async () => {
    m.r = { ok: true, assumidoAte: new Date("2026-12-12T12:00:00Z") };
    const j = await (await post("solana-zero")).json();
    expect(j).toEqual({ assumidoAte: "2026-12-12T12:00:00.000Z" });
    expect(m.chamadas[0]).toEqual({ slug: "solana-zero", userId: "a".repeat(24), eleg: true });
  });
  it.each([["nao_elegivel", 403], ["sem_trilha", 403], ["ja_assumido", 409], ["fechado", 409], ["nao_existe", 404]])("%s → %i", async (code, status) => {
    m.r = { ok: false, code };
    expect((await post("solana-zero")).status).toBe(status);
  });
});
