import { describe, expect, it } from "vitest";
import { comContextoCurto, diffDePalavras, MAX_PALAVRAS_DO_DIFF } from "./diffDePalavras";

describe("o que muda, palavra a palavra", () => {
  it("troca no meio: o igual fica, a palavra velha sai e a nova entra, na ordem", () => {
    const d = diffDePalavras("O método foi aplicado em 30 alunos.", "O método foi testado em 30 alunos da rede.")!;
    expect(d.pedacos).toEqual([
      { tipo: "igual", texto: "O método foi " }, { tipo: "sai", texto: "aplicado " }, { tipo: "entra", texto: "testado " },
      { tipo: "igual", texto: "em 30 " }, { tipo: "sai", texto: "alunos." }, { tipo: "entra", texto: "alunos da rede." },
    ]);
    expect(d.entram).toBe(4); expect(d.saem).toBe(2);
  });
  it("juntar o que é igual e o que entra devolve o texto novo; igual e o que sai, o antigo (sem contar espaços do fim)", () => {
    const antes = "Primeira linha.\n\nSegunda linha antiga aqui.", depois = "Primeira linha.\n\nSegunda linha nova e maior aqui.";
    const d = diffDePalavras(antes, depois)!;
    expect(d.pedacos.filter((p) => p.tipo !== "sai").map((p) => p.texto).join("")).toBe(depois);
    expect(d.pedacos.filter((p) => p.tipo !== "entra").map((p) => p.texto).join("")).toBe(antes);
  });
  it("textos iguais não têm troca; vazio contra texto é tudo entrada; longo demais não compara", () => {
    expect(diffDePalavras("a b c", "a b c")).toEqual({ pedacos: [{ tipo: "igual", texto: "a b c" }], entram: 0, saem: 0 });
    expect(diffDePalavras("", "novo texto")).toEqual({ pedacos: [{ tipo: "entra", texto: "novo texto" }], entram: 2, saem: 0 });
    expect(diffDePalavras("x ".repeat(MAX_PALAVRAS_DO_DIFF + 1), "x")).toBeNull();
  });
  it("trecho igual comprido é encurtado em volta da troca; nas pontas sobra só o lado que encosta nela", () => {
    const longo = Array.from({ length: 60 }, (_, k) => `p${k} `).join("");
    const r = comContextoCurto([{ tipo: "igual", texto: longo }, { tipo: "sai", texto: "velho " }, { tipo: "igual", texto: longo }, { tipo: "entra", texto: "novo " }, { tipo: "igual", texto: longo }], 3);
    expect(r[0].texto).toBe("… p57 p58 p59 "); expect(r[2].texto).toBe("p0 p1 p2 … p57 p58 p59 "); expect(r[4].texto).toBe("p0 p1 p2 … "); expect(r[1]).toEqual({ tipo: "sai", texto: "velho " });
    expect(comContextoCurto([{ tipo: "igual", texto: "curto demais para cortar" }])[0].texto).toBe("curto demais para cortar");
  });
});
