import { describe, expect, it } from "vitest";
import { leituraEmTexto, lerCorrida } from "./sinaisDaCorrida";

const linhas = (vs: (number | string)[], nome = "loss") => vs.map((v, i) => `step=${i} ${nome}=${v}`).join("\n");
describe("sinais de uma corrida de experimento", () => {
  it("corrida saudável não acusa nada e lista as séries", () => {
    const l = lerCorrida("epoch: 1, loss: 0.92, acc: 0.41\nepoch: 2, loss: 0.61, acc: 0.63\nepoch: 3, loss: 0.48, acc: 0.71\n");
    expect(l).toMatchObject({ sinais: [], pararNaLinha: null, linhas: 3 }); expect(l.series).toEqual([{ nome: "epoch", pontos: 3 }, { nome: "loss", pontos: 3 }, { nome: "acc", pontos: 3 }]);
    expect(leituraEmTexto(l)).toBe("Nenhum sinal de problema nas séries lidas.\nSéries lidas: epoch (3), loss (3), acc (3).\n");
  });
  it("NaN e infinito barram na linha em que aparecem", () => {
    const l = lerCorrida(linhas([0.9, 0.7, "nan", "nan", 0.1]) + "\ngrad_norm=-inf");
    expect(l.sinais).toEqual([{ serie: "loss", gravidade: "barra", linha: 3, texto: "loss virou NaN. Daqui em diante os números não valem." }, { serie: "grad_norm", gravidade: "barra", linha: 6, texto: "grad_norm virou infinito. Daqui em diante os números não valem." }]);
    expect(l.pararNaLinha).toBe(3); expect(leituraEmTexto(l).split("\n")[0]).toBe("A corrida devia ter parado na linha 3 de 6; 3 linhas vieram depois.");
  });
  it("perda que explode barra; subir cinco vezes seguidas pede atenção; cair e oscilar não", () => {
    expect(lerCorrida(linhas([1, 0.5, 0.2, 0.3, 4.5, 80])).sinais).toEqual([{ serie: "loss", gravidade: "barra", linha: 5, texto: "loss explodiu: chegou a 4,5, mais de dez vezes o menor valor visto (0,2)." }]);
    expect(lerCorrida(linhas([1, 0.5, 0.51, 0.52, 0.53, 0.54, 0.55, 0.56], "val_loss")).sinais).toEqual([{ serie: "val_loss", gravidade: "atencao", linha: 7, texto: "val_loss subiu cinco vezes seguidas." }]);
    expect(lerCorrida(linhas([1, 0.5, 0.6, 0.4, 0.45, 0.3])).sinais).toEqual([]); expect(lerCorrida(linhas([5, 9, 30, 60], "reward")).sinais).toEqual([]);
  });
  it("métrica de 0 a 1 fora da faixa barra, mas porcentagem passa; série parada pede atenção; contadores ficam de fora", () => {
    expect(lerCorrida(linhas([0.4, 1.3], "accuracy")).sinais).toEqual([]); expect(lerCorrida(linhas([41, 63.5, 99], "acc")).sinais).toEqual([]);
    expect(lerCorrida(linhas([0.4, -0.2], "f1")).sinais).toEqual([{ serie: "f1", gravidade: "barra", linha: 2, texto: "f1 deu -0,2, fora da faixa de 0 a 1. A conta da métrica está errada." }]);
    expect(lerCorrida(linhas([0.4, 140], "f1")).sinais[0]).toMatchObject({ gravidade: "barra", linha: 2 });
    expect(lerCorrida(linhas([0.1, 0.1, 0.1, 0.1, 0.1, 0.1], "acc")).sinais).toEqual([{ serie: "acc", gravidade: "atencao", linha: 5, texto: "acc não mudou em 6 leituras (0,1). O modelo pode não estar aprendendo." }]);
    expect(lerCorrida("lr=0.001\nlr=0.001\nlr=0.001\nlr=0.001\nlr=0.001").sinais).toEqual([]);
    expect(leituraEmTexto(lerCorrida("sem números aqui"))).toBe("Não achei nenhum par nome=valor no registro.\n"); expect(lerCorrida("versao=1.2.3 arquivo=a.b").series).toEqual([]);
  });
});
