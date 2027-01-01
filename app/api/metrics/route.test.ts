import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ autorizado: true }));
vi.mock("@/lib/orquestra/console", () => ({ autorizar: async () => m.autorizado }));

import { GET } from "./route";
import { _zerarMetricas, contar } from "@/lib/metrics/processo";

beforeEach(() => { m.autorizado = true; _zerarMetricas(); });

describe("GET /api/metrics", () => {
  it("sem autorização não mostra número nenhum", async () => {
    m.autorizado = false; contar("zaeon_teste_total");
    const r = await GET(new Request("http://x/api/metrics"));
    expect(r.status).toBe(401); expect(await r.text()).not.toContain("zaeon_teste_total");
  });
  it("autorizado, devolve o texto do Prometheus com as medidas do instante e os contadores", async () => {
    contar("zaeon_teste_total", { tipo: "a" });
    const r = await GET(new Request("http://x/api/metrics"));
    expect(r.status).toBe(200); expect(r.headers.get("Content-Type")).toContain("text/plain; version=0.0.4"); expect(r.headers.get("Cache-Control")).toBe("no-store");
    const t = await r.text();
    expect(t).toMatch(/^zaeon_processo_memoria_rss_bytes \d+$/m); expect(t).toMatch(/^zaeon_ferramentas_registradas \d+$/m); expect(t).toContain('zaeon_teste_total{tipo="a"} 1');
  });
});
