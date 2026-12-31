import { describe, expect, it } from "vitest";
import { CONFERE, campoDoExperimento, encaminhamentoEmTexto } from "./campoDoExperimento";

describe("campo de um experimento", () => {
  it("escolhe a área pelas palavras, sem acento nem maiúscula, e aceita plural", () => {
    const e = campoDoExperimento("Vamos TREINAR um classificador por 20 épocas e medir a acurácia no dataset de validação.");
    expect(e).toMatchObject({ escolhidos: ["ml"], motivo: "claro" }); expect(e.ranking[0]).toEqual({ campo: "ml", pontos: 5, termos: ["treinar", "dataset", "epoca", "acuracia", "classificador"] });
    expect(campoDoExperimento("Cultura de bactérias com PCR para ver a expressão gênica de duas proteínas.").escolhidos).toEqual(["biologia"]);
    expect(campoDoExperimento("Titulação de uma solução ácida para achar a concentração; pH medido a cada adição.").escolhidos).toEqual(["quimica"]);
    expect(campoDoExperimento("Medir o período de um pêndulo e estimar a aceleração da gravidade, com atrito desprezado.").escolhidos).toEqual(["fisica"]);
  });
  it("duas áreas próximas aparecem juntas; pouco sinal vira incerto em vez de chute", () => {
    const d = campoDoExperimento("Treinar um modelo num dataset e comparar com regressão; testar a hipótese com ANOVA.");
    expect(d.motivo).toBe("dividido"); expect([...d.escolhidos].sort()).toEqual(["estatistica", "ml"]);
    expect(campoDoExperimento("Treinar um modelo e comparar com regressão; testar a hipótese com ANOVA sobre a amostra.")).toMatchObject({ escolhidos: ["estatistica"], motivo: "claro" });
    expect(campoDoExperimento("Quero testar uma ideia nova com meus colegas.")).toMatchObject({ escolhidos: [], motivo: "incerto" }); expect(campoDoExperimento("Usei um modelo.")).toMatchObject({ motivo: "incerto" }); expect(campoDoExperimento("")).toMatchObject({ motivo: "incerto" });
    expect(campoDoExperimento("O molho da massa ficou pronto e a amostragem do som do filme, a pH.D. gostou.").motivo).toBe("incerto");
  });
  it("o texto traz as palavras que decidiram e a lista de conferência de cada área", () => {
    const t = encaminhamentoEmTexto(campoDoExperimento("Titulação de uma solução para achar a concentração."));
    expect(t.startsWith("Área: Química.\n\nQuímica (pelas palavras: solucao, titulacao, concentracao)\n- [ ] A reação está balanceada")).toBe(true); expect(t.match(/- \[ \]/g)).toHaveLength(CONFERE.quimica.length);
    const d = encaminhamentoEmTexto(campoDoExperimento("Treinar um modelo num dataset e comparar com regressão; testar a hipótese com ANOVA.")); expect(d).toMatch(/^O experimento fica entre .+ e .+\.\n/); expect(d.match(/- \[ \]/g)).toHaveLength(8);
    expect(encaminhamentoEmTexto(campoDoExperimento("nada"))).toMatch(/^Não deu para dizer a área/);
  });
});
