import { describe, expect, it } from "vitest";
import { ALTURA_PADRAO_CARD, FOLGA_NOVO, aplicarOps, lugarLivre, numerosDosCards, proximoNum, sanitizarCard, type CardEstudo } from "./board";
import { cardsDoPercurso } from "./harness";

// #901 itens 01 e 02: o número fixo do carimbo e o lugar livre do card novo
const card = (id: string, tipo: CardEstudo["tipo"], extra: Partial<CardEstudo> = {}): CardEstudo => ({ id, tipo, x: 0, y: 0, w: 260, ...extra });

describe("número do carimbo (#901 item 01)", () => {
  it("o sanitizador guarda o num (inteiro de 1 a 999) e descarta o inválido", () => {
    expect(sanitizarCard({ id: "n1", tipo: "nota", x: 0, y: 0, num: 7 })?.num).toBe(7);
    expect(sanitizarCard({ id: "n1", tipo: "nota", x: 0, y: 0, num: 2.6 })?.num).toBe(3);
    expect(sanitizarCard({ id: "n1", tipo: "nota", x: 0, y: 0, num: 5000 })?.num).toBe(999);
    expect(sanitizarCard({ id: "n1", tipo: "nota", x: 0, y: 0, num: "3" })?.num).toBeUndefined();
    expect(sanitizarCard({ id: "n1", tipo: "nota", x: 0, y: 0 })).not.toHaveProperty("num");
  });
  it("aplicarOps mantém o num que o cliente mandou", () => {
    const out = aplicarOps([], { upsert: [{ id: "n1", tipo: "nota", x: 0, y: 0, num: 4 }] });
    expect(out[0]!.num).toBe(4);
  });
  it("conta por tipo: a nota e a pergunta começam do 1 cada uma", () => {
    const ns = numerosDosCards([card("e", "estudo"), card("n", "nota"), card("q", "pergunta"), card("n2", "nota")]);
    expect([ns.get("e"), ns.get("n"), ns.get("q"), ns.get("n2")]).toEqual([1, 1, 1, 2]);
  });
  it("apagar um card não muda o número gravado dos outros", () => {
    const antes = [card("a", "nota", { num: 1 }), card("b", "nota", { num: 2 }), card("c", "nota", { num: 3 })];
    const depois = antes.filter((c) => c.id !== "a");
    expect(numerosDosCards(depois).get("b")).toBe(2);
    expect(numerosDosCards(depois).get("c")).toBe(3);
  });
  it("o card sem num (antigo ou gerado) ganha o menor número livre, sem repetir um gravado", () => {
    const ns = numerosDosCards([card("velho", "percurso"), card("novo", "percurso", { num: 1 }), card("outro", "percurso")]);
    expect(ns.get("novo")).toBe(1);
    expect(ns.get("velho")).toBe(2);
    expect(ns.get("outro")).toBe(3);
  });
  it("dois cards com o mesmo num gravado não ficam com o mesmo número na tela", () => {
    const ns = numerosDosCards([card("a", "nota", { num: 1 }), card("b", "nota", { num: 1 })]);
    expect(new Set([ns.get("a"), ns.get("b")]).size).toBe(2);
  });
  it("o próximo número é um a mais que o maior do tipo", () => {
    expect(proximoNum([], "nota")).toBe(1);
    expect(proximoNum([card("a", "nota", { num: 1 }), card("b", "nota", { num: 5 }), card("e", "estudo", { num: 9 })], "nota")).toBe(6);
  });
});

describe("lugar do card novo (#901 item 02)", () => {
  const sobrepoe = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  it("usa o ponto pedido quando está livre", () => {
    expect(lugarLivre([card("a", "nota", { x: 900, y: 900 })], 100, 100, { w: 260 })).toEqual({ x: 100, y: 100 });
  });
  it("com card no lugar, o retângulo do novo não encosta em NENHUM card (revisão do #903)", () => {
    const cs = [card("a", "nota", { x: 100, y: 100 }), card("b", "nota", { x: 400, y: 100 }), card("c", "nota", { x: 100, y: 300 })];
    const l = lugarLivre(cs, 100, 100, { w: 260 });
    for (const c of cs) expect(sobrepoe({ ...l, w: 260 + FOLGA_NOVO, h: ALTURA_PADRAO_CARD + FOLGA_NOVO }, { x: c.x, y: c.y, w: c.w, h: ALTURA_PADRAO_CARD })).toBe(false);
  });
  it("usa a altura medida de cada card", () => {
    const alto = card("a", "nota", { x: 100, y: 100 });
    const l = lugarLivre([alto], 100, 100, { w: 260 }, () => 600);
    expect(sobrepoe({ ...l, w: 260, h: ALTURA_PADRAO_CARD }, { x: 100, y: 100, w: 260, h: 600 })).toBe(false);
  });
  it("fica perto de onde a pessoa pediu (não manda o card pra longe)", () => {
    const l = lugarLivre([card("a", "nota", { x: 100, y: 100 })], 100, 100, { w: 260 });
    expect(Math.hypot(l.x - 100, l.y - 100)).toBeLessThan(400);
  });
});

describe("número dos cards gerados (revisão do #903)", () => {
  it("os passos do percurso saem com num, seguindo os que já existem", () => {
    const estudo = card("e", "estudo", { x: 1000, y: 0, w: 380, titulo: "Estatística" });
    const cs = cardsDoPercurso(estudo, [estudo, card("p0", "percurso", { num: 4 })], [{ label: "A" }, { label: "B" }]);
    expect(cs.map((c) => c.num)).toEqual([5, 6]);
  });
});
