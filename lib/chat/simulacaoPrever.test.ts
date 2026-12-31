import { describe, expect, it } from "vitest";
import { parseSimulacao, valoresIniciais, type SimulacaoSpec } from "./simulacao";
import { montarPrevisao } from "./simulacaoPrever";

const spec = (o: unknown): SimulacaoSpec => { const r = parseSimulacao(JSON.stringify(o)); if (!r.ok) throw new Error(r.erro); return r.spec; };
const RETA = spec({ titulo: "Reta", x: { rotulo: "Tempo", unidade: "s", faixa: [0, 10] }, y: { rotulo: "Espaço", unidade: "m" }, parametros: [{ nome: "v", rotulo: "Velocidade", unidade: "m/s", min: 0, max: 10, valor: 2 }, { nome: "s0", rotulo: "Posição inicial", unidade: "m", min: 0, max: 50, valor: 40 }], curvas: [{ expr: "s0 + v*x", rotulo: "Espaço" }] });
describe("prever antes de mexer", () => {
  it("roda pelos controles, muda 40% da faixa para o lado com mais espaço e sabe a resposta", () => {
    const v = valoresIniciais(RETA);
    expect(montarPrevisao(RETA, v, 5, 0)).toMatchObject({ parametro: { nome: "v" }, de: 2, para: 6, curva: 0, antes: 50, depois: 70, resposta: "sobe" });
    expect(montarPrevisao(RETA, v, 5, 1)).toMatchObject({ parametro: { nome: "s0" }, de: 40, para: 20, antes: 50, depois: 30, resposta: "desce" });
    expect(montarPrevisao(RETA, v, 5, 2)).toMatchObject({ parametro: { nome: "v" }, para: 0, resposta: "desce" });   // segunda volta: sentido invertido (2 − 4 pára no mínimo)
    expect(montarPrevisao(RETA, v, 0, 0)).toMatchObject({ antes: 40, depois: 40, resposta: "igual" });                 // em t = 0 a velocidade não muda o espaço
  });
  it("pula a curva sem valor no ponto e o controle que não tem para onde ir; sem nada, null", () => {
    const raiz = spec({ titulo: "", x: { rotulo: "x", unidade: "", faixa: [-4, 4] }, y: { rotulo: "y", unidade: "" }, parametros: [{ nome: "a", rotulo: "a", unidade: "", min: 1, max: 5, valor: 1 }], curvas: [{ expr: "sqrt(x)", rotulo: "raiz" }, { expr: "a*x", rotulo: "reta" }] });
    expect(montarPrevisao(raiz, { a: 1 }, -2, 0)).toMatchObject({ curva: 1, para: 2.6, antes: -2, resposta: "desce" });
    const so = spec({ titulo: "", x: { rotulo: "x", unidade: "", faixa: [-4, 4] }, y: { rotulo: "y", unidade: "" }, parametros: [{ nome: "a", rotulo: "a", unidade: "", min: 1, max: 5, valor: 1 }], curvas: [{ expr: "a*sqrt(x)", rotulo: "raiz" }] });
    expect(montarPrevisao(so, { a: 1 }, -2, 0)).toBeNull(); expect(montarPrevisao({ ...RETA, parametros: [] }, {}, 5, 0)).toBeNull();
  });
});
