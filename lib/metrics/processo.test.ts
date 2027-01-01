import { beforeEach, describe, expect, it } from "vitest";
import { MAX_SERIES, _zerarMetricas, contar, contarFerramenta, limparRotulo, observarSegundos, textoDasMetricas } from "./processo";
import { runTool, type ToolDef } from "@/lib/agent/runtime";

beforeEach(() => _zerarMetricas());
const linha = (t: string, comeco: string) => t.split("\n").find((l) => l.startsWith(comeco));

describe("métricas do app principal", () => {
  it("contador soma por rótulo, duração guarda soma e quantidade, e o texto sai no formato do Prometheus", () => {
    contar("zaeon_teste_total", { tipo: "a" }); contar("zaeon_teste_total", { tipo: "a" }, 2); contar("zaeon_teste_total", { tipo: "b" });
    observarSegundos("zaeon_teste_segundos", { tipo: "a" }, 0.5); observarSegundos("zaeon_teste_segundos", { tipo: "a" }, 1.5);
    const t = textoDasMetricas([{ nome: "zaeon_agora", valor: 7, ajuda: "uma medida\ndo instante" }]);
    expect(t).toContain("# HELP zaeon_agora uma medida do instante\n# TYPE zaeon_agora gauge\nzaeon_agora 7\n");
    expect(t).toContain('# TYPE zaeon_teste_total counter\nzaeon_teste_total{tipo="a"} 3\nzaeon_teste_total{tipo="b"} 1');
    expect(linha(t, "zaeon_teste_segundos_sum")).toBe('zaeon_teste_segundos_sum{tipo="a"} 2'); expect(linha(t, "zaeon_teste_segundos_count")).toBe('zaeon_teste_segundos_count{tipo="a"} 2');
    expect(t.endsWith("zaeon_metricas_series_descartadas_total 0\n")).toBe(true);
  });

  it("recusa nome fora do padrão, valor negativo e não numérico, e limpa o que quebraria a linha", () => {
    contar("Nome Ruim", {}); contar("zaeon_x_total", {}, -1); contar("zaeon_x_total", {}, Number.NaN); observarSegundos("zaeon_y", {}, -3);
    contar("zaeon_z_total", { "rotulo ruim": "x", ok: 'a"b\nc\\d' });
    const t = textoDasMetricas([{ nome: "ruim nome", valor: 1, ajuda: "" }, { nome: "zaeon_inf", valor: Infinity, ajuda: "" }]);
    expect(t).not.toContain("Nome Ruim"); expect(t).not.toContain("zaeon_x_total"); expect(t).not.toContain("zaeon_y"); expect(t).not.toContain("ruim nome"); expect(t).not.toContain("zaeon_inf");
    expect(linha(t, "zaeon_z_total")).toBe('zaeon_z_total{ok="a_b_c_d"} 1'); expect(limparRotulo("x".repeat(200))).toHaveLength(80);
  });

  it("o número de séries tem teto: a série nova é descartada e contada, a antiga continua somando", () => {
    for (let i = 0; i < MAX_SERIES + 5; i++) contar("zaeon_muitas_total", { i: String(i) });
    contar("zaeon_muitas_total", { i: "0" });
    const t = textoDasMetricas();
    expect(t.split("\n").filter((l) => l.startsWith("zaeon_muitas_total{"))).toHaveLength(MAX_SERIES);
    expect(linha(t, 'zaeon_muitas_total{i="0"}')).toBe('zaeon_muitas_total{i="0"} 2'); expect(t).toContain("zaeon_metricas_series_descartadas_total 5");
  });

  it("ferramenta do agente: conta por nome e resultado, e um conector MCP vira um nome só", () => {
    contarFerramenta("web_search", true, 1200); contarFerramenta("web_search", false, 300); contarFerramenta("mcp:biomcp:buscar", true, 10); contarFerramenta("mcp:biomcp:outra", true, 10);
    const t = textoDasMetricas();
    expect(t).toContain('zaeon_ferramenta_chamadas_total{ferramenta="web_search",resultado="ok"} 1'); expect(t).toContain('zaeon_ferramenta_chamadas_total{ferramenta="web_search",resultado="falha"} 1');
    expect(t).toContain('zaeon_ferramenta_chamadas_total{ferramenta="mcp:biomcp",resultado="ok"} 2'); expect(t).toContain('zaeon_ferramenta_duracao_segundos_sum{ferramenta="web_search"} 1.5');
  });

  it("toda ferramenta que roda pelo agente é contada, e nada da pessoa vai para o texto", async () => {
    const def: ToolDef = { name: "zz_teste_metrica", runtime: "ts", risk: "read", minPlan: "free", schema: { name: "zz_teste_metrica", description: "" } as ToolDef["schema"], run: async () => ({ ok: true, provenance: {} }) };
    await runTool(def, { segredo: "valor-da-pessoa" }, { userId: "usuario-123", plan: "free" } as Parameters<typeof runTool>[2]);
    const t = textoDasMetricas();
    expect(t).toContain('zaeon_ferramenta_chamadas_total{ferramenta="zz_teste_metrica",resultado="ok"} 1'); expect(t).not.toContain("usuario-123"); expect(t).not.toContain("valor-da-pessoa");
  });
});
