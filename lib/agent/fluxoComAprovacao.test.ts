import { describe, expect, it } from "vitest";
import { fluxoEmTexto, lerFluxo, paradas, seNegar } from "./fluxoComAprovacao";

const F = ["# experimento", "Coletar dados", "limpar <- coletar dados", "Treinar <- limpar [aprovar]", "avaliar <- treinar", "relatório <- avaliar, limpar", "Publicar <- relatório [ aprovação ]", "avisar a equipe"].join("\n");
describe("fluxo com etapas e aprovações", () => {
  it("lê as etapas, as dependências sem diferença de maiúscula e as aprovações, e ordena em rodadas", () => {
    const f = lerFluxo(F);
    expect(f.etapas.map((e) => [e.nome, e.depende, e.aprovar])).toEqual([["Coletar dados", [], false], ["limpar", ["coletar dados"], false], ["Treinar", ["limpar"], true], ["avaliar", ["treinar"], false], ["relatório", ["avaliar", "limpar"], false], ["Publicar", ["relatório"], true], ["avisar a equipe", [], false]]);
    expect(f).toMatchObject({ valido: true, erros: [], ciclo: [] }); expect(f.rodadas).toEqual([["Coletar dados", "avisar a equipe"], ["limpar"], ["Treinar"], ["avaliar"], ["relatório"], ["Publicar"]]);
  });
  it("cada modo para em lugares diferentes", () => {
    const f = lerFluxo(F); expect(paradas(f, "automatico")).toEqual([]); expect(paradas(f, "aprovacoes")).toEqual(["Treinar", "Publicar"]); expect(paradas(f, "passo")).toHaveLength(7);
    expect(fluxoEmTexto(f, "aprovacoes")).toBe("Fluxo de 7 etapas em 6 rodadas. Modo: só nas aprovações.\n\nRodada 1: Coletar dados, avisar a equipe\nRodada 2: limpar\nRodada 3: Treinar (para antes)\nRodada 4: avaliar\nRodada 5: relatório\nRodada 6: Publicar (para antes)\n");
  });
  it("aprovação negada derruba a etapa e tudo que depende dela, e só isso", () => {
    const f = lerFluxo(F); expect(seNegar(f, "treinar")).toEqual(["Treinar", "avaliar", "relatório", "Publicar"]); expect(seNegar(f, "PUBLICAR")).toEqual(["Publicar"]); expect(seNegar(f, "não existe")).toEqual([]);
  });
  it("aponta etapa repetida, dependência que não existe, dependência de si mesma e círculo", () => {
    const f = lerFluxo("a <- c\nb <- a\nc <- b\nd <- fantasma, d\nA\n<- x\nsolta");
    expect(f.erros).toEqual(["A etapa A aparece duas vezes (linhas 1 e 5); fiquei com a primeira.", "Linha 6: falta o nome da etapa.", 'd depende de "fantasma", que não é uma etapa do fluxo.', "d depende de si mesma.", "Dependência em círculo: a, b, c nunca podem começar, porque cada uma espera por outra do grupo."]);
    expect(f).toMatchObject({ valido: false, ciclo: ["a", "b", "c"], rodadas: [["d", "solta"]] }); expect(fluxoEmTexto(f, "automatico")).toContain("Problemas:\n- A etapa A aparece duas vezes");
    expect(lerFluxo("")).toMatchObject({ valido: false, etapas: [], rodadas: [] }); expect(lerFluxo("a\na").valido).toBe(true);
  });
});
