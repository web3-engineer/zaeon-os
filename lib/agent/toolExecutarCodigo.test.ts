import { describe, expect, it, vi } from "vitest";
import { executarCodigo, executarCodigoDef, podeRodarCodigo, semCerca } from "./toolExecutarCodigo";
import { lerRodada, relatorioDaRodada, rodarNoSandbox, sandboxEhExterno, sandboxLigado, sandboxVivo, type Rodada } from "./sandboxCodigo";
import { getTool, registrarExecutarCodigo, unregisterTool } from "./runtime";

const RODADA: Rodada = { ok: true, codigoDeSaida: 0, saida: "42\n", erro: "", cortado: false, estourou: null, ms: 31, figuras: [], arquivos: [] };
const ENV = { SANDBOX_URL: "http://sandbox-codigo:8790/" };
const resposta = (corpo: unknown, status = 200) => vi.fn<typeof fetch>(async () => new Response(JSON.stringify(corpo), { status, headers: { "Content-Type": "application/json" } }));

describe("sandbox de código — o cliente", () => {
  it("só está ligado com endereço; fora da rede interna exige token", () => {
    expect(sandboxLigado({})).toBe(false); expect(sandboxLigado(ENV)).toBe(true); expect(sandboxEhExterno(ENV)).toBe(false);
    for (const u of ["https://sandbox.exemplo.org", "http://10.0.0.5:8790", "http://sandbox.interno.lan:8790"]) { expect(sandboxEhExterno({ SANDBOX_URL: u }), u).toBe(true); expect(sandboxLigado({ SANDBOX_URL: u })).toBe(false); expect(sandboxLigado({ SANDBOX_URL: u, SANDBOX_TOKEN: "t" })).toBe(true); }
    expect(sandboxEhExterno({ SANDBOX_URL: "http://127.0.0.1:8790" })).toBe(false); expect(podeRodarCodigo).toBe(sandboxLigado);
  });

  it("manda o código para /rodar do endereço configurado, com o token quando há, sem seguir redirecionamento", async () => {
    const buscar = resposta(RODADA);
    const r = await rodarNoSandbox({ codigo: "print(42)", entrada: "x" }, { env: { ...ENV, SANDBOX_TOKEN: "segredo-de-teste" }, buscar });
    expect(r).toEqual({ ok: true, rodada: RODADA });
    const [url, init] = buscar.mock.calls[0];
    expect(url).toBe("http://sandbox-codigo:8790/rodar"); expect(init?.redirect).toBe("error"); expect((init?.headers as Record<string, string>).Authorization).toBe("Bearer segredo-de-teste");
    expect(JSON.parse(String(init?.body))).toEqual({ codigo: "print(42)", entrada: "x", arquivos: [] });
  });

  it("cada falha tem o seu motivo, e sem endereço nem tenta", async () => {
    const nunca = vi.fn<typeof fetch>();
    expect(await rodarNoSandbox({ codigo: "x" }, { env: {}, buscar: nunca })).toEqual({ ok: false, motivo: "desligado" });
    expect(await rodarNoSandbox({ codigo: "x" }, { env: { SANDBOX_URL: "https://fora.exemplo.org" }, buscar: nunca })).toEqual({ ok: false, motivo: "sem_token" });
    expect(nunca).not.toHaveBeenCalled();
    expect(await rodarNoSandbox({ codigo: "x" }, { env: ENV, buscar: resposta({ erro: "ocupado" }, 429) })).toEqual({ ok: false, motivo: "ocupado" });
    expect(await rodarNoSandbox({ codigo: "x" }, { env: ENV, buscar: resposta({ erro: "sem_codigo" }, 400) })).toEqual({ ok: false, motivo: "recusado" });
    expect(await rodarNoSandbox({ codigo: "x" }, { env: ENV, buscar: resposta({ erro: "falhou" }, 500) })).toEqual({ ok: false, motivo: "fora_do_ar" });
    expect(await rodarNoSandbox({ codigo: "x" }, { env: ENV, buscar: resposta({ qualquer: 1 }) })).toEqual({ ok: false, motivo: "fora_do_ar" });
    expect(await rodarNoSandbox({ codigo: "x" }, { env: ENV, buscar: vi.fn<typeof fetch>(async () => { throw new Error("rede"); }) })).toEqual({ ok: false, motivo: "fora_do_ar" });
    expect(await sandboxVivo(ENV, resposta({ ok: true }))).toBe(true); expect(await sandboxVivo({}, nunca)).toBe(false);
  });

  it("a resposta do serviço é conferida campo a campo: figura que não é base64 e motivo desconhecido ficam de fora", () => {
    const r = lerRodada({ ...RODADA, estourou: "outro", figuras: [{ nome: "a.png", base64: "QUJD" }, { nome: "b.png", base64: "<script>" }, null], arquivos: [{ nome: "t.csv", bytes: 3 }, { nome: 1 }] })!;
    expect(r.estourou).toBeNull(); expect(r.figuras).toEqual([{ nome: "a.png", base64: "QUJD" }]); expect(r.arquivos).toEqual([{ nome: "t.csv", bytes: 3 }]);
    for (const x of [null, "x", {}, { ok: "sim", saida: "", erro: "" }]) expect(lerRodada(x)).toBeNull();
  });

  it("o relatório diz o que saiu, o que deu errado e o que foi cortado, sem inventar", () => {
    expect(relatorioDaRodada(RODADA)).toBe("O código rodou até o fim em 31 ms.\n\nSAÍDA:\n42");
    expect(relatorioDaRodada({ ...RODADA, saida: "" })).toContain("SAÍDA: (nada foi impresso)");
    const ruim = relatorioDaRodada({ ...RODADA, ok: false, codigoDeSaida: 1, saida: "", erro: "ValueError: ops\n", cortado: true, figuras: [{ nome: "g.png", base64: "QQ==" }], arquivos: [{ nome: "t.csv", bytes: 9 }] });
    expect(ruim).toContain("terminou com erro (saída 1"); expect(ruim).toContain("ERRO:\nValueError: ops"); expect(ruim).toContain("foi cortada"); expect(ruim).toContain("Figuras geradas: g.png. Só as PNG entram"); expect(ruim).toContain("t.csv (9 bytes)");
    expect(relatorioDaRodada({ ...RODADA, ok: false, codigoDeSaida: -9, estourou: "tempo" })).toContain("passou do tempo permitido");
    const longa = relatorioDaRodada({ ...RODADA, saida: "a".repeat(9000) + "FIM" }); expect(longa).toContain("[…começo cortado…]"); expect(longa.endsWith("FIM")).toBe(true);
  });
});

describe("executar_codigo — a ferramenta", () => {
  it("roda e devolve o relatório como achado; tira a cerca de markdown", async () => {
    const buscar = resposta(RODADA), r = await executarCodigo({ codigo: "```python\nprint(42)\n```" }, { env: ENV, buscar });
    expect(r.ok).toBe(true); expect(r.findings![0].claim).toContain("SAÍDA:\n42"); expect(r.figuras).toBeUndefined();
    const comFigura = await executarCodigo({ codigo: "x" }, { env: ENV, buscar: resposta({ ...RODADA, figuras: [{ nome: "g.png", base64: "QUJD" }] }) }); expect(comFigura.figuras).toEqual([{ nome: "g.png", base64: "QUJD" }]); expect(r.provenance.toolsUsed).toEqual(["executar_codigo"]);
    expect(JSON.parse(String(buscar.mock.calls[0][1]?.body)).codigo).toBe("print(42)"); expect(semCerca("print(1)")).toBe("print(1)");
  });
  it("recusa sem código, código grande demais e sandbox desligado, cada um com o seu código de erro", async () => {
    const nunca = vi.fn<typeof fetch>();
    expect((await executarCodigo({}, { env: ENV, buscar: nunca })).code).toBe("sem_codigo"); expect((await executarCodigo({ codigo: "x".repeat(100_001) }, { env: ENV, buscar: nunca })).code).toBe("codigo_grande");
    expect((await executarCodigo({ codigo: "x", entrada: "y".repeat(400_001) }, { env: ENV, buscar: nunca })).code).toBe("entrada_grande"); expect(nunca).not.toHaveBeenCalled();
    const fora = await executarCodigo({ codigo: "x" }, { env: {}, buscar: nunca }); expect(fora).toMatchObject({ ok: false, code: "sandbox_desligado" }); expect(fora.error).toContain("não está ligado");
  });
  it("só entra no registro com o sandbox configurado", () => {
    unregisterTool("executar_codigo");
    expect(registrarExecutarCodigo({})).toBe(false); expect(getTool("executar_codigo")).toBeUndefined();
    expect(registrarExecutarCodigo(ENV)).toBe(true); expect(getTool("executar_codigo")).toBe(executarCodigoDef); expect(executarCodigoDef.risk).toBe("read");
    unregisterTool("executar_codigo");
  });
});
