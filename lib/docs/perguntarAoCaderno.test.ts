import { describe, expect, it } from "vitest";
import { lerCaderno } from "./cadernoDaPesquisa";
import { eAgora, eSeCair, porQue, rotulo } from "./perguntarAoCaderno";

const c = lerCaderno(["Pergunta: A dose menor mantém o efeito?", "Leitura: Silva 2021 mostra efeito com metade da dose.", "Decisão: Testar 5 mg por causa de L1.", "Experimento: 30 amostras a 5 mg, seguindo D1, para responder P1.", "Achado: O efeito se manteve em E1; responde P1.", "Achado: Vale reduzir a dose, por A1.", "Achado: O custo caiu pela metade.", "Experimento: Medir o custo.", "Decisão: Publicar."].join("\n"));
describe("perguntar ao caderno", () => {
  it("por quê: segue o que a nota cita até o fim, com a distância e o chão da cadeia", () => {
    const r = porQue(c, "A2")!; expect(r.apoios.map((p) => [p.id, p.distancia])).toEqual([["A1", 1], ["E1", 2], ["P1", 2], ["D1", 3], ["L1", 4]]); expect(r.base).toEqual(["P1", "L1"]);
    expect(r.frase).toBe("A2 se apoia direto em A1 e, por meio delas, em mais 4. Na cadeia há 2 notas de experimento ou leitura.");
    expect(porQue(c, "A3")!.frase).toBe("A3 não cita nenhuma outra nota: no caderno, nada a sustenta."); expect(porQue(c, "D1")!.frase).toBe("D1 se apoia direto em L1. Na cadeia há 1 nota de experimento ou leitura."); expect(porQue(c, "Z9")).toBeNull(); expect(rotulo(r.apoios[1])).toBe("E1 (experimento)");
  });
  it("e se cair: quem depende, e quais achados ficam sem evidência de pé", () => {
    const r = eSeCair(c, "L1")!; expect(r.dependentes.map((p) => p.id)).toEqual(["D1", "E1", "A1", "A2"]); expect(r.semEvidencia).toEqual(["A1", "A2"]);
    expect(r.frase).toBe("4 notas dependem de L1: D1, E1, A1, A2. A1, A2 ficariam sem nenhuma evidência de pé.");
    expect(eSeCair(c, "A1")!.frase).toBe("1 nota depende de A1: A2. A2 ficaria sem nenhuma evidência de pé."); expect(eSeCair(c, "A2")!.frase).toBe("Nada no caderno depende de A2."); expect(eSeCair(c, "P1")!.semEvidencia).toEqual(["A1", "A2"]); expect(eSeCair(c, "nada")).toBeNull();
  });
  it("uma evidência paralela mantém o achado de pé", () => {
    const d = lerCaderno("Leitura: a\nLeitura: b\nAchado: vale, por L1 e L2."); expect(eSeCair(d, "L1")).toMatchObject({ semEvidencia: [], frase: "1 nota depende de L1: A1. Nenhum achado ficaria sem evidência só por isso." });
  });
  it("e agora: um passo por nota solta, primeiro o que mais destrava; ciclo não trava", () => {
    expect(eAgora(c)).toEqual([{ id: "A2", fazer: "Ligar A2 ao experimento ou à leitura que o sustenta, ou fazer o experimento que falta.", destrava: 0 }, { id: "A3", fazer: "Ligar A3 ao experimento ou à leitura que o sustenta, ou fazer o experimento que falta.", destrava: 0 }, { id: "E2", fazer: "Registrar o resultado de E2 como um achado.", destrava: 0 }, { id: "D2", fazer: "Anotar o motivo de D2: a leitura, o achado ou a pergunta que levou a ela.", destrava: 0 }]);
    const d = lerCaderno("Pergunta: p, ver A1\nAchado: sem base, mas A2 usa\nAchado: usa A1 e responde P1\nAchado:"); expect(eAgora(d).map((p) => [p.id, p.destrava])).toEqual([["A1", 2], ["A2", 2], ["A3", 0]]); expect(eAgora(d)[2].fazer).toBe("Escrever A3, que está vazia.");
    expect(eAgora(lerCaderno(""))).toEqual([]); expect(porQue(d, "P1")!.apoios.map((p) => p.id)).toEqual(["A1", "A2"]);
  });
});
