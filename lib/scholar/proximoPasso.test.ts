import { describe, expect, it } from "vitest";
import { lerTentativas, passoEmTexto, proximoPasso } from "./proximoPasso";

const p = (linhas: string[], o: Parameters<typeof proximoPasso>[1] = {}) => proximoPasso(lerTentativas(linhas.join("\n")).tentativas, o)!;
describe("próximo passo do experimento", () => {
  it("lê nome; valor; desvio, com vírgula decimal, cabeçalho e linhas que não servem", () => {
    const l = lerTentativas("tentativa; valor; desvio\nbase; 0,71; ±0,01\n# comentário\nlr menor\t0.74\nsem número; abc\ndropout 0.3 78,5%\nso-nome\n| x | 1.234,5 |");
    expect(l.tentativas.map((t) => [t.nome, t.valor, t.desvio])).toEqual([["base", 0.71, 0.01], ["lr menor", 0.74, null], ["dropout 0.3", 78.5, null]]); expect(l.ignoradas).toEqual([5, 7, 8]);
    expect(lerTentativas("").tentativas).toEqual([]); expect(proximoPasso([])).toBeNull(); expect(proximoPasso(lerTentativas("a; 1").tentativas)).toBeNull();
  });
  it("seguir: a meta foi atingida além do ruído", () => {
    const r = p(["base; 0,70; 0,01", "A; 0,74; 0,01", "B; 0,81; 0,01"], { alvo: 0.8 }); expect(r.decisao).toBe("seguir");
    expect(passoEmTexto(r)).toBe("Seguir em frente. B chegou a 0,81, que atinge a meta de 0,8 e ganha da base por 0,11, mais que o ruído de 0,01. Repetir B para confirmar e passar à etapa seguinte.");
    expect(p(["base; 0,85; 0,01", "A; 0,851; 0,01"], { alvo: 0.8 }).avisos).toContain("A meta já era atingida pela base, ou o ganho não passa do ruído: a meta não distingue as tentativas.");
  });
  it("ramificar: as duas melhores empatam dentro do ruído e as duas ganham da base", () => {
    const r = p(["base; 70; 1", "A; 76; 1", "B; 76,5; 1", "C; 71; 1"]); expect(r.decisao).toBe("ramificar"); expect(r.motivo).toBe("B (76,5) e A (76) ganham da base e diferem em 0,5, dentro do ruído de 1.");
  });
  it("mudar de rumo: nada ganha da base, ou o ganho parou", () => {
    const r = p(["base; 70; 1", "A; 70,4; 1", "B; 69; 1", "C; 70,9; 1"]); expect(r.decisao).toBe("mudar"); expect(r.motivo).toBe("Em 3 tentativas nenhuma ganhou da base (70) por mais que o ruído de 1.");
    const q = p(["base; 70; 0,5", "A; 75; 0,5", "B; 75,2; 0,5", "C; 74; 0,5", "D; 75,3; 0,5"]); expect(q.decisao).toBe("mudar"); expect(q.motivo).toBe("As três últimas tentativas não passaram do melhor anterior por mais que o ruído de 0,5: o ganho parou em 75,3."); expect(q.fazer).toBe("Guardar D como o melhor desta linha e tentar outra abordagem.");
  });
  it("refinar: ainda melhora; estima as tentativas até a meta; menor é melhor inverte tudo", () => {
    const r = p(["base; 70; 0,5", "A; 73; 0,5", "B; 76; 0,5"], { alvo: 85 }); expect(r.decisao).toBe("refinar"); expect(r.faltam).toBe(9); expect(r.fazer).toBe("Continuar ajustando a partir de B. No ritmo médio dos avanços, faltam cerca de 3 tentativas para a meta.");
    const e = p(["base; 0,40", "A; 0,31", "B; 0,25"], { maiorMelhor: false, alvo: 0.1 }); expect(e).toMatchObject({ decisao: "refinar", ruidoEstimado: true }); expect(e.melhor.nome).toBe("B"); expect(e.ganho).toBeCloseTo(0.15); expect(e.avisos[0]).toBe("Nenhuma tentativa traz o desvio; usei 1% da base (0,004) como ruído. Com repetições de verdade a decisão fica mais firme.");
    expect(p(["base; 70; 1", "A; 70,2; 1"])).toMatchObject({ decisao: "refinar", motivo: "Ainda não há ganho além do ruído de 1, mas são poucas tentativas para desistir.", fazer: "Continuar ajustando a partir de A." }); expect(p(["base; 70; 1", "A; 70,2; 1"]).avisos).toContain("Com duas tentativas só dá para comparar uma com a outra; a tendência ainda não aparece.");
    expect(p(["base; 0,40", "A; 0,50"], { maiorMelhor: false }).melhor.nome).toBe("base");
  });
});
