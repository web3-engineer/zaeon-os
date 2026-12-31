/** O parser fechado da descrição de cena 3D: o que o modelo escreve só chega ao visor se passar por aqui. */
import { describe, expect, it } from "vitest";
import { LIMITES, TIPOS_DE_FORMA, validarCena3D, type Cena3D } from "./cena";

const forma = (x: Record<string, unknown> = {}) => ({ tipo: "esfera", em: [0, 0, 0], gira: [0, 0, 0], tam: [1, 1, 1], cor: "#C0392B", ...x });
const parte = (id: string, x: Record<string, unknown> = {}) => ({ id, nome: `Parte ${id}`, texto: "O que é e o que faz.", vista: "fora", formas: [forma()], ...x });
const cena = (x: Record<string, unknown> = {}) => ({ titulo: "Coração", resumo: "Gire e toque nas partes.", vistas: [{ id: "fora", nome: "Por fora" }], partes: [parte("a"), parte("b"), parte("c")], ...x });
const boa = (x: unknown): Cena3D => { const r = validarCena3D(x); if (!r.ok) throw new Error(r.motivos.join(" | ")); return r.cena; };
const motivos = (x: unknown): string => { const r = validarCena3D(x); return r.ok ? "" : r.motivos.join(" | "); };

describe("validarCena3D", () => {
  it("aceita a cena bem escrita e a devolve reescrita: só os campos conhecidos, cor em minúsculas, padrões preenchidos", () => {
    const c = boa(cena({ lixo: "<script>", partes: [parte("a", { onClick: "alert(1)", formas: [{ tipo: "esfera", tam: [1, 2, 3], cor: "#C0392B", codigo: "x" }] }), parte("b"), parte("c")] }));
    expect(Object.keys(c).sort()).toEqual(["partes", "resumo", "titulo", "vistas"]);
    expect(Object.keys(c.partes[0]!).sort()).toEqual(["formas", "id", "nome", "texto", "vista"]);
    expect(c.partes[0]!.formas[0]).toEqual({ tipo: "esfera", em: [0, 0, 0], gira: [0, 0, 0], tam: [1, 2, 3], pontos: [], cor: "#c0392b", brilho: 0, espelha: false });
  });

  it("cada tipo de forma com as suas medidas: o certo passa, o errado diz o que falta", () => {
    const certas: Record<string, Record<string, unknown>> = {
      esfera: { tam: [1, 0.5, 0.5] }, caixa: { tam: [1, 2, 3] }, cilindro: { tam: [0, 1, 2] }, capsula: { tam: [0.2, 1] }, anel: { tam: [1, 0.1] },
      torno: { tam: [], pontos: [[0.5, 0], [0.8, 1]] }, placa: { tam: [0.05], pontos: [[0, 0], [1, 0], [0, 1]] }, tubo: { tam: [0.1], pontos: [[0, 0, 0], [1, 1, 0]] },
    };
    expect(Object.keys(certas).sort()).toEqual([...TIPOS_DE_FORMA].sort());
    for (const [tipo, x] of Object.entries(certas)) expect(motivos(cena({ partes: [parte("a", { formas: [forma({ tipo, ...x })] }), parte("b"), parte("c")] })), tipo).toBe("");
    const ruim = (f: Record<string, unknown>) => motivos(cena({ partes: [parte("a", { formas: [forma(f)] }), parte("b"), parte("c")] }));
    expect(ruim({ tipo: "malha" })).toContain("tipo de forma desconhecido");
    expect(ruim({ tipo: "caixa", tam: [1, 2] })).toContain(`"tam" pede 3`);
    expect(ruim({ tipo: "esfera", tam: [1, 0, 1] })).toContain("medida zero");
    expect(ruim({ tipo: "esfera", tam: [1, -1, 1] })).toContain("nenhum negativo");
    expect(ruim({ tipo: "tubo", tam: [0.1], pontos: [[0, 0, 0]] })).toContain(`"pontos" pede de 2`);
    expect(ruim({ tipo: "tubo", tam: [0.1], pontos: [[0, 0, 0], [0, 0, 0]] })).toContain("pontos repetidos");
    expect(ruim({ tipo: "placa", tam: [0.1], pontos: [[0, 0], [1, 0], [0, "1"]] })).toContain("cada ponto tem 2");
    expect(ruim({ tipo: "torno", tam: [], pontos: [[-1, 0], [1, 1]] })).toContain("raio negativo");
    expect(ruim({ cor: "red" })).toContain("#rrggbb");
    expect(ruim({ cor: "#fff; background:url(x)" })).toContain("#rrggbb");
  });

  it("giro em graus pode passar de 60 (deitar um cilindro é 90); posição fora do limite, número torto e texto no lugar de número não passam", () => {
    expect(motivos(cena({ partes: [parte("a", { formas: [forma({ gira: [90, -180, 270] })] }), parte("b"), parte("c")] }))).toBe("");
    for (const em of [[0, 0, LIMITES.coordenada + 1], [0, 0, Number.NaN], [0, 0, "1"], [0, 0], "0,0,0"]) {
      expect(motivos(cena({ partes: [parte("a", { formas: [forma({ em })] }), parte("b"), parte("c")] })), JSON.stringify(em)).toContain(`"em" são três números`);
    }
    expect(motivos(cena({ partes: [parte("a", { formas: [forma({ gira: [0, 0, 5000] })] }), parte("b"), parte("c")] }))).toContain(`"gira"`);
  });

  it("vistas e partes: ids limpos e únicos, vista que existe, nada vazio, dentro dos limites", () => {
    expect(motivos(cena({ vistas: [] }))).toContain(`falta "vistas"`);
    expect(motivos(cena({ vistas: [{ id: "Fora!", nome: "x" }] }))).toContain("vista sem");
    expect(motivos(cena({ vistas: [{ id: "a", nome: "A" }, { id: "b", nome: "B" }, { id: "c", nome: "C" }, { id: "d", nome: "D" }] }))).toContain("vistas demais");
    expect(motivos(cena({ vistas: [{ id: "fora", nome: "Fora" }, { id: "dentro", nome: "Dentro" }] }))).toContain(`a vista "dentro" ficou sem partes`);
    expect(motivos(cena({ partes: [parte("a"), parte("a"), parte("c")] }))).toContain("id repetido");
    expect(motivos(cena({ partes: [parte("a", { vista: "outra" }), parte("b"), parte("c")] }))).toContain("não existe");
    expect(motivos(cena({ partes: [parte("A B"), parte("b"), parte("c")] }))).toContain(`"id" em letras minúsculas`);
    expect(motivos(cena({ partes: [parte("a", { texto: "" }), parte("b"), parte("c")] }))).toContain(`falta "nome" ou "texto"`);
    expect(motivos(cena({ partes: [parte("a"), parte("b")] }))).toContain("poucas partes");
    expect(motivos(cena({ partes: Array.from({ length: LIMITES.partes + 1 }, (_, i) => parte(`p${i}`)) }))).toContain("partes demais");
    expect(motivos(cena({ partes: [parte("a", { formas: Array.from({ length: LIMITES.formasPorParte + 1 }, () => forma()) }), parte("b"), parte("c")] }))).toContain(`de 1 a ${LIMITES.formasPorParte} formas`);
    const cheia = Array.from({ length: 11 }, (_, i) => parte(`p${i}`, { formas: Array.from({ length: LIMITES.formasPorParte }, () => forma()) }));
    expect(motivos(cena({ partes: cheia }))).toContain("formas demais no total");
    expect(motivos(cena({ titulo: "" }))).toContain(`falta "titulo"`);
    for (const x of [null, [], "cena", 3]) expect(motivos(x)).toContain("não é um objeto JSON");
  });

  it("os textos saem limpos e cortados no tamanho; marcação fica como texto (quem escreve na tela é o React)", () => {
    const c = boa(cena({ titulo: `  Cora\u0000ção\n humano  ${"x".repeat(200)}`, partes: [parte("a", { nome: "<b>Aorta</b>", texto: "t".repeat(900) }), parte("b"), parte("c")] }));
    expect(c.titulo.startsWith("Cora ção humano")).toBe(true);
    expect(c.titulo.length).toBe(LIMITES.titulo);
    expect(c.partes[0]!.nome).toBe("<b>Aorta</b>");
    expect(c.partes[0]!.texto.length).toBe(LIMITES.texto);
  });
});
