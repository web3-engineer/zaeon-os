// #909 item 7: passos gerados (cardsDoPercurso) não nascem em cima de cards já existentes no board
import { describe, expect, it } from "vitest";
import { alturaEstimada, cardsDoPercurso } from "./harness";
import { sanitizarCard, type CardEstudo } from "./board";

const encostam = (a: CardEstudo, b: CardEstudo) => {
  const ha = alturaEstimada(a), hb = alturaEstimada(b);
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + hb && b.y < a.y + ha;
};

describe("#909 item 7 · passos gerados desviam de cards existentes", () => {
  it("quando já existe um card (ex.: Pergunta Q-01) à esquerda do estudo, a coluna de passos se desloca sem sobrepor", () => {
    const estudo: CardEstudo = { id: "e2", tipo: "estudo", x: 1000, y: 400, w: 380, titulo: "Python básico" };
    // posição padrão do 1º passo seria x = 1000 - 90 - 300 = 610, y = 400 — exatamente onde está Q-01
    const pergunta: CardEstudo = { id: "q1", tipo: "pergunta", x: 610, y: 400, w: 260, titulo: "O que é regressão linear?" };
    const passos = [
      { label: "Definir requisitos", corpo: "Entrada, processamento e saída." },
      { label: "Esboçar algoritmo", corpo: "Fluxograma inicial." },
      { label: "Implementar script", corpo: "Código em Python." },
    ];

    const gerados = cardsDoPercurso(estudo, [estudo, pergunta], passos, "u1");
    expect(gerados).toHaveLength(3);
    for (const c of gerados) {
      expect(c.pai).toBe("e2");
      expect(c.x + c.w).toBeLessThan(estudo.x);
      expect(encostam(c, pergunta)).toBe(false);
      expect(encostam(c, estudo)).toBe(false);
      expect(sanitizarCard(c)).toEqual(c);
    }
    // passos continuam um embaixo do outro sem sobreposição entre si
    for (let i = 1; i < gerados.length; i++) {
      expect(gerados[i]!.y).toBeGreaterThanOrEqual(gerados[i - 1]!.y + alturaEstimada(gerados[i - 1]!));
    }
  });

  it("quando uma coluna longa de outro estudo ocupa a esquerda inteira, desloca a coluna nova ainda mais à esquerda", () => {
    const estudo: CardEstudo = { id: "e2", tipo: "estudo", x: 1000, y: 400, w: 380, titulo: "Python básico" };
    const bloqueio: CardEstudo[] = Array.from({ length: 6 }, (_, i) => ({
      id: `p-old-${i}`, tipo: "percurso" as const, x: 610, y: 100 + i * 240, w: 300, titulo: `Passo antigo ${i + 1}`,
    }));
    const gerados = cardsDoPercurso(estudo, [estudo, ...bloqueio], [{ label: "A" }, { label: "B" }], "u1");
    expect(gerados).toHaveLength(2);
    for (const c of gerados) {
      expect(c.x + c.w).toBeLessThan(estudo.x);
      for (const b of bloqueio) expect(encostam(c, b)).toBe(false);
    }
  });
});
