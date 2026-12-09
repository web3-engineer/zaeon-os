import { describe, expect, it } from "vitest";
import { MEDITRON_REVISAO, documentoDaVinheta, indicesEspacados, letraDaResposta, tituloDoCaso, urlMeditron } from "./meditron";

const vinheta = (extra: Record<string, unknown> = {}) => ({
  id: "guidelines_qa-00000000",
  gold_label: "D",
  messages: [
    { role: "user", content: "A 17-year-old male presents for a routine sports physical. He feels well. What is the most appropriate recommendation?\nA) Ultrasound\nB) Markers\nC) Self-exam\nD) Reassure" },
    { role: "assistant", content: "Guidelines do not recommend routine screening in asymptomatic adolescents, so reassurance is appropriate.\n\n**The answer is D.**" },
  ],
  ...extra,
});

describe("vinhetas do MeditronFO", () => {
  it("vira documento com chave estável, título do caso, gabarito e a licença no texto", () => {
    const d = documentoDaVinheta(vinheta())!;
    expect(d.chave).toBe("meditronfo-guidelines_qa-00000000");
    expect(d.area).toBe("medicina");
    expect(d.titulo).toBe("Caso clínico de diretriz: A 17-year-old male presents for a routine sports physical.");
    expect(d.texto).toContain("**Resposta comentada:**");
    expect(d.texto).toContain("Gabarito: D.");
    expect(d.texto).toContain("licença Apache-2.0");
    expect(d.texto).toContain("não substitui avaliação");
  });

  it("descarta o que não ensina nada verificável: sem gabarito, sem resposta fechada, sem id", () => {
    expect(documentoDaVinheta(vinheta({ gold_label: null }))).toBeNull();
    expect(documentoDaVinheta(vinheta({ id: undefined }))).toBeNull();
    const aberta = vinheta();
    aberta.messages[1] = { role: "assistant", content: "Reassurance is appropriate in most adolescents without symptoms of any kind at all." };
    expect(documentoDaVinheta(aberta)).toBeNull();
    expect(documentoDaVinheta(null)).toBeNull();
  });

  it("resposta que fecha numa letra diferente do gabarito não entra (ensinaria as duas coisas)", () => {
    const contra = vinheta({ gold_label: "B" });
    expect(documentoDaVinheta(contra)).toBeNull();
    expect(letraDaResposta("At first the answer is A, but on review **The answer is C.**")).toBe("C");
    expect(letraDaResposta("no letter here")).toBeNull();
  });

  it("quantidade inválida falha alto em vez de gerar JSONL vazio", () => {
    expect(() => indicesEspacados(100, Number("abc"))).toThrow(/quantidade inválida/);
    expect(() => indicesEspacados(100, 0)).toThrow(/quantidade inválida/);
  });

  it("título corta frase longa na palavra e não leva as alternativas", () => {
    const t = tituloDoCaso(`${"word ".repeat(40)}end.\nA) x`);
    expect(t.length).toBeLessThanOrEqual("Caso clínico de diretriz: ".length + 108);
    expect(t.endsWith("…")).toBe(true);
    expect(tituloDoCaso("Which statement about Fleqsuvy is correct?\nA) one\nB) two")).toBe("Caso clínico de diretriz: Which statement about Fleqsuvy is correct?");
  });

  it("amostra espaçada: cobre o arquivo inteiro, sem repetir, e é a mesma toda vez", () => {
    const a = indicesEspacados(129_767, 10_000);
    expect(a.size).toBe(10_000);
    expect(Math.max(...a)).toBeGreaterThan(129_000);
    expect([...indicesEspacados(129_767, 10_000)]).toEqual([...a]);
    expect(indicesEspacados(5, 10).size).toBe(5);
  });

  it("lê de uma revisão FIXADA, não de main", () => {
    expect(urlMeditron("train-00000.parquet")).toContain(`/resolve/${MEDITRON_REVISAO}/data/guidelines_qa/`);
    expect(MEDITRON_REVISAO).toMatch(/^[0-9a-f]{40}$/);
  });
});
