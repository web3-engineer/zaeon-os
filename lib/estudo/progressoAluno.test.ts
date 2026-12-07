import { describe, it, expect } from "vitest";
import {
  MAX_ESTUDOS, escolherComecar, escolherContinuar, exemploDaConversa, linhaDoPasso, idsDasLicoes, licoesEmOrdem, limparMapa, marcar, nomeDeExibicao,
  progressoNaArvore, resumoDoEstudo, rotuloProgresso,
} from "./progressoAluno";
import type { NoEstudo } from "./tipos";

const no = (id: string, tipo: NoEstudo["tipo"], filhos: NoEstudo[] = []): NoEstudo => ({ id, tipo, titulo: id.toUpperCase(), filhos });
const ARVORE: NoEstudo[] = [
  no("m1", "modulo", [no("l1", "licao", [no("p1", "pasta")]), no("l2", "licao")]),
  no("m2", "modulo", [no("l3", "licao")]),
];

describe("#926 — progresso do aluno (puro)", () => {
  it("lições na ordem da árvore, com o mesmo número da sala; pasta não conta", () => {
    expect(licoesEmOrdem(ARVORE).map((l) => `${l.numero} ${l.no.id}`)).toEqual(["1.1 l1", "1.2 l2", "2.1 l3"]);
    expect(idsDasLicoes(ARVORE)).toEqual(["l1", "l2", "l3"]);
    expect(idsDasLicoes([])).toEqual([]);
  });

  it("progressoNaArvore: conta só lições que existem e a atual é a 1ª que falta", () => {
    const p = progressoNaArvore(ARVORE, ["l1", "sumiu"]);
    expect([p.licoes, p.feitas, p.atual?.no.id]).toEqual([3, 1, "l2"]);
    expect(progressoNaArvore(ARVORE, ["l1", "l2", "l3"]).atual).toBeNull();
  });

  it("marcar e desmarcar, sem repetir, com a hora", () => {
    let m = marcar({}, "e1", "l1", true, 10);
    m = marcar(m, "e1", "l1", true, 20);
    expect(m.e1).toEqual({ feitas: ["l1"], em: 20 });
    expect(marcar(m, "e1", "l1", false, 30).e1).toEqual({ feitas: [], em: 30 });
  });

  it("limparMapa: lixo vira nada; ids estranhos e duplicados saem", () => {
    expect(limparMapa(null)).toEqual({});
    expect(limparMapa([1, 2])).toEqual({});
    expect(limparMapa({ "e 1": { feitas: ["l1"] }, e2: { feitas: ["l1", "l1", 3, "", "x".repeat(201)], em: -1 }, e3: "x" })).toEqual({ e2: { feitas: ["l1"], em: 0 } });
    // a lição aceita o mesmo id que a árvore aceita (não só [w-])
    expect(limparMapa({ e1: { feitas: ["lição 1"], em: 1 } }).e1.feitas).toEqual(["lição 1"]);
  });

  it("o mapa tem teto: ficam os estudos mexidos por último", () => {
    const grande = Object.fromEntries(Array.from({ length: MAX_ESTUDOS }, (_, i) => [`e${i}`, { feitas: [], em: i + 1 }]));
    const m = marcar(grande, "novo", "l1", true, 10_000);
    expect(Object.keys(m)).toHaveLength(MAX_ESTUDOS);
    expect(m.novo).toBeTruthy();
    expect(m.e0).toBeUndefined();
  });

  it("resumo e rótulo da lista", () => {
    expect(resumoDoEstudo(["l1", "l2"], { feitas: ["l1", "x"], em: 5 })).toEqual({ licoes: 2, feitas: 1, em: 5, passo: 2 });
    // fora de ordem: fez a 2ª e a 3ª, o passo é a 1ª (onde a sala abre), não "feitas + 1"
    expect(resumoDoEstudo(["l1", "l2", "l3"], { feitas: ["l2", "l3"], em: 5 }).passo).toBe(1);
    expect(resumoDoEstudo(["l1"], { feitas: ["l1"], em: 5 }).passo).toBeUndefined();
    expect(resumoDoEstudo([], undefined)).toEqual({ licoes: 0, feitas: 0 });
    expect(resumoDoEstudo(["l1"], undefined)).toEqual({ licoes: 1, feitas: 0, passo: 1 });
    expect(rotuloProgresso({ licoes: 0, feitas: 0 })).toBe("sem lições ainda");
    expect(rotuloProgresso({ licoes: 4, feitas: 0 })).toBe("não começou");
    expect(rotuloProgresso({ licoes: 4, feitas: 2 })).toBe("2 de 4");
    expect(rotuloProgresso({ licoes: 4, feitas: 4 })).toBe("concluído");
  });

  it("Continuar de onde parou: o começado e não terminado mexido por último", () => {
    const e = (id: string, licoes: number, feitas: number, em?: number) => ({ id, progresso: { licoes, feitas, ...(em ? { em } : {}) } });
    expect(escolherContinuar([e("a", 3, 1, 10), e("b", 3, 2, 20), e("c", 2, 2, 99), e("d", 3, 0)])?.id).toBe("b");
    expect(escolherContinuar([e("c", 2, 2, 99), { id: "x" }])).toBeNull();
    // desmarcou tudo: tem `em`, mas "não começou" não vira "Continuar"
    expect(escolherContinuar([e("a", 3, 1, 10), e("z", 3, 0, 50)])?.id).toBe("a");
  });

  it("nome de exibição e exemplo da conversa", () => {
    expect(nomeDeExibicao("resumo.md")).toBe("Resumo");
    expect(nomeDeExibicao("resumo-2.md")).toBe("Resumo 2");
    expect(nomeDeExibicao("mapa_mental.md")).toBe("Mapa mental");
    expect(nomeDeExibicao("diagrama.svg")).toBe("diagrama.svg");
    expect(exemploDaConversa("Crânio")).toBe("Ex.: faz um resumo de Crânio");
    expect(exemploDaConversa(null)).toBe("Ex.: faz um resumo desta lição");
    expect(exemploDaConversa("x".repeat(60))).toMatch(/…$/);
  });
});

describe("#930: o nome do passo e o Pronto para começar", () => {
  it("resumoDoEstudo leva o nome da lição de agora quando recebe os nomes", () => {
    expect(resumoDoEstudo(["l1", "l2"], { feitas: ["l1"], em: 5 }, ["Fase clara", "Fase escura"])).toEqual({ licoes: 2, feitas: 1, em: 5, passo: 2, passoNome: "Fase escura" });
    expect(resumoDoEstudo(["l1"], { feitas: ["l1"], em: 5 }, ["Fase clara"]).passoNome).toBeUndefined();
    expect(resumoDoEstudo(["l1"], undefined, ["  "]).passoNome).toBeUndefined();
    expect(resumoDoEstudo(["l1"], undefined, ["x".repeat(200)]).passoNome).toHaveLength(80);
  });
  it("linhaDoPasso: com e sem o nome", () => {
    expect(linhaDoPasso({ licoes: 4, feitas: 1, passo: 2, passoNome: "Fase escura" })).toBe("Passo 2 de 4: Fase escura");
    expect(linhaDoPasso({ licoes: 4, feitas: 1, passo: 3 })).toBe("Passo 3 de 4");
    expect(linhaDoPasso({ licoes: 4, feitas: 1 })).toBe("Passo 2 de 4");
  });
  it("escolherComecar: o 1º (mais recente) com lições e nada feito", () => {
    const e = (id: string, licoes: number, feitas: number) => ({ id, progresso: { licoes, feitas } });
    expect(escolherComecar([e("a", 0, 0), e("b", 2, 1), e("c", 3, 0), e("d", 2, 0)])?.id).toBe("c");
    expect(escolherComecar([e("a", 0, 0), { id: "x" }])).toBeNull();
  });
});
