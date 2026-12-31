import { describe, expect, it } from "vitest";
import { conferenciaEmMarkdown, conferirExperimento } from "./conferirExperimento";

const regras = (c: string) => conferirExperimento(c).achados.map((a) => `${a.linha}:${a.regra}`);
const BOM = `import numpy as np
from sklearn.model_selection import train_test_split
np.random.seed(0)
X_train, X_test, y_train, y_test = train_test_split(X, y, random_state=0)
best_acc = 0.0
threshold = 0.5
model.fit(X_train, y_train)
accuracy = model.score(X_test, y_test)
print(f"accuracy: {accuracy:.3f}")
print("accuracy: %.3f" % accuracy)
`;
describe("conferência de código de experimento", () => {
  it("código honesto passa: métrica calculada, semente fixa, teste separado; zero inicial e limiar não contam", () => {
    expect(conferirExperimento(BOM)).toMatchObject({ achados: [], bloqueios: 0, atencoes: 0, passou: true, linhas: 11 });
    expect(conferirExperimento("")).toMatchObject({ achados: [], passou: false, linhas: 0 }); expect(conferirExperimento(undefined as never).passou).toBe(false);
  });
  it("barra métrica escrita à mão e resultado impresso como texto fixo", () => {
    expect(regras("accuracy = 0.953\nf1_score = 0.91  # medido ontem\nself.val_acc = 95.2\ntest_loss: float = 1e-3\nrmse=.12")).toEqual(["1:metrica-fixa", "2:metrica-fixa", "3:metrica-fixa", "4:metrica-fixa", "5:metrica-fixa"]);
    expect(conferirExperimento("accuracy = 0.953").achados[0]).toMatchObject({ gravidade: "bloqueia", trecho: "accuracy = 0.953", porque: "accuracy recebe o número 0.953 direto, sem ser calculado a partir dos dados" });
    expect(regras('print("Accuracy: 95.2%")\nlogger.info("final f1 = 0.91")\nprint("epoch 3 done")\nprint("accuracy:", acc)\nprint(f"accuracy: {acc} of 100")')).toEqual(["1:resultado-escrito", "2:resultado-escrito"]);
    expect(regras("acc = 0\nloss = 0.0\ntotal_loss = 0\nloss_weight = 0.3\nlearning_rate = 0.01\nmax_error = 0.05\nerror_tol = 1e-6\nacc = correct / total\nacc = compute(0.5)")).toEqual([]);
    expect(regras("score = 0.15  # base\nscore += bonus * 0.4\nacc = 0.5\nacc = certos / total\nf1 = 0.9\nf1 = 0.8")).toEqual(["5:metrica-fixa", "6:metrica-fixa"]);
  });
  it("barra ajuste nos dados de teste e aponta lista de resultados digitada", () => {
    expect(regras("np.random.seed(1)\nscaler.fit(X_test)\nscaler.fit_transform(self.val_data)\nmodel.fit(X_train, y_train)\nmodel.score(X_test, y_test)")).toEqual(["2:ajuste-no-teste", "3:ajuste-no-teste"]);
    expect(regras("results = [0.91, 0.93, 0.92]\nseeds = [1, 2, 3]\nscores = [a, b, c]\nval_accs=[91.2,90.8,92.0,]")).toEqual(["1:resultados-digitados", "4:resultados-digitados"]);
  });
  it("aponta sorteio sem semente, erro engolido e treino sem teste, uma vez cada", () => {
    expect(regras("import random\nidx = random.sample(range(10), 3)\nx = np.random.rand(3)\nmodel.fit(X, y)\nmodel.fit(X, y)")).toEqual(["2:sem-semente", "4:sem-teste"]);
    expect(regras("random.seed(42)\nrandom.shuffle(d)")).toEqual([]); expect(regras("rng = np.random.default_rng(7)\nrng.shuffle(d)")).toEqual([]);
    expect(regras("try:\n    run()\nexcept:\n    pass\ntry:\n    run()\nexcept Exception as e: pass\ntry:\n    run()\nexcept ValueError:\n    pass\nexcept Exception:\n    log(e)")).toEqual(["3:erro-engolido", "7:erro-engolido"]);
  });
  it("comentário e texto entre aspas triplas não contam; o relatório separa o que barra do que pede atenção", () => {
    expect(regras('# accuracy = 0.99\n"""\naccuracy = 0.99\nprint("accuracy: 99%")\n"""\nx = 1')).toEqual([]);
    const c = conferirExperimento("accuracy = 0.953\nmodel.fit(X, y)"), t = conferenciaEmMarkdown(c, { agora: new Date("2026-12-31T12:00:00Z") });
    expect(c).toMatchObject({ bloqueios: 1, atencoes: 1, passou: false });
    expect(t).toBe("# Conferência do código de experimento\n\nFeita em 2026-12-31, na Zaeon, sobre 2 linhas. 1 ponto barra o resultado; 1 pede atenção. É leitura de padrões no texto: o código não foi rodado.\n\n## Barram o resultado\n\n- Linha 1, métrica escrita à mão: accuracy recebe o número 0.953 direto, sem ser calculado a partir dos dados. `accuracy = 0.953`\n\n## Pedem atenção\n\n- Linha 2, treino sem separação de teste: há treino e nenhum sinal de dados de teste ou validação separados; a métrica pode estar sendo medida no próprio treino. `model.fit(X, y)`\n");
    expect(conferenciaEmMarkdown(conferirExperimento(""))).toBe(""); expect(conferenciaEmMarkdown(conferirExperimento(BOM), { agora: new Date("2026-12-31T12:00:00Z") })).toContain("Nada barra o resultado. É leitura");
  });
});
