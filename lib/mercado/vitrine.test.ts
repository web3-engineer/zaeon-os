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
