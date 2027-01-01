import { describe, expect, it } from "vitest";
import { conferenciaEmTexto, conferirNumeros, numerosDe } from "./conferirNumeros";

const FONTE = "The trial enrolled 1,234 patients in 2019. Mortality fell by 12.47% (95% CI 8.1 to 16.8). Mean age was 63.5 years, and 0.125 of the sample dropped out [12].";
describe("conferir números contra a fonte", () => {
  it("tira os números com a frase; ignora um algarismo sem %, citação numerada e número colado em palavra", () => {
    expect(numerosDe("Foram 3 grupos e 48 pessoas [7]. A taxa caiu 5% no H2O e ficou em 12,5 (ver cap2).").map((n) => [n.escrito, n.valores, n.casas, n.pct])).toEqual([["48", [48], 0, false], ["5%", [5], 0, true], ["12,5", [12.5], 1, false]]);
    expect(numerosDe("Foram 3 grupos e 48 pessoas [7]. Depois.")[0].frase).toBe("Foram 3 grupos e 48 pessoas [7].");
    expect(numerosDe("1.234,56 e 1,234.56 e 1.234.567 e 1.234 e 0,125").map((n) => n.valores)).toEqual([[1234.56], [1234.56], [1234567], [1234, 1.234], [0.125]]); expect(numerosDe("")).toEqual([]);
  });
  it("consta nos dois costumes de vírgula e ponto, arredondado e não consta; % só casa com %", () => {
    const c = conferirNumeros("O estudo teve 1.234 pacientes em 2019. A mortalidade caiu 12,5%, com idade média de 63,5 anos. Cerca de 30% desistiram, e o intervalo foi de 95%. Foram 95 centros.", FONTE);
    expect(c.achados.map((a) => [a.escrito, a.estado, a.naFonte])).toEqual([["1.234", "consta", "1,234"], ["2019", "consta", "2019"], ["12,5%", "arredondado", "12.47%"], ["63,5", "consta", "63.5"], ["30%", "nao_consta", null], ["95%", "consta", "95%"], ["95", "nao_consta", null]]);
    expect(c).toMatchObject({ constam: 4, arredondados: 1, naoConstam: 2, numerosNaFonte: 8 });
    expect(conferenciaEmTexto(c)).toBe("7 números no texto: 4 constam na fonte, 1 arredondado, 2 não constam.\n\nNão constam na fonte:\n- 30%: “Cerca de 30% desistiram, e o intervalo foi de 95%.”\n- 95: “Foram 95 centros.”\n\nArredondados:\n- 12,5% (na fonte: 12.47%): “A mortalidade caiu 12,5%, com idade média de 63,5 anos.”\n");
  });
  it("arredondar para menos casas vale, o contrário não; sem números não inventa", () => {
    expect(conferirNumeros("Deu 12% e 16,80.", "Foi 12,47% e 16,8.").achados.map((a) => a.estado)).toEqual(["arredondado", "consta"]); expect(conferirNumeros("Deu 12,47.", "Foi 12,5.").achados[0].estado).toBe("nao_consta");
    expect(conferirNumeros("Texto sem número.", FONTE)).toMatchObject({ achados: [], constam: 0 }); expect(conferirNumeros("Foram 48.", "").achados[0].estado).toBe("nao_consta");
  });
});
