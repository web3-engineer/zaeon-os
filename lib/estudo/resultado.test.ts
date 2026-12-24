import { describe, it, expect } from "vitest";
import { anotar, chaveDaPergunta, duracao, juntar, limparResultado, minutosDaLicao, relogio, resumoDoEstudo, topicosDaLicao } from "./resultado";
import { ESTUDO_EXATAS } from "./exemploExatas";
import type { Arquivo } from "./tipos";

const P = "Qual valva fica à esquerda?", K = chaveDaPergunta(P);
describe("anotar", () => {
  it("errou, errou, acertou = 2 erros; refazer depois não muda", () => {
    let r = anotar(undefined, { resposta: { pergunta: P, acertou: false } });
    expect(r.resp[K]).toBe(-1);
    r = anotar(r, { resposta: { pergunta: P, acertou: false } }); expect(r.resp[K]).toBe(-2);
    r = anotar(r, { resposta: { pergunta: P, acertou: true } }); expect(r.resp[K]).toBe(2);
    r = anotar(r, { resposta: { pergunta: P, acertou: false } }); expect(r.resp[K]).toBe(2);
  });
  it("acertou de primeira = 0; cards e tempo só sobem", () => {
    const r = anotar(anotar({ vistos: 5, total: 9, seg: 80, resp: {} }, { vistos: 2, seg: 30 }), { resposta: { pergunta: P, acertou: true } });
    expect(r).toEqual({ vistos: 5, total: 9, seg: 80, resp: { [K]: 0 } });
  });
});
describe("limpar e juntar", () => {
  it("lixo não entra e os números têm teto", () => {
    expect(limparResultado([])).toBeNull();
    expect(limparResultado({ vistos: "9", total: 1e9, seg: -4, resp: { [K]: 1, "não": 1, b: 1.5, c: 1e6 } })).toEqual({ vistos: 0, total: 500, seg: 0, resp: { [K]: 1 } });
  });
  it("dois aparelhos: fica o mais adiantado, e o acerto já guardado não muda", () => {
    const r = juntar({ vistos: 4, total: 9, seg: 100, resp: { a: 1, b: -1 } }, { vistos: 2, total: 9, seg: 140, resp: { a: 0, b: 2, c: -1 } });
    expect(r).toEqual({ vistos: 4, total: 9, seg: 140, resp: { a: 1, b: 2, c: -1 } });
  });
});
describe("tempo", () => {
  it("texto + perguntas + visuais, sem contar código; nunca menos de 3 min", () => {
    const texto = { tipo: "texto", id: "t", titulo: null, md: `${"palavra ".repeat(850)}\n\`\`\`js\n${"x ".repeat(900)}\n\`\`\`` } as never;
    const pergunta = { tipo: "pergunta", id: "q", q: { pergunta: P, opcoes: ["a", "b"], correta: 0 } } as never;
    expect(minutosDaLicao([texto, pergunta, pergunta], 2)).toBe(7);
    expect(minutosDaLicao([], 0)).toBe(3);
  });
  it("por extenso", () => { expect([relogio(372), relogio(5), duracao(20), duracao(372), duracao(4000), duracao(3600)]).toEqual(["6:12", "0:05", "menos de 1 min", "6 min", "1 h 7 min", "1 h"]); });
});
describe("topicosDaLicao", () => {
  const a = (conteudo: string, nome = "Aula") => ({ tipo: "texto", nome, conteudo }) as Pick<Arquivo, "tipo" | "nome" | "conteudo">;
  it("os tópicos da parte Resumo, sem as citações, no máximo 3", () => {
    expect(topicosDaLicao([a("## A ideia\n\ntexto\n\n## Resumo\n\n- O coração bombeia [1].\n- **Duas** voltas [2, 3]\n- três\n- quatro\n\n## Pratique\n\n- x")])).toEqual(["O coração bombeia.", "**Duas** voltas", "três"]);
  });
  it("sem Resumo: o 1º parágrafo; sem texto (só quiz) = nada", () => {
    expect(topicosDaLicao([a("## A ideia\n\nO coração é uma bomba que empurra o sangue pelo corpo todo.\n\nOutro.")])).toEqual(["O coração é uma bomba que empurra o sangue pelo corpo todo."]);
    expect(topicosDaLicao([a("P1", "Quiz da lição")])).toEqual([]);
  });
});
describe("resumoDoEstudo", () => {
  const arvore = ESTUDO_EXATAS.arvore, arqs = (id: string) => ESTUDO_EXATAS.arquivos.filter((x) => x.noId === id);
  const comPergunta = arvore.flatMap((m) => m.filhos).find((l) => resumoDoEstudo(arvore, new Set(), {}, arqs).fases.some((f) => f.licoes.some((x) => x.id === l.id && x.perguntas.length > 1)))!;
  it("sem nada feito: tudo zerado e nenhuma lição aberta", () => {
    const r = resumoDoEstudo(arvore, new Set(), {}, arqs);
    expect([r.feitas, r.seg, r.respondidas, r.dePrimeira]).toEqual([0, 0, 0, 0]);
    expect(r.licoes).toBeGreaterThan(3);
    expect(r.fases.every((f) => f.licoes.every((l) => !l.aberta && !l.topicos.length))).toBe(true);
  });
  it("até onde foi, os acertos e o tempo entram; a feita conta como vista inteira", () => {
    const q = resumoDoEstudo(arvore, new Set(), {}, arqs).fases.flatMap((f) => f.licoes).find((l) => l.id === comPergunta.id)!.perguntas;
    const res = { [comPergunta.id]: { vistos: 2, total: 9, seg: 90, resp: { [chaveDaPergunta(q[0].pergunta)]: 0, [chaveDaPergunta(q[1].pergunta)]: 1 } } };
    const r = resumoDoEstudo(arvore, new Set(), res, arqs), l = r.fases.flatMap((f) => f.licoes).find((x) => x.id === comPergunta.id)!;
    expect([r.respondidas, r.dePrimeira, r.seg, l.vistos, l.aberta]).toEqual([2, 1, 90, 2, true]);
    expect(l.perguntas.slice(0, 2).map((p) => p.erros)).toEqual([0, 1]);
    const f = resumoDoEstudo(arvore, new Set([comPergunta.id]), res, arqs).fases.flatMap((x) => x.licoes).find((x) => x.id === comPergunta.id)!;
    expect(f.vistos).toBe(f.total);
  });
});
