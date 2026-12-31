import { describe, expect, it, vi } from "vitest";
import { ErroGerador, gerarForte, gerarForteTexto } from "./modelo";

const A = { timeoutMs: 1000, userId: "u1", fase: "esqueleto" };

describe("gerarForte", () => {
  it("claude-opus falha → claude-sonnet responde", async () => {
    const gerar = vi.fn(async (req: any) => {
      if (req.model === "claude-opus") throw new Error("400");
      return { valor: { ok: req.model }, res: {} as any };
    });
    expect(await gerarForte("s", "u", A, { gerar: gerar as never, env: {} })).toEqual({ ok: "claude-sonnet" });
    expect(gerar.mock.calls.map(([r]) => r.model)).toEqual(["claude-opus", "claude-sonnet"]);
    expect(gerar.mock.calls[0][0].ctx).toMatchObject({ userId: "u1", phase: "estudo-gerar-esqueleto", surface: "estudos" });
  });
  it("ESTUDO_GERADOR_MODELO troca o primeiro grupo; igual ao segundo = uma tentativa só", async () => {
    const gerar = vi.fn(async (req: any) => ({ valor: req.model, res: {} as any }));
    expect(await gerarForte("s", "u", A, { gerar: gerar as never, env: { ESTUDO_GERADOR_MODELO: "claude-haiku" } })).toBe("claude-haiku");
    const falha = vi.fn(async () => { throw new Error("fora"); });
    await gerarForte("s", "u", A, { gerar: falha as never, env: { ESTUDO_GERADOR_MODELO: "claude-sonnet" } }).catch(() => undefined);
    expect(falha).toHaveBeenCalledTimes(1);
  });
  it("não há Google nem Hugging Face atrás: toda tentativa nomeia um modelo do Claude", async () => {
    const gerar = vi.fn(async () => { throw new Error("fora"); });
    await gerarForte("s", "u", A, { gerar: gerar as never, env: {} }).catch(() => undefined);
    for (const [r] of gerar.mock.calls as any[]) expect(r.model).toMatch(/^claude-/);
  });
  it("todos falham → ErroGerador('modelo')", async () => {
    const gerar = vi.fn(async () => { throw new Error("fora"); });
    const e = (await gerarForte("s", "u", A, { gerar: gerar as never, env: {} }).catch((x: unknown) => x)) as ErroGerador;
    expect(e).toBeInstanceOf(ErroGerador);
    expect(e.motivo).toBe("modelo");
    expect(gerar).toHaveBeenCalledTimes(2);
  });
});

describe("gerarForteTexto", () => {
  const a = { timeoutMs: 1000, userId: "u1", fase: "licao" };
  it("Opus vazio → Sonnet responde; pede sem json e com os tokens dados", async () => {
    const gerar = vi.fn(async (req: any) => ({ texto: req.model === "claude-opus" ? "  " : "## lição" }));
    expect(await gerarForteTexto("s", "u", { ...a, maxOutputTokens: 7000 }, { gerar, env: {} })).toBe("## lição");
    expect(gerar.mock.calls.map(([r]: any[]) => r.model)).toEqual(["claude-opus", "claude-sonnet"]);
    expect((gerar.mock.calls[1] as any[])[0]).toMatchObject({ maxOutputTokens: 7000 });
    expect((gerar.mock.calls[1] as any[])[0].json).toBeUndefined();
  });
  it("todos falham → ErroGerador('modelo')", async () => {
    await expect(gerarForteTexto("s", "u", a, { gerar: async () => { throw new Error("x"); }, env: {} })).rejects.toBeInstanceOf(ErroGerador);
  });
});
