/** Marketplace · o curso de autor publicado vira card da vitrine (com o selo da trilha e o preço em US$). */
import { describe, it, expect } from "vitest";
import { cursoAutorParaUI } from "./vitrine";
import { MODULOS_OK } from "./cursoAutor.test";

describe("cursoAutorParaUI", () => {
  it("card de curso com selo, preço em US$ e o slug pra comprar", () => {
    const it_ = cursoAutorParaUI({ id: "c", slug: "contas", titulo: "Contas na Solana", resumo: "Do zero", cursoId: "solana-basico", precoUsd: 7, modulos: { modulos: MODULOS_OK }, autorId: "a" }, "Ana");
    expect(it_).toMatchObject({
      id: "curso-autor-contas", tipo: "curso", titulo: "Contas na Solana", subtitulo: "Do zero", autor: "Ana", preco: 0, precoUsd: 7,
      cursoAutor: { slug: "contas" }, selos: { autorVerificado: "Solana Blockchain Basics" },
    });
    expect(it_.entrega).toEqual(["3 módulos com prova", "credencial de conclusão na Solana"]);
  });
});

describe("cursoEstudoParaUI", () => {
  it("card do curso do estudo: selo dos agentes, preço em US$, as lições contadas e o slug pra comprar", async () => {
    const { cursoEstudoParaUI } = await import("./vitrine");
    const arvore = [{ id: "m1", tipo: "modulo", titulo: "M", filhos: [
      { id: "l1", tipo: "licao", titulo: "L1", filhos: [{ id: "p", tipo: "pasta", titulo: "P", filhos: [] }] },
      { id: "l2", tipo: "licao", titulo: "L2", filhos: [] },
    ] }];
    const it_ = cursoEstudoParaUI({ slug: "fisica-x7k2", titulo: "Física", resumo: "Do zero", precoUsd: 9, arvore, autorId: "a" }, "Ana");
    expect(it_).toMatchObject({
      id: "curso-estudo-fisica-x7k2", tipo: "curso", modelo: "livro", titulo: "Física", subtitulo: "Do zero", autor: "Ana", preco: 0, precoUsd: 9,
      cursoEstudo: { slug: "fisica-x7k2" }, selos: { revisadoPorAgentes: true },
    });
    expect(it_.entrega).toEqual(["2 lições revisadas por agentes, com prova", "credencial de conclusão na Solana"]);
    expect(it_.tags).toEqual(["curso", "devnet", "revisado por agentes"]);
    expect(it_.cursoAutor).toBeUndefined();
    // árvore estranha não quebra: 0 lições, sem resumo usa o nome do autor
    const vazio = cursoEstudoParaUI({ slug: "x", titulo: "X", resumo: "", precoUsd: 5, arvore: "lixo", autorId: "a" }, "Ana");
    expect(vazio.entrega[0]).toBe("0 lições revisadas por agentes, com prova");
    expect(vazio.subtitulo).toContain("Ana");
  });
});
