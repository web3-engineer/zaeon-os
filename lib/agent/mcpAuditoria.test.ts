import { beforeEach, describe, expect, it } from "vitest";
import { MAX_REGISTROS, _zerarAuditoriaMcp, formaDosArgs, registrarChamadaMcp, resumoDaAuditoriaMcp, ultimasChamadasMcp } from "./mcpAuditoria";
import { mcpToolToToolDef } from "./mcp";

beforeEach(() => _zerarAuditoriaMcp());
const calado = () => undefined;

describe("auditoria das chamadas MCP", () => {
  it("guarda a forma dos argumentos, nunca o valor", () => {
    const linhas: string[] = [];
    const r = registrarChamadaMcp({ conector: "scholar", tool: "buscar", risco: "read", ok: true, ms: 12, userId: "u1", args: { query: "minha dúvida particular", limite: 5, filtros: { ano: 2020 }, ids: [1, 2], exato: true, nada: null } }, (l) => linhas.push(l));
    expect(r.args).toEqual({ query: "texto(23)", limite: "número", filtros: "objeto(1)", ids: "lista(2)", exato: "sim/não", nada: "vazio" });
    expect(linhas).toHaveLength(1); expect(linhas[0]).toMatch(/^\[mcp-auditoria\] \{/); expect(linhas[0]).not.toContain("particular");
    expect(formaDosArgs("texto solto")).toEqual({}); expect(formaDosArgs(null)).toEqual({});
  });

  it("anel com teto, mais recente primeiro, e resumo só com contagens", () => {
    for (let i = 0; i < MAX_REGISTROS + 5; i++) registrarChamadaMcp({ conector: i % 2 ? "a" : "b", tool: `t${i}`, risco: "read", ok: i % 10 !== 0, ms: 1, userId: "segredo", args: {} }, calado);
    expect(ultimasChamadasMcp(2).map((r) => r.tool)).toEqual([`t${MAX_REGISTROS + 4}`, `t${MAX_REGISTROS + 3}`]);
    const s = resumoDaAuditoriaMcp();
    expect(s.total).toBe(MAX_REGISTROS); expect(s.porConector.a + s.porConector.b).toBe(MAX_REGISTROS); expect(s.falhas).toBeGreaterThan(0);
    expect(JSON.stringify(s)).not.toContain("segredo");
  });

  it("um log que quebra não derruba a chamada", () => {
    expect(() => registrarChamadaMcp({ conector: "a", tool: "t", risco: "read", ok: true, ms: 1, args: {} }, () => { throw new Error("disco cheio"); })).not.toThrow();
    expect(resumoDaAuditoriaMcp().total).toBe(1);
  });

  it("toda ferramenta MCP registra a chamada: sucesso, falha da ferramenta e exceção", async () => {
    const conector = { name: "teste", transport: "stdio" } as never, ctx = { userId: "u9", canalId: "c1" } as never;
    const boa = mcpToolToToolDef({ name: "ler", description: "", inputSchema: { type: "object" } } as never, conector, async () => ({ content: [{ type: "text", text: "ok" }] }), "read");
    const ruim = mcpToolToToolDef({ name: "cair", description: "", inputSchema: { type: "object" } } as never, conector, async () => { throw new Error("timeout de rede"); }, "read");
    expect((await boa.run({ caminho: "/x" }, ctx)).ok).toBe(true);
    expect((await ruim.run({}, ctx)).ok).toBe(false);
    const [ultima, primeira] = ultimasChamadasMcp(2);
    expect(primeira).toMatchObject({ conector: "teste", tool: "ler", risco: "read", ok: true, userId: "u9", canalId: "c1", args: { caminho: "texto(2)" } });
    expect(ultima).toMatchObject({ tool: "cair", ok: false }); expect(ultima.codigo).toBeTruthy(); expect(ultima.ms).toBeGreaterThanOrEqual(0);
  });
});
