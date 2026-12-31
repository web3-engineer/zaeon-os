import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  entrar: vi.fn(), link: vi.fn(), entrarPela: vi.fn(),
}));
vi.mock("@/src/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/estudo/chamada", () => ({ linkDaChamada: m.link, entrarPelaChamada: m.entrarPela }));
vi.mock("@/lib/estudo/rota", () => {
  const J = (error: string, status: number) => new Response(JSON.stringify({ error }), { status });
  return {
    entrarNoEstudo: m.entrar,
    invalido: () => J("Inválido", 400), semPermissao: () => J("Sem permissão", 403),
    falhaEstudo: (motivo: string) => (motivo === "not_found" ? J("Not found", 404) : J("Inválido", 400)),
    // a mesma regra da rota real: sem Origin passa; com Origin, o host tem de bater
    mesmaOrigem: (req: Request) => { const o = req.headers.get("origin"); return !o || new URL(o).host === new URL(req.url).host; },
  };
});
import { POST, PUT } from "./route";

const ID = "a".repeat(24), EU = "b".repeat(24);
const pedido = (metodo: string, corpo: unknown, cab: Record<string, string> = {}) =>
  new Request(`https://zaeon.test/api/estudo/${ID}/chamada`, { method: metodo, headers: { "Content-Type": "application/json", host: "zaeon.test", ...cab }, body: JSON.stringify(corpo) });
const P = { params: { id: ID } };

beforeEach(() => { vi.clearAllMocks(); m.entrar.mockResolvedValue({ userId: EU }); });

describe("/api/estudo/[id]/chamada", () => {
  it("POST: o dono recebe o caminho do link, sem cache; `trocar` só com true", async () => {
    m.link.mockResolvedValue({ ok: true, caminho: `/chamada/${ID}?convite=t` });
    const r = await POST(pedido("POST", {}), P);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ url: `/chamada/${ID}?convite=t` });
    expect(r.headers.get("Cache-Control")).toBe("no-store");
    expect(m.link).toHaveBeenCalledWith(expect.anything(), ID, EU, { trocar: false });
    await POST(pedido("POST", { trocar: "sim" }), P);
    expect(m.link).toHaveBeenLastCalledWith(expect.anything(), ID, EU, { trocar: false });
    await POST(pedido("POST", { trocar: true }), P);
    expect(m.link).toHaveBeenLastCalledWith(expect.anything(), ID, EU, { trocar: true });
  });
  it("POST de quem não é o dono = 404; sem sessão = o que a porta devolver; outra origem = 403 antes de tudo", async () => {
    m.link.mockResolvedValue({ ok: false, reason: "not_found" });
    expect((await POST(pedido("POST", {}), P)).status).toBe(404);
    m.entrar.mockResolvedValue({ response: new Response("{}", { status: 401 }) });
    expect((await POST(pedido("POST", {}), P)).status).toBe(401);
    expect((await PUT(pedido("PUT", { convite: "t" }), P)).status).toBe(401);
    m.entrar.mockClear();
    expect((await POST(pedido("POST", {}, { origin: "https://outro.test" }), P)).status).toBe(403);
    expect((await PUT(pedido("PUT", { convite: "t" }, { origin: "https://outro.test" }), P)).status).toBe(403);
    expect(m.entrar).not.toHaveBeenCalled();
  });
  it("PUT: entra com o convite do corpo e o userId da SESSÃO; sem convite = 400; convite que não vale = 404", async () => {
    m.entrarPela.mockResolvedValue({ ok: true, estudoId: ID, titulo: "Arduino" });
    const r = await PUT(pedido("PUT", { convite: "tok.mac", userId: "c".repeat(24) }), P);
    expect(await r.json()).toEqual({ ok: true, estudoId: ID, titulo: "Arduino" });
    expect(m.entrarPela).toHaveBeenCalledWith(expect.anything(), ID, "tok.mac", EU);
    expect((await PUT(pedido("PUT", {}), P)).status).toBe(400);
    expect((await PUT(pedido("PUT", { convite: 7 }), P)).status).toBe(400);
    m.entrarPela.mockResolvedValue({ ok: false, reason: "not_found" });
    expect((await PUT(pedido("PUT", { convite: "velho" }), P)).status).toBe(404);
  });
});
