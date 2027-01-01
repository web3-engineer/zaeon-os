import { describe, expect, it } from "vitest";
import { NOMES, lerPlano, listaEmMarkdown } from "./reprodutibilidade";

const BOM = "Comparamos com a linha de base publicada em 2023. O conjunto de dados vem do repositório público, versão de março. Usamos 480 participantes, pelo cálculo de poder. Os grupos foram randomizados. Cada condição teve 5 execuções com sementes 1 a 5. O desfecho principal é a acurácia. Relatamos média ± desvio-padrão e intervalo de confiança de 95%. Rodamos em Python, versão 3.11. O código está disponível no GitHub. A hipótese e os critérios de exclusão foram definidos antes da coleta.";
describe("lista de reprodutibilidade", () => {
  it("são dez itens e um plano completo atende todos, cada um com a frase", () => {
    expect(NOMES).toHaveLength(10); const l = lerPlano(BOM); expect(l).toMatchObject({ atendidos: 10, frases: 10 });
    expect(l.itens.find((i) => i.chave === "repeticao")!.frase).toBe("Cada condição teve 5 execuções com sementes 1 a 5."); expect(l.itens.find((i) => i.chave === "ambiente")!.frase).toBe("Rodamos em Python, versão 3.11.");
  });
  it("plano fraco: diz o que falta e não conta frase que nega", () => {
    const l = lerPlano("Treinamos o modelo e medimos a acurácia. Não usamos semente nem repetições. O código não está disponível. Não houve grupo controle.");
    expect(l.itens.filter((i) => i.frase).map((i) => i.chave)).toEqual(["metrica"]); expect(l.atendidos).toBe(1);
    expect(listaEmMarkdown(l).startsWith("# Lista de reprodutibilidade\n\nO texto fala de 1 dos 10 itens.\n\n## Falta escrever\n\n- [ ] Linha de base. Com o que o resultado é comparado: método anterior, grupo controle ou placebo.\n")).toBe(true);
    expect(listaEmMarkdown(l).endsWith("## O texto já fala de\n\n- [x] Medida do resultado: “Treinamos o modelo e medimos a acurácia.”\n")).toBe(true);
  });
  it("texto vazio ou sem relação não atende nada; inglês e laboratório também são lidos", () => {
    expect(lerPlano("")).toMatchObject({ atendidos: 0, frases: 0 }); expect(lerPlano("O dia estava bonito. Fomos ao parque.").atendidos).toBe(0);
    expect(lerPlano("We used 5-fold cross-validation with n = 120. Results are compared with a baseline and reported with confidence intervals.").itens.filter((i) => i.frase).map((i) => i.chave)).toEqual(["base", "tamanho", "divisao", "variacao"]);
    expect(lerPlano("As amostras foram coletadas em três rios. As leituras foram feitas em triplicata no espectrômetro Shimadzu modelo UV-1800.").itens.filter((i) => i.frase).map((i) => i.chave)).toEqual(["dados", "repeticao", "ambiente"]);
    expect(lerPlano("Foram recrutados 36 adultos saudáveis entre 20 e 35 anos. Cada voluntário dormiu oito horas numa noite e quatro na outra, em ordem sorteada entre os participantes. Na manhã seguinte aplicamos um teste de lembrança de vinte palavras. A diferença foi avaliada pelo teste t pareado. Não houve grupo controle sem intervenção. As análises foram feitas no R 4.3.").itens.filter((i) => i.frase).map((i) => i.chave)).toEqual(["tamanho", "divisao", "metrica", "variacao", "ambiente"]);
    expect(listaEmMarkdown(lerPlano(BOM))).not.toContain("## Falta escrever");
  });
});
