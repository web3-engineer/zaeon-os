import { describe, expect, it } from "vitest";
import { VAGA_MUDANCA, VAGA_RESPOSTA, cartaEmMarkdown, faltaResponder, lerParecer } from "./cartaAosRevisores";

const P = ["Reviewer 1:", "Major comments", "1. The control group is missing, so the main claim", "   is not supported.", "2) Sample size is not justified.", "Minor comments", "- Typo in the abstract.", "", "Revisor 2", "O método não descreve a calibração do instrumento.", "", "Há um erro de digitação na página 3,", "segunda linha.", "", "ok", "", "Editor", "* Please shorten the introduction."].join("\n");
describe("carta de resposta aos revisores", () => {
  it("separa por revisor e por ponto, junta a continuação, numera e pesa", () => {
    const p = lerParecer(P); expect(p).toMatchObject({ total: 6, maiores: 4 });
    expect(p.revisores).toEqual([
      { nome: "Revisor 1", pontos: [{ id: "1.1", texto: "The control group is missing, so the main claim is not supported.", peso: "maior" }, { id: "1.2", texto: "Sample size is not justified.", peso: "maior" }, { id: "1.3", texto: "Typo in the abstract.", peso: "menor" }] },
      { nome: "Revisor 2", pontos: [{ id: "2.1", texto: "O método não descreve a calibração do instrumento.", peso: "maior" }, { id: "2.2", texto: "Há um erro de digitação na página 3, segunda linha.", peso: "menor" }] },
      { nome: "Editor", pontos: [{ id: "3.1", texto: "Please shorten the introduction.", peso: "maior" }] },
    ]);
  });
  it("parecer sem cabeçalho vira um revisor só; texto vazio não inventa ponto", () => {
    expect(lerParecer("- Falta a análise de sensibilidade.\n- Corrigir a formatação da tabela 2.").revisores).toEqual([{ nome: "Revisor 1", pontos: [{ id: "1.1", texto: "Falta a análise de sensibilidade.", peso: "maior" }, { id: "1.2", texto: "Corrigir a formatação da tabela 2.", peso: "menor" }] }]);
    expect(lerParecer("")).toEqual({ revisores: [], total: 0, maiores: 0 }); expect(lerParecer("Reviewer 1\n\nok")).toMatchObject({ total: 0 });
  });
  it("a carta traz cada ponto com a citação e os dois espaços, e a conferência acha o que falta", () => {
    const p = lerParecer(P), c = cartaEmMarkdown(p, "  Efeito de X\nsobre Y ");
    expect(c.startsWith("# Resposta aos revisores\n\nManuscrito: Efeito de X sobre Y\n\nAgradecemos a leitura cuidadosa. Respondemos abaixo a cada um dos 6 pontos")).toBe(true);
    expect(c).toContain(`## Revisor 2\n\n### Ponto 2.1 (maior)\n\n> O método não descreve a calibração do instrumento.\n\n**Resposta:** ${VAGA_RESPOSTA}\n\n**Mudança no manuscrito:** ${VAGA_MUDANCA}`);
    expect(faltaResponder(c)).toMatchObject({ pontos: 6 }); expect(faltaResponder(c).faltam).toHaveLength(6);
    const feita = c.replace(`**Resposta:** ${VAGA_RESPOSTA}`, "**Resposta:** Incluímos o grupo controle.\nOs dados novos confirmam o efeito.").replace(`**Mudança no manuscrito:** ${VAGA_MUDANCA}`, "**Mudança no manuscrito:** Seção 3.2, página 7.").replace(`**Resposta:** ${VAGA_RESPOSTA}`, "**Resposta:** Justificamos pelo cálculo de poder.");
    const f = faltaResponder(feita); expect(f.faltam.map((x) => x.id)).toEqual(["1.2", "1.3", "2.1", "2.2", "3.1"]); expect(f.faltam[0]).toEqual({ id: "1.2", resposta: false, mudanca: true });
    expect(faltaResponder("texto qualquer")).toEqual({ pontos: 0, faltam: [] }); expect(cartaEmMarkdown(p)).not.toContain("Manuscrito:");
  });
});
