// @vitest-environment jsdom
/** O lado da janela na ponte de login do app: o desafio bate com o do servidor e o destino nunca sai do site. */
import { describe, it, expect, beforeEach } from "vitest";
import { comecarPeloNavegador, cascaDaJanela, desafioDoSegredo, destinoSeguro, lerPedido, limparPedido, novoSegredo } from "./appLoginCliente";
import { desafioDe, desafioValido, segredoValido } from "./appLogin";

beforeEach(() => { sessionStorage.clear(); delete (window as any).__ZAEON_CASCA__; });

describe("o segredo e o desafio", () => {
  it("o segredo tem o formato que o servidor aceita, e cada um é diferente", () => {
    const a = novoSegredo(), b = novoSegredo();
    expect(segredoValido(a)).toBe(true);
    expect(a).not.toBe(b);
  });
  it("o desafio feito na janela é o mesmo que o servidor calcula", async () => {
    const s = novoSegredo();
    expect(await desafioDoSegredo(s)).toBe(desafioDe(s));
    expect(await desafioDoSegredo("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
  });
});

describe("destinoSeguro", () => {
  it("aceita caminho do próprio site", () => {
    expect(destinoSeguro("/research-lab?tab=sala-de-estudos")).toBe("/research-lab?tab=sala-de-estudos");
  });
  it("o que aponta para fora cai no padrão", () => {
    for (const ruim of ["https://evil.io", "//evil.io", "/\\evil.io", "javascript:alert(1)", "", null, undefined, 3]) {
      expect(destinoSeguro(ruim)).toBe("/workstation");
    }
  });
});

describe("comecarPeloNavegador", () => {
  it("guarda o segredo na janela e põe só o desafio no endereço", async () => {
    const endereco = await comecarPeloNavegador("/research-lab");
    const p = lerPedido()!;
    expect(p.destino).toBe("/research-lab");
    const desafio = new URL(endereco, "https://zaeon.com.br").searchParams.get("desafio")!;
    expect(desafioValido(desafio)).toBe(true);
    expect(desafio).toBe(desafioDe(p.segredo));
    expect(endereco).not.toContain(p.segredo);
  });
  it("limpar apaga o pedido; armazenamento estragado não quebra", () => {
    sessionStorage.setItem("zaeon:app-login", "{isto não é json");
    expect(lerPedido()).toBeNull();
    sessionStorage.setItem("zaeon:app-login", JSON.stringify({ segredo: "s", destino: "https://evil.io" }));
    expect(lerPedido()).toEqual({ segredo: "s", destino: "/workstation" });
    limparPedido();
    expect(lerPedido()).toBeNull();
  });
});

describe("cascaDaJanela", () => {
  it("fora do app não há casca; dentro, lê o que ela apresentou", () => {
    expect(cascaDaJanela()).toBeNull();
    (window as any).__ZAEON_CASCA__ = { plataforma: "windows", ponte: true };
    expect(cascaDaJanela()?.ponte).toBe(true);
  });
});
