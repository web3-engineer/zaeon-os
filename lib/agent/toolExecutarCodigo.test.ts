import { describe, expect, it, vi } from "vitest";
import { executarCodigo, executarCodigoDef, lerPacotes, podeRodarCodigo, semCerca } from "./toolExecutarCodigo";
import { sessaoDoSandbox } from "./arquivosDoCodigo-server";
import { lerRodada, relatorioDaRodada, rodarNoSandbox, sandboxEhExterno, sandboxLigado, sandboxVivo, type Rodada } from "./sandboxCodigo";
import { getTool, registrarExecutarCodigo, unregisterTool } from "./runtime";

const RODADA: Rodada = { ok: true, codigoDeSaida: 0, saida: "42\n", erro: "", cortado: false, estourou: null, ms: 31, figuras: [], arquivos: [], baixaveis: [], instalados: [], falhaDePacote: null, sessao: { guarda: false, nova: true, perdida: false } };
const SEGREDO = { NEXTAUTH_SECRET: "segredo-de-teste-do-servidor" };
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
  it("o caderno é da pessoa: a sessão é uma marca que não revela quem é, e sem dono cada rodada nasce e morre", async () => {
    const env = { ...ENV, ...SEGREDO }, buscar = resposta({ ...RODADA, sessao: { guarda: true, nova: false, perdida: false } });
    const r = await executarCodigo({ codigo: "x + 1", reiniciar: true }, { env, buscar, userId: "ana" });
    const corpo = JSON.parse(String(buscar.mock.calls[0][1]?.body));
    expect(corpo.sessao).toMatch(/^[a-f0-9]{32}$/); expect(corpo.sessao).toBe(sessaoDoSandbox("ana", env)); expect(corpo.sessao).not.toContain("ana"); expect(corpo.reiniciar).toBe(true);
    expect(sessaoDoSandbox("bia", env)).not.toBe(corpo.sessao); expect(sessaoDoSandbox("ana", {})).toBeNull(); expect(sessaoDoSandbox(undefined, env)).toBeNull();
    expect(r.findings![0].claim).toContain("CADERNO: continuação");
    const semDono = resposta(RODADA); await executarCodigo({ codigo: "x", reiniciar: true }, { env, buscar: semDono });
    expect(JSON.parse(String(semDono.mock.calls[0][1]?.body))).toEqual({ codigo: "x", entrada: "", arquivos: [] });
    for (const [s, frase] of [[{ guarda: true, nova: true, perdida: false }, "começou do zero"], [{ guarda: true, nova: false, perdida: true }, "encerrou o caderno"]] as const) expect(relatorioDaRodada({ ...RODADA, sessao: s })).toContain(frase);
  });
  it("pacote a pedido: só nome de pacote passa, no máximo três, e a falha de instalação chega ao relatório", async () => {
    expect(lerPacotes(undefined)).toEqual([]); expect(lerPacotes("xgboost, rich==13.7.1 rich==13.7.1")).toEqual(["xgboost", "rich==13.7.1"]); expect(lerPacotes(["a", 3, " b "])).toEqual(["a", "b"]);
    for (const ruim of [["--index-url"], ["git+https://fora.exemplo.org/x"], ["a b"], ["../x"], ["pkg>=1"], ["https://fora.exemplo.org/x.whl"], "-r req.txt"]) expect(lerPacotes(ruim), String(ruim)).toBeNull();
    const nunca = vi.fn<typeof fetch>();
    expect((await executarCodigo({ codigo: "x", pacotes: ["-e", "."] }, { env: ENV, buscar: nunca })).code).toBe("pacote_invalido"); expect((await executarCodigo({ codigo: "x", pacotes: ["a", "b", "c", "d"] }, { env: ENV, buscar: nunca })).code).toBe("pacotes_demais"); expect(nunca).not.toHaveBeenCalled();
    const buscar = resposta({ ...RODADA, instalados: ["xgboost", "--mau"], falhaDePacote: null }), r = await executarCodigo({ codigo: "import xgboost", pacotes: "xgboost" }, { env: ENV, buscar });
    expect(JSON.parse(String(buscar.mock.calls[0][1]?.body)).pacotes).toEqual(["xgboost"]); expect(r.findings![0].claim).toContain("Pacotes instalados neste caderno: xgboost."); expect(r.findings![0].claim).not.toContain("--mau");
    expect(relatorioDaRodada({ ...RODADA, falhaDePacote: "pacotes_desligado" })).toContain("PACOTE NÃO INSTALADO: esta instalação não instala pacote a pedido");
    expect(relatorioDaRodada({ ...RODADA, falhaDePacote: "instalacao_falhou: ERROR: No matching distribution found for zz" })).toContain("PACOTE NÃO INSTALADO: ERROR: No matching distribution found for zz. O código rodou sem ele.");
    expect(relatorioDaRodada({ ...RODADA, ok: false, estourou: "disco" })).toContain("espaço em disco"); expect(lerRodada({ ...RODADA, estourou: "encerrou" })!.estourou).toBe("encerrou");
  });
  it("arquivo para baixar: volta inteiro no resultado e o relatório avisa que o botão entra sozinho", async () => {
    const r = await executarCodigo({ codigo: "x" }, { env: ENV, buscar: resposta({ ...RODADA, baixaveis: [{ nome: "notas.xlsx", base64: "UEsDBA==" }, { nome: "x.csv", base64: "<nao>" }] }) });
    expect(r.arquivos).toEqual([{ nome: "notas.xlsx", base64: "UEsDBA==" }]); expect(r.findings![0].claim).toContain("Arquivos para a pessoa baixar: notas.xlsx."); expect(r.findings![0].claim).toContain("não escreva link");
    expect((await executarCodigo({ codigo: "x" }, { env: ENV, buscar: resposta(RODADA) })).arquivos).toBeUndefined();
  });
  it("só entra no registro com o sandbox configurado", () => {
    unregisterTool("executar_codigo");
    expect(registrarExecutarCodigo({})).toBe(false); expect(getTool("executar_codigo")).toBeUndefined();
    expect(registrarExecutarCodigo(ENV)).toBe(true); expect(getTool("executar_codigo")).toBe(executarCodigoDef); expect(executarCodigoDef.risk).toBe("read");
    unregisterTool("executar_codigo");
  });
});
