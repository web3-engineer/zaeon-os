import { describe, expect, it } from "vitest";
import { estadoNoMapa, LIMITE_PEGAS, podePegar, pontosDaTarefa, PONTOS_PROJETO, validarProva } from "./regras";

describe("validarProva", () => {
  it("aceita 1 a 3 links públicos e texto", () => {
    const p = validarProva({ links: [" https://youtu.be/abc ", "https://github.com/a/b/commit/1"], texto: "  o vídeo do teste de bancada  " }, 5);
    expect(p).toEqual({ links: ["https://youtu.be/abc", "https://github.com/a/b/commit/1"], texto: "o vídeo do teste de bancada", em: 5 });
  });
  it("link da rede interna ou que não é http(s) = inválida", () => {
    expect(validarProva({ links: ["http://10.0.0.5/x"], texto: "" })).toBeNull();
    expect(validarProva({ links: ["http://localhost:3000"], texto: "" })).toBeNull();
    expect(validarProva({ links: ["javascript:alert(1)"], texto: "" })).toBeNull();
    expect(validarProva({ links: ["ftp://exemplo.com/a"], texto: "" })).toBeNull();
  });
  it("mais de 3 links = inválida; repetido conta uma vez", () => {
    expect(validarProva({ links: ["https://a.com/1", "https://a.com/2", "https://a.com/3", "https://a.com/4"], texto: "" })).toBeNull();
    expect(validarProva({ links: ["https://a.com/1", "https://a.com/1"], texto: "" })?.links).toEqual(["https://a.com/1"]);
  });
  it("sem link, precisa de um texto de verdade (≥ 20 caracteres)", () => {
    expect(validarProva({ links: [], texto: "feito" })).toBeNull();
    expect(validarProva({ texto: "a análise completa está descrita aqui" })?.links).toEqual([]);
  });
  it("lixo = null; texto cortado em 2000", () => {
    expect(validarProva(null)).toBeNull();
    expect(validarProva({ links: "https://a.com" })).toBeNull();
    expect(validarProva({ links: [], texto: "x".repeat(5000) })?.texto).toHaveLength(2000);
  });
});

describe("podePegar", () => {
  const t = { estado: "aberta", final: false };
  it("editor e dono pegam; leitor não", () => {
    expect(podePegar(t, 0, "editor")).toBe("ok");
    expect(podePegar(t, 1, "dono")).toBe("ok");
    expect(podePegar(t, 0, "leitor")).toBe("sem_permissao");
  });
  it("tarefa que não está aberta = ocupada", () => {
    expect(podePegar({ estado: "pega", final: false }, 0, "editor")).toBe("ocupada");
  });
  it(`no máximo ${LIMITE_PEGAS} pegas; a Entrega final não se pega (entrega direto)`, () => {
    expect(LIMITE_PEGAS).toBe(2);
    expect(podePegar(t, 2, "editor")).toBe("limite");
    expect(podePegar({ estado: "aberta", final: true }, 0, "editor")).toBe("final");
  });
});

describe("pontos", () => {
  it("10 × peso (peso fora de 1..3 vira o mais perto)", () => {
    expect(pontosDaTarefa(0)).toBe(10);
    expect(pontosDaTarefa(2)).toBe(20);
    expect(pontosDaTarefa(9)).toBe(30);
    expect(PONTOS_PROJETO).toBe(30);
  });
});

describe("estadoNoMapa", () => {
  it("cada estado da tarefa vira um estado do mapa", () => {
    expect(estadoNoMapa({ estado: "provada" })).toBe("feito");
    expect(estadoNoMapa({ estado: "pega" })).toBe("agora");
    expect(estadoNoMapa({ estado: "entregue" })).toBe("agora");
    expect(estadoNoMapa({ estado: "aguardando" })).toBe("agora");
    expect(estadoNoMapa({ estado: "aberta" })).toBe("falta");
    expect(estadoNoMapa({ estado: "pega", recusada: true })).toBe("falhou");
  });
});
