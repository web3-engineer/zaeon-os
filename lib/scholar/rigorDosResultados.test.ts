import { describe, expect, it } from "vitest";
import { frasesDe, resumoDoRigor, rigorDosResultados, rigorEmTexto } from "./rigorDosResultados";

const OBS = "Aplicamos um questionário transversal a 412 estudantes. O uso de celular à noite causa piora do sono. A diferença foi significativa (p < 0,01). O efeito sobre as notas foi marginalmente significativo (p = 0,07). Os dados comprovam a hipótese. Em média, dormiram 6,2 horas. No subgrupo de bolsistas (n = 18) o padrão se repetiu.";
describe("rigor dos resultados", () => {
  it("separa frases sem quebrar em número decimal", () => { expect(frasesDe("O valor foi 3.14 no total. Depois caiu para 2.5!\n\nFim do trecho aqui.")).toEqual(["O valor foi 3.14 no total.", "Depois caiu para 2.5!", "Fim do trecho aqui."]); });
  it("estudo observacional: aponta causa, significância sem efeito, quase significativo, absoluto, amostra pequena e os dois avisos", () => {
    const r = rigorDosResultados(OBS);
    expect(r.desenho).toBe("observacional"); expect(r.achados.map((a) => `${a.tipo}:${a.gatilho}`)).toEqual(["causa:causa", "significancia:significativ", "quase:marginalmente significativ", "absoluto:comprovam", "amostra:n = 18"]);
    expect(r.achados[0].frase).toBe("O uso de celular à noite causa piora do sono."); expect(r.avisos).toEqual(["sem_limitacoes", "media_sem_variacao"]);
    expect(resumoDoRigor(r)).toBe("7 frases lidas: 5 apontamentos e 2 avisos gerais."); expect(rigorEmTexto(r)).toContain("Causa afirmada em estudo observacional (1). Troque por “está associado a”");
  });
  it("estudo com sorteio pode falar em causa; efeito na mesma frase, negação e limitações declaradas não disparam", () => {
    const r = rigorDosResultados("Os participantes foram alocados aleatoriamente em grupo controle e intervenção (n = 60 cada). A intervenção causa redução da ansiedade, com diferença significativa (d = 0,45; IC 95% 0,21 a 0,69; p < 0,01). Isso não prova que o efeito dure. A média foi 12,3 (DP = 2,1). Como limitação, o seguimento foi curto.");
    expect(r).toMatchObject({ desenho: "experimental", achados: [], avisos: [] }); expect(resumoDoRigor(r)).toBe("5 frases lidas: nenhum dos sinais apareceu.");
  });
  it("sem desenho declarado não acusa causa; p entre 0,05 e 0,10 conta como quase; texto vazio não quebra", () => {
    expect(rigorDosResultados("A temperatura causa dilatação do metal. Medimos três barras.").achados).toEqual([]);
    expect(rigorDosResultados("Houve efeito do tratamento, p = 0.08, que consideramos relevante.").achados.map((a) => a.tipo)).toEqual(["quase"]);
    expect(rigorDosResultados("O tempo médio foi de 24 minutos. Nada mais a dizer.").avisos).toEqual(["media_sem_variacao"]);
    expect(rigorDosResultados("")).toEqual({ frases: 0, achados: [], avisos: [], desenho: "indefinido" });
  });
});
