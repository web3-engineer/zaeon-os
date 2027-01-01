import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ autorizado: true, recarregar: vi.fn() }));
vi.mock("@/lib/orquestra/console", () => ({ autorizar: async () => m.autorizado }));
vi.mock("@/lib/agent/mcp-boot", () => ({ recarregarMcp: m.recarregar }));

import { POST } from "./route";

const pedido = () => new Request("http://x/api/admin/mcp/recarregar", { method: "POST" });
beforeEach(() => { m.autorizado = true; m.recarregar.mockReset(); });

describe("POST /api/admin/mcp/recarregar", () => {
  it("sem autorização não recarrega nada", async () => {
    m.autorizado = false;
    expect((await POST(pedido())).status).toBe(401); expect(m.recarregar).not.toHaveBeenCalled();
  });
  it("devolve o resumo e o que entrou e saiu", async () => {
    m.recarregar.mockResolvedValue({ ok: true, resumo: "on (2 tools)", entraram: ["mcp:a:x"], sairam: [], estado: { ligado: true, sdk: true, conectores: [{ name: "a", status: "conectado", tools: 2, recusadas: 0 }] } });
    const r = await POST(pedido());
    expect(r.status).toBe(200); expect(r.headers.get("Cache-Control")).toBe("no-store");
    expect(await r.json()).toEqual({ resumo: "on (2 tools)", entraram: ["mcp:a:x"], sairam: [], conectores: [{ name: "a", status: "conectado", tools: 2, recusadas: 0 }] });
  });
  it("com outra recarga em curso responde 409", async () => {
    m.recarregar.mockResolvedValue({ ok: false, motivo: "ocupado" });
    const r = await POST(pedido());
    expect(r.status).toBe(409); expect(await r.json()).toEqual({ erro: "ocupado" });
  });
});
