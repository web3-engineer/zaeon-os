import { describe, expect, it } from "vitest";
import { CRITERIOS, ataDaComparacao, fraseDaRodada, fraseDoPlacar, ladoDe, placarDaRodada, pronta, somarRodadas, sortear, vazamentos, type Rodada, type Votos } from "./comparacaoCega";

const todos = (v: 1 | 2 | "empate"): Votos => Object.fromEntries(CRITERIOS.map((c) => [c, v]));
describe("comparar duas respostas às cegas", () => {
  it("o sorteio se repete com o mesmo número e dá as duas ordens", () => {
    expect(sortear(7)).toBe(sortear(7)); const s = new Set(Array.from({ length: 40 }, (_, i) => sortear(i))); expect([...s].sort()).toEqual(["ab", "ba"]);
    const n = Array.from({ length: 1000 }, (_, i) => sortear(i * 7919)).filter((o) => o === "ab").length; expect(n).toBeGreaterThan(400); expect(n).toBeLessThan(600); expect(["ab", "ba"]).toContain(sortear(NaN));
  });
  it("o voto na Resposta 1 ou 2 volta para o modelo certo conforme a ordem", () => {
    expect([ladoDe(1, "ab"), ladoDe(2, "ab"), ladoDe(1, "ba"), ladoDe(2, "ba"), ladoDe("empate", "ba")]).toEqual(["a", "b", "b", "a", "empate"]);
  });
  it("a rodada só fecha com todos os critérios; o conjunto decide, e sem ele a contagem", () => {
    expect(pronta({})).toBe(false); expect(pronta({ ...todos(1), geral: undefined })).toBe(false); expect(pronta(todos("empate"))).toBe(true);
    const r: Rodada = { pergunta: "O que é entropia?", ordem: "ba", votos: { correcao: 1, clareza: 1, completude: 2, fontes: "empate", geral: 2 } };
    const p = placarDaRodada(r); expect(p).toMatchObject({ a: 1, b: 2, empates: 1, vencedor: "a" }); expect(p.porCriterio.map((c) => c.de)).toEqual(["b", "b", "a", "empate", "a"]);
    expect(fraseDaRodada(p, "Opus", "Sonnet")).toBe("Você preferiu a resposta de Opus: 1 a 2 nos critérios contra Sonnet, mas no conjunto ficou com ela.");
    expect(placarDaRodada({ ...r, votos: { ...r.votos, geral: "empate" } }).vencedor).toBe("b");
    expect(fraseDaRodada(placarDaRodada({ pergunta: "", ordem: "ab", votos: todos("empate") }), "", " ")).toBe("Empate entre primeiro modelo e segundo modelo: 0 a 0 nos critérios, 4 empatados.");
    expect(fraseDaRodada(placarDaRodada({ pergunta: "", ordem: "ab", votos: todos(2) }), "A1", "B2")).toBe("Você preferiu a resposta de B2: 4 a 0 nos critérios contra A1.");
  });
  it("avisa o que quebra a cegueira: nome dentro da resposta, respostas iguais e tamanho muito diferente", () => {
    expect(vazamentos("Opus", "Sonnet", "Sou o OPUS e digo que sim.", "Curto.")).toEqual(["O nome do primeiro modelo (Opus) aparece dentro de uma das respostas: tire antes de revisar.", "Uma resposta é pelo menos três vezes maior que a outra: o tamanho pode entregar quem escreveu."]);
    expect(vazamentos("A", "B", "igual", " igual ")).toEqual(["As duas respostas são iguais: não há o que comparar."]); expect(vazamentos("Opus", "Sonnet", "uma resposta boa", "outra resposta boa")).toEqual([]);
  });
  it("soma as rodadas, diz o limite do placar e escreve a ata com a ordem revelada", () => {
    const rs: Rodada[] = [{ pergunta: "Entropia", ordem: "ab", votos: todos(1) }, { pergunta: "Juros\ncompostos", ordem: "ba", votos: todos(1) }, { pergunta: "", ordem: "ab", votos: todos("empate") }];
    expect(somarRodadas(rs)).toEqual({ a: 1, b: 1, empates: 1, rodadas: 3 }); expect(fraseDoPlacar([], "X", "Y")).toBe("Nenhuma rodada guardada ainda.");
    expect(fraseDoPlacar(rs, "Opus", "Sonnet")).toBe("3 rodadas: Opus 1, Sonnet 1, 1 empate. Com menos de dez rodadas isto é só uma impressão, não uma medida.");
    expect(fraseDoPlacar(Array.from({ length: 10 }, () => rs[0]), "Opus", "Sonnet")).toBe("10 rodadas: Opus 10, Sonnet 0. Vale para as perguntas que você testou e para o seu gosto; não é uma medida geral dos modelos.");
    const ata = ataDaComparacao(rs, "Opus", "Sonnet"); expect(ata.startsWith("# Comparação às cegas: Opus e Sonnet\n\n3 rodadas: Opus 1, Sonnet 1, 1 empate.")).toBe(true);
    expect(ata).toContain("## Rodada 2\n\nPergunta: Juros compostos\n\nOrdem na tela: Resposta 1 era de Sonnet.\n\n- Está certa: Sonnet\n"); expect(ata).toContain("Pergunta: (sem pergunta anotada)"); expect(ata.endsWith("Preferida: empate.\n")).toBe(true);
  });
});
