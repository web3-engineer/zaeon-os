import { describe, expect, it } from "vitest";
import { conferirHipotese, hipoteseEmMarkdown, montarHipotese, resumoDaHipotese, type Hipotese } from "./oficinaDeHipotese";

const BOA: Hipotese = { populacao: "Estudantes do 1º ano de uma escola pública de Fortaleza", fator: "Revisão espaçada em três sessões", comparacao: "Uma única sessão de revisão na véspera", desfecho: "a nota na prova de biologia", medida: "Nota de 0 a 10 na prova bimestral.", direcao: "aumenta" };
describe("oficina de hipótese", () => {
  it("monta a hipótese, a nula, a pergunta e o que a derrubaria", () => {
    expect(montarHipotese(BOA)).toEqual({
      hipotese: "Em estudantes do 1º ano de uma escola pública de Fortaleza, revisão espaçada em três sessões aumenta a nota na prova de biologia em comparação com uma única sessão de revisão na véspera, medido por nota de 0 a 10 na prova bimestral.",
      nula: "Em estudantes do 1º ano de uma escola pública de Fortaleza, revisão espaçada em três sessões não muda a nota na prova de biologia em comparação com uma única sessão de revisão na véspera, medido por nota de 0 a 10 na prova bimestral.",
      pergunta: "Em estudantes do 1º ano de uma escola pública de Fortaleza, revisão espaçada em três sessões aumenta a nota na prova de biologia em comparação com uma única sessão de revisão na véspera?",
      derruba: "Cai se nota de 0 a 10 na prova bimestral com revisão espaçada em três sessões não for maior do que com uma única sessão de revisão na véspera, ou se a diferença couber na margem de erro.",
    });
    expect(conferirHipotese(BOA)).toEqual([]); expect(resumoDaHipotese([])).toBe("A forma está completa: dá para testar e dá para derrubar.");
    expect(montarHipotese({ ...BOA, fator: "" })).toBeNull();
    expect(montarHipotese({ populacao: "", fator: "Cafeína", comparacao: "", desfecho: "o tempo de reação", medida: "", direcao: "difere" })).toMatchObject({ hipotese: "Cafeína muda o tempo de reação.", derruba: "Cai se o tempo de reação com cafeína ficar igual ao valor sem o fator, dentro da margem de erro." });
  });
  it("aponta o que falta e o que é vago, os graves primeiro", () => {
    const p = conferirHipotese({ populacao: "", fator: "O uso de celular e de tablet", comparacao: "", desfecho: "pode piorar o desempenho e o sono", medida: "", direcao: "difere" });
    expect(p.map((x) => `${x.grave ? "G" : "l"}:${x.campo}`)).toEqual(["G:comparacao", "G:medida", "G:desfecho", "G:desfecho", "l:populacao", "l:desfecho", "l:fator", "l:direcao"]);
    expect(p[2].texto).toBe("O desfecho usa uma palavra vaga (“piorar”) e não há medida que a defina."); expect(p[3].texto).toBe("“pode” deixa a hipótese impossível de derrubar.");
    expect(resumoDaHipotese(p)).toBe("4 pontos que impedem o teste e 4 pontos a apertar.");
  });
  it("palavra vaga com medida vira só um aperto; fator igual ao desfecho e “todos” são apontados", () => {
    const p = conferirHipotese({ ...BOA, desfecho: "o desempenho em biologia" }); expect(p.map((x) => `${x.grave}:${x.campo}`)).toEqual(["false:desfecho"]); expect(resumoDaHipotese(p)).toBe("Dá para testar, com 1 ponto a apertar.");
    expect(conferirHipotese({ ...BOA, fator: "Sono", desfecho: "sono" })[0].texto).toBe("O fator e o desfecho são a mesma coisa.");
    expect(conferirHipotese({ ...BOA, populacao: "Todos os estudantes" }).map((x) => x.texto)).toEqual(["“Todos os” promete mais do que uma amostra consegue mostrar."]);
    expect(resumoDaHipotese(conferirHipotese({ ...BOA, medida: "" }))).toBe("1 ponto que impede o teste.");
  });
  it("escreve a ficha em markdown, com o que falta marcado", () => {
    const md = hipoteseEmMarkdown({ ...BOA, comparacao: "" });
    expect(md).toContain("**Hipótese nula:** Em estudantes"); expect(md).toContain("- Comparação: (falta)"); expect(md).toContain("- Lado esperado: aumenta"); expect(md).toContain("- [impede o teste] Não há com o que comparar.");
    expect(hipoteseEmMarkdown({ populacao: "", fator: "", comparacao: "", desfecho: "", medida: "", direcao: "difere" })).toContain("2 pontos que impedem o teste e 1 ponto a apertar.");
  });
});
