import { describe, expect, it } from "vitest";
import { ataDaConversa, ataEmMarkdown, MAX_PERGUNTAS, primeiraFrase } from "./ataDaConversa";
import type { MsgExport } from "./exportarMd";

const u = (text: string): MsgExport => ({ role: "user", text }), a = (text: string, fontes?: MsgExport["fontes"]): MsgExport => ({ role: "assistant", text, fontes });

describe("ata da conversa", () => {
  it("a primeira frase pula saudação, código e marcação", () => {
    expect(primeiraFrase("Claro! A **mitose** divide uma célula em duas células iguais. Depois vem a citocinese.")).toBe("A mitose divide uma célula em duas células iguais.");
    expect(primeiraFrase("```js\nconst x = 1\n```\n## Resposta\nO laço percorre a lista do começo ao fim. Fim.")).toBe("O laço percorre a lista do começo ao fim.");
    expect(primeiraFrase("Sim.")).toBe("Sim."); expect(primeiraFrase("")).toBe("");
  });
  it("junta perguntas com o começo da resposta, fontes sem repetir, o que ficou para depois e o que ficou sem resposta", () => {
    const r = ataDaConversa([
      u("O que é **entropia**?"), a("A entropia mede o número de arranjos possíveis de um sistema. Veja https://exemplo.org/entropia.", [{ titulo: "Termodinâmica", url: "https://exemplo.org/livro" }, { titulo: "sem link" }, { titulo: "x", url: "javascript:alert(1)" }]),
      u("E a segunda lei?"), a("A segunda lei diz que a entropia de um sistema isolado não diminui.\n\n- Próximo passo: resolver dois exercícios de ciclo de Carnot.\n- Fonte: https://exemplo.org/entropia", [{ titulo: "Termodinâmica", url: "https://exemplo.org/livro" }]),
      u("E a terceira?"),
    ]);
    expect(r.trocas).toBe(2);
    expect(r.perguntas).toEqual([{ pergunta: "O que é entropia?", resposta: "A entropia mede o número de arranjos possíveis de um sistema." }, { pergunta: "E a segunda lei?", resposta: "A segunda lei diz que a entropia de um sistema isolado não diminui." }]);
    expect(r.fontes).toEqual([{ titulo: "Termodinâmica", url: "https://exemplo.org/livro" }, { titulo: "https://exemplo.org/entropia", url: "https://exemplo.org/entropia" }]);
    expect(r.depois).toEqual(["Próximo passo: resolver dois exercícios de ciclo de Carnot."]);
    expect(r.semResposta).toEqual(["E a terceira?"]);
  });
  it("o Markdown tem as seções certas, caixas de marcar e espaço para anotar; conversa vazia não quebra", () => {
    const md = ataEmMarkdown("Entropia", [u("O que é entropia?"), a("A entropia mede o número de arranjos possíveis de um sistema. Recomendo rever o capítulo 3 antes da prova.", [{ titulo: "Livro [2ª ed.]", url: "https://exemplo.org/livro" }])], { feitoEm: Date.UTC(2026, 11, 31, 15) });
    expect(md).toContain("# Resumo da conversa: Entropia"); expect(md).toContain("1 pergunta respondida"); expect(md).toContain("31 de dezembro de 2026");
    expect(md).toContain("- **O que é entropia?**\n  A entropia mede o número de arranjos possíveis de um sistema.");
    expect(md).toContain("## Ficou para depois\n\n- [ ] A entropia mede"); expect(md).toContain("- [Livro 2ª ed.](https://exemplo.org/livro)"); expect(md.trimEnd().endsWith("## Minhas anotações")).toBe(true);
    const vazio = ataEmMarkdown("", []); expect(vazio).toContain("sem título"); expect(vazio).toContain("0 perguntas respondidas"); expect(vazio).not.toContain("## O que foi visto");
  });
  it("conversa longa: só as últimas entram, e o resumo avisa", () => {
    const msgs: MsgExport[] = []; for (let i = 0; i < MAX_PERGUNTAS + 3; i++) msgs.push(u(`Pergunta número ${i}?`), a(`Esta é a resposta completa de número ${i} para a pergunta.`));
    const r = ataDaConversa(msgs); expect(r.perguntas).toHaveLength(MAX_PERGUNTAS); expect(r.perguntas[0]!.pergunta).toBe("Pergunta número 3?");
    expect(ataEmMarkdown("x", msgs)).toContain(`Só as ${MAX_PERGUNTAS} últimas entram aqui.`);
  });
});
