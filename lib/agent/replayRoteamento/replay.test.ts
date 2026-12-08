import { describe, it, expect } from "vitest";
import arquivo from "./casos.json";
import { validarCasos, conferirSemRede, conferirAoVivo, textoDoCaso, type Caso } from "./replay";

// O CI roda isto a cada PR: um erro de roteamento confirmado não volta por mudança no roteador, nas regras ou no prompt.
const casos = arquivo.casos as Caso[];

describe("casos.json", () => {
  it("formato válido (ids únicos, intenções que existem)", () => {
    expect(validarCasos(casos)).toEqual([]);
    expect(casos.length).toBeGreaterThan(0);
  });

  it("o validador pega o que estiver errado", () => {
    const ruins = [
      { id: "a", mensagem: "oi", esperado: "conversa" },
      { id: "a", mensagem: "oi", esperado: "conversa" },
      { id: "b", mensagem: "", esperado: "nao_existe" },
      { id: "c", mensagem: "x", esperado: "conversa", naoPode: ["conversa"] },
    ];
    const erros = validarCasos(ruins);
    expect(erros).toEqual(
      expect.arrayContaining([
        "a: id repetido",
        "b: sem mensagem",
        'b: esperado "nao_existe" não é intenção',
        "c: esperado está em naoPode",
      ]),
    );
  });
});

describe("replay sem rede (regras fixas, fallback offline, portão do gráfico)", () => {
  it.each(casos.map((c) => [c.id, c] as const))("%s", (_id, c) => {
    expect(conferirSemRede(c)).toEqual([]);
  });

  it("a continuação do caso do dono é colada na pergunta anterior", () => {
    const dono = casos.find((c) => c.id === "dono-2026-12-07")!;
    expect(textoDoCaso(dono)).toBe("voce consegue ler documentos e buscar na internet?");
  });

  it("um caso que regrediu aparece como problema", () => {
    const quebrado: Caso = { id: "x", mensagem: "você consegue ler pdf?", esperado: "pesquisar_fontes", heuristica: true };
    expect(conferirSemRede(quebrado).join(" ")).toMatch(/regra fixa deu sobre_a_aura/);
  });
});

describe("replay ao vivo (o classify real entra pela revisão noturna)", () => {
  it("conta falhas, aceita alternativas e não leva a frase no resultado", async () => {
    const r = await conferirAoVivo(
      [
        { id: "ok", mensagem: "m1", esperado: "conversa" },
        { id: "alt", mensagem: "m2", esperado: "duvida_rapida", tambemAceita: ["explicar_conceito"] },
        { id: "ruim", mensagem: "m3", esperado: "sobre_a_aura" },
        { id: "caiu", mensagem: "m4", esperado: "conversa" },
      ],
      async (t) => {
        if (t === "m4") throw new Error("embedding fora");
        return { intent: t === "m1" ? "conversa" : t === "m2" ? "explicar_conceito" : "pesquisar_fontes", via: "knn" };
      },
    );
    expect(r).toMatchObject({ total: 4, passaram: 2 });
    expect(r.falhas).toEqual([
      { id: "ruim", esperado: "sobre_a_aura", obtido: "pesquisar_fontes", via: "knn" },
      { id: "caiu", esperado: "conversa", obtido: null, erro: "embedding fora" },
    ]);
    expect(JSON.stringify(r)).not.toMatch(/m[1-4]/);
  });
});
