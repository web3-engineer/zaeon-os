import { describe, expect, it } from "vitest";
import { acoesDaZaeon, acoesValidas, estudoPraContinuar, estudosParaOPrompt, instrucaoDeGuia, LIMITE_ZAEON, type EstudoDaPessoa } from "./zaeonGuia";

const id = (n: number) => n.toString(16).padStart(24, "0");
const E = (n: number, titulo: string, feitas: number, licoes: number, onde?: string): EstudoDaPessoa => ({ id: id(n), titulo, feitas, licoes, onde });

describe("zaeonGuia: o que a Zaeon sabe dos estudos", () => {
  it("resume o progresso em palavras e não manda id pro prompt", () => {
    const r = estudosParaOPrompt([E(1, "Redes neurais", 5, 12, "Retropropagação"), E(2, "Coração", 8, 8, "x"), E(3, "Limites", 0, 10), E(4, "Vazio", 0, 0)]);
    expect(r).toEqual([
      { titulo: "Redes neurais", progresso: "5 de 12 lições", licaoDeAgora: "Retropropagação" },
      { titulo: "Coração", progresso: "concluído" },
      { titulo: "Limites", progresso: "não começou (10 lições)" },
      { titulo: "Vazio", progresso: "sem lições ainda" },
    ]);
    expect(JSON.stringify(r)).not.toMatch(/[a-f0-9]{24}/);
  });
  it("corta a lista e os textos longos", () => {
    const muitos = Array.from({ length: 20 }, (_, i) => E(i + 1, "T".repeat(300), 1, 3));
    const r = estudosParaOPrompt(muitos);
    expect(r).toHaveLength(LIMITE_ZAEON.estudosNoPrompt);
    expect(r[0]!.titulo.length).toBe(100);
  });
  it("continua o em andamento mais recente; sem nenhum, o que não começou; concluídos não", () => {
    expect(estudoPraContinuar([E(1, "feito", 3, 3), E(2, "novo", 0, 4), E(3, "andando", 1, 4)])?.id).toBe(id(3));
    expect(estudoPraContinuar([E(1, "feito", 3, 3), E(2, "novo", 0, 4)])?.id).toBe(id(2));
    expect(estudoPraContinuar([E(1, "feito", 3, 3), E(4, "vazio", 0, 0)])).toBeNull();
  });
});

describe("zaeonGuia: as ações (montadas no servidor, conferidas no navegador)", () => {
  it("com estudo em andamento e as telas ligadas: continuar + ver os estudos", () => {
    const a = acoesDaZaeon({ estudos: [E(1, "Redes neurais", 5, 12)], lugares: ["estudos", "skins"] });
    expect(a).toEqual([
      { tipo: "abrir-estudo", estudoId: id(1), rotulo: "Continuar: Redes neurais" },
      { tipo: "ir", lugar: "estudos", rotulo: "Ver os meus estudos" },
    ]);
  });
  it("sem estudos, com tema no perfil: propõe criar (só com a tela de estudos na nave)", () => {
    expect(acoesDaZaeon({ estudos: [], temaDoPerfil: "  biologia   celular ", lugares: ["estudos"] })[0]).toEqual({ tipo: "criar-estudo", tema: "biologia celular", rotulo: "Criar um estudo sobre biologia celular" });
    expect(acoesDaZaeon({ estudos: [], temaDoPerfil: "biologia celular", lugares: [] })).toEqual([]);
  });
  it("não propõe criar o que a pessoa já tem, nem tema curto demais", () => {
    expect(acoesDaZaeon({ estudos: [E(1, "Introdução à Biologia Celular", 0, 0)], temaDoPerfil: "biologia celular", lugares: ["estudos"] }).some((x) => x.tipo === "criar-estudo")).toBe(false);
    expect(acoesDaZaeon({ estudos: [], temaDoPerfil: "ab", lugares: ["estudos"] }).some((x) => x.tipo === "criar-estudo")).toBe(false);
  });
  it("só oferece lugares que existem na nave agora, e nunca passa do teto", () => {
    const a = acoesDaZaeon({ estudos: [E(1, "A", 1, 2)], temaDoPerfil: "química orgânica", lugares: ["estudos", "conselho"] });
    expect(a.map((x) => x.tipo)).toEqual(["abrir-estudo", "criar-estudo", "ir", "ir"]);
    expect(a.length).toBeLessThanOrEqual(LIMITE_ZAEON.acoes);
    expect(acoesDaZaeon({ estudos: [E(1, "A", 1, 2)], lugares: [] })).toEqual([{ tipo: "abrir-estudo", estudoId: id(1), rotulo: "Continuar: A" }]);
  });
  it("um estudo com id estranho não vira botão", () => {
    expect(acoesDaZaeon({ estudos: [{ id: "../x", titulo: "A", feitas: 1, licoes: 2 }], lugares: [] })).toEqual([]);
  });
  it("o navegador recusa o que não tem o formato", () => {
    const lugares = ["estudos"] as const;
    expect(acoesValidas([
      { tipo: "abrir-estudo", estudoId: id(7), rotulo: "Continuar: X" },
      { tipo: "abrir-estudo", estudoId: "javascript:alert(1)", rotulo: "x" },
      { tipo: "ir", lugar: "conselho", rotulo: "Conselho" },          // lugar que não existe na nave agora
      { tipo: "ir", lugar: "estudos", rotulo: "Ver" },
      { tipo: "criar-estudo", tema: "ab", rotulo: "curto" },
      { tipo: "apagar-tudo", rotulo: "não" },
      { tipo: "ir", lugar: "estudos" },                                 // sem rótulo
      null, "texto",
    ], lugares)).toEqual([
      { tipo: "abrir-estudo", estudoId: id(7), rotulo: "Continuar: X" },
      { tipo: "ir", lugar: "estudos", rotulo: "Ver" },
    ]);
    expect(acoesValidas("nada", lugares)).toEqual([]);
    expect(acoesValidas(Array.from({ length: 30 }, () => ({ tipo: "ir", lugar: "estudos", rotulo: "Ver" })), lugares)).toHaveLength(LIMITE_ZAEON.acoes);
  });
  it("a instrução do prompt cita só os botões que existem", () => {
    const a = acoesDaZaeon({ estudos: [E(1, "Redes", 1, 3)], lugares: ["estudos"] });
    const t = instrucaoDeGuia(true, a);
    expect(t).toContain('"Continuar: Redes"'); expect(t).toContain('"Ver os meus estudos"'); expect(t).toContain("não prometa nenhuma outra ação");
    expect(instrucaoDeGuia(false, [])).toMatch(/ainda não tem estudos/);
  });
});
