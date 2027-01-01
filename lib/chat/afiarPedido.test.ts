import { describe, expect, it } from "vitest";
import { lerPedido, montarPedido, mudou, resumoDaLeitura } from "./afiarPedido";

describe("afiar o pedido", () => {
  it("acha o que o pedido já diz e o que falta, olhando as palavras", () => {
    const vago = lerPedido("Explique a fotossíntese"); expect(vago.tem).toEqual([]); expect(vago.falta).toEqual(["quem", "paraque", "formato", "tamanho", "fontes"]); expect(resumoDaLeitura(vago)).toBe("O pedido não diz 5 de 5 pontos que costumam mudar a resposta.");
    const cheio = lerPedido("Sou aluna do 2º ano e preciso apresentar um seminário: explique a fotossíntese em tópicos, em até 200 palavras, com referências de livros didáticos.");
    expect(cheio.falta).toEqual([]); expect(resumoDaLeitura(cheio)).toBe("O pedido já diz os cinco pontos que eu procuro.");
    expect(lerPedido("Faça uma tabela curta comparando mitose e meiose").tem).toEqual(["formato", "tamanho"]); expect(lerPedido("Quais artigos dos últimos 5 anos tratam de CRISPR?").tem).toEqual(["fontes"]);
    expect(lerPedido("Qual a forma atual do mapamundi?").tem).toEqual([]); // "forma" e "mapamundi" não são "formato" nem "mapa"
    expect(resumoDaLeitura(lerPedido("  "))).toBe("Escreva o pedido na caixa de mensagem para eu olhar.");
  });
  it("avisa pedido curto demais, perguntas demais e pedido que aponta para fora dele", () => {
    expect(lerPedido("me ajuda").avisos).toEqual(["O pedido tem só 2 palavras: quase tudo vai ser suposto."]);
    expect(lerPedido("O que é entropia? E entalpia? E energia livre de Gibbs?").avisos).toEqual(["Há 3 perguntas num pedido só: uma por vez costuma render mais."]);
    expect(lerPedido("Isso está certo mesmo?").avisos).toEqual(["O pedido começa apontando para algo que não está nele: diga o que é."]); expect(lerPedido("Explique a segunda lei da termodinâmica").avisos).toEqual([]);
  });
  it("monta o pedido sem mexer na frase da pessoa: uma linha por ponto respondido, na ordem da casa", () => {
    const t = "Explique a fotossíntese";
    expect(montarPedido(t, {})).toBe(t); expect(mudou(t, { quem: "   " })).toBe(false);
    expect(montarPedido(`  ${t}  `, { tamanho: "até 150 palavras", quem: " alunos do\n9º ano ", fontes: "" })).toBe("Explique a fotossíntese\n\nPara quem: alunos do 9º ano\nTamanho: até 150 palavras");
    expect(mudou(t, { formato: "tópicos" })).toBe(true); expect(montarPedido(t, { formato: "x".repeat(500) }).length).toBe(t.length + 2 + "Formato: ".length + 200);
    expect(lerPedido(montarPedido(t, { tamanho: "uma página", quem: "minha avó" })).falta).toEqual(["paraque", "formato", "fontes"]); // a linha que eu mesmo escrevi conta, com qualquer resposta
    expect(lerPedido(montarPedido(t, { quem: "alunos do 9º ano", paraque: "prova", formato: "tópicos", tamanho: "curto", fontes: "livro didático" })).falta).toEqual([]);
  });
});
