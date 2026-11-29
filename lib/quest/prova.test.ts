import { describe, it, expect } from "vitest";
import { provaPublica, corrigirProva } from "./prova";
import type { LicaoCurada } from "@/lib/forja/licaoCurada";

const L: LicaoCurada = {
  estudo: "texto",
  prova: [
    { tipo: "escolha", enunciado: "A?", opcoes: [{ texto: "a", correta: false, explicacao: "eA" }, { texto: "b", correta: true, explicacao: "eB" }], pontos: 1 },
    { tipo: "escolha", enunciado: "B?", opcoes: [{ texto: "x", correta: true, explicacao: "eX" }, { texto: "y", correta: false, explicacao: "eY" }], pontos: 1 },
    { tipo: "escolha", enunciado: "C?", opcoes: [{ texto: "1", correta: false, explicacao: "e1" }, { texto: "2", correta: true, explicacao: "e2" }], pontos: 1 },
    { tipo: "escrita", enunciado: "D?", aceitas: ["proof of history", "poh"], pontos: 2 },
  ],
  desafio: { tipo: "escrita", enunciado: "desafio", aceitas: ["x"] },
  sandbox: { tipo: "javascript", inicial: "", teste: "" },
} as unknown as LicaoCurada;

const tudoCerto = [{ i: 0, opcao: 1 }, { i: 1, opcao: 0 }, { i: 2, opcao: 1 }, { i: 3, texto: "  PROOF of history " }];

describe("corrigirProva", () => {
  it("tudo certo → aprovado; peso da escrita = 2", () => {
    expect(corrigirProva(L, tudoCerto)).toMatchObject({ acertos: 5, total: 5, aprovado: true });
  });
  it("3 escolhas certas e a escrita errada → 3/5 = 60% → reprovado", () => {
    const r = corrigirProva(L, [...tudoCerto.slice(0, 3), { i: 3, texto: "tower bft" }]);
    expect(r).toMatchObject({ acertos: 3, total: 5, aprovado: false });
  });
  it("80% exatos passa (4/5)", () => {
    const r = corrigirProva(L, [{ i: 0, opcao: 0 }, { i: 1, opcao: 0 }, { i: 2, opcao: 1 }, { i: 3, texto: "poh" }]);
    expect(r).toMatchObject({ acertos: 4, total: 5, aprovado: true });
  });
  it("escrita vazia nunca conta; opção fora do intervalo é errada; respostas malformadas não quebram", () => {
    const r = corrigirProva(L, [{ i: 0, opcao: 9 }, { i: 3, texto: "" }, "lixo", null, { i: "x" }]);
    expect(r.acertos).toBe(0);
    expect(corrigirProva(L, "nada").acertos).toBe(0);
  });
  it("i repetido: vale a primeira resposta", () => {
    const r = corrigirProva(L, [{ i: 0, opcao: 0 }, { i: 0, opcao: 1 }, { i: 1, opcao: 0 }, { i: 2, opcao: 1 }, { i: 3, texto: "poh" }]);
    expect(r.porQuestao[0]).toMatchObject({ certa: false });
  });
  it("aprovado: a explicação devolvida é só a da opção ESCOLHIDA; escrita não devolve explicação nem as aceitas", () => {
    const r = corrigirProva(L, [{ i: 0, opcao: 0 }, { i: 1, opcao: 0 }, { i: 2, opcao: 1 }, { i: 3, texto: "poh" }]);
    expect(r.aprovado).toBe(true);
    expect(r.porQuestao[0]).toEqual({ i: 0, certa: false, explicacao: "eA" });
    expect(JSON.stringify(r)).not.toContain("eB");
    expect(r.porQuestao[3]).toEqual({ i: 3, certa: true });
    expect(JSON.stringify(r)).not.toContain("proof of history");
  });
});

describe("provaPublica", () => {
  it("sem gabarito, sem explicações, sem desafio nem sandbox", () => {
    const p = provaPublica(L);
    const s = JSON.stringify(p);
    for (const k of ["correta", "explicacao", "aceitas", "desafio", "sandbox", "eA", "proof of history"]) expect(s).not.toContain(k);
    expect(p.prova[0]).toEqual({ tipo: "escolha", enunciado: "A?", opcoes: ["a", "b"], pontos: 1 });
    expect(p.prova[3]).toEqual({ tipo: "escrita", enunciado: "D?", pontos: 2 });
    expect(p.estudo).toBe("texto");
  });
});

describe("revisão final P3", () => {
  const W: LicaoCurada = { estudo: "", prova: [{ tipo: "escrita", enunciado: "Linguagem?", aceitas: ["rust"], pontos: 2 }, { tipo: "escrita", enunciado: "Programa?", aceitas: ["system program"], pontos: 2 }] } as unknown as LicaoCurada;
  it("palavra inteira: 'trust' não vale 'rust'; 'em rust' vale; 'ecosystem program' não vale 'system program'", () => {
    expect(corrigirProva(W, [{ i: 0, texto: "trust" }]).acertos).toBe(0);
    expect(corrigirProva(W, [{ i: 0, texto: "em Rust" }]).acertos).toBe(2);
    expect(corrigirProva(W, [{ i: 1, texto: "ecosystem program" }]).acertos).toBe(0);
  });
  it("resposta escrita com mais de 6 palavras não vale (sem 'enfiar' todas as respostas numa só)", () => {
    expect(corrigirProva(W, [{ i: 0, texto: "lamport system program 1232 rust bubblegum votor revoke" }]).acertos).toBe(0);
  });
  it("reprovou → só a nota: nenhuma questão diz se acertou (sem eliminar opções por tentativa)", () => {
    const r = corrigirProva(L, [{ i: 0, opcao: 1 }]);
    expect(r.aprovado).toBe(false);
    expect(r.porQuestao).toEqual([]);
  });
});
