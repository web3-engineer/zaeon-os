import { describe, expect, it } from "vitest";
import { MAX_PASSOS, comPassoNovo, ficaComAResposta, passosTerminados, type Passo } from "./tarefas";

describe("passos do turno, um rótulo de cada vez", () => {
  it("o passo novo entra em curso e os anteriores ficam feitos; vazio ou repetido não muda nada", () => {
    let p = comPassoNovo(undefined, " Entendendo  o pedido ");
    expect(p).toEqual([{ rotulo: "Entendendo o pedido", estado: "fazendo" }]);
    p = comPassoNovo(p, "Entendendo o pedido"); p = comPassoNovo(p, "  "); p = comPassoNovo(p, "Buscando fontes"); p = comPassoNovo(p, "Escrevendo");
    expect(p).toEqual([{ rotulo: "Entendendo o pedido", estado: "feito" }, { rotulo: "Buscando fontes", estado: "feito" }, { rotulo: "Escrevendo", estado: "fazendo" }]);
  });
  it("não altera a lista recebida e respeita o teto, ficando com os mais novos", () => {
    const antes: Passo[] = [{ rotulo: "a", estado: "fazendo" }]; comPassoNovo(antes, "b"); expect(antes).toEqual([{ rotulo: "a", estado: "fazendo" }]);
    let p: Passo[] = []; for (let i = 0; i < 40; i++) p = comPassoNovo(p, `passo ${i}`);
    expect(p.length).toBe(MAX_PASSOS); expect(p[p.length - 1]).toEqual({ rotulo: "passo 39", estado: "fazendo" }); expect(p.filter((x) => x.estado === "fazendo").length).toBe(1);
  });
  it("no fim do turno nenhum passo fica em curso, e sem passos não inventa lista", () => {
    expect(passosTerminados(comPassoNovo(comPassoNovo([], "a"), "b"))).toEqual([{ rotulo: "a", estado: "feito" }, { rotulo: "b", estado: "feito" }]);
    expect(passosTerminados(undefined)).toBeUndefined(); expect(passosTerminados([])).toBeUndefined();
  });
  it("aparece a partir do segundo passo enquanto trabalha; pronta, só fica com resposta de vários passos", () => {
    const n = (k: number) => Array.from({ length: k }, (_, i) => ({ rotulo: `p${i}`, estado: "feito" as const }));
    expect(ficaComAResposta(undefined, true)).toBe(false); expect(ficaComAResposta(n(1), true)).toBe(false); expect(ficaComAResposta(n(2), true)).toBe(true);
    expect(ficaComAResposta(n(2), false)).toBe(false); expect(ficaComAResposta(n(3), false)).toBe(true);
  });
});
