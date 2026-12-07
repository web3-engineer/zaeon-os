import { describe, it, expect } from "vitest";
import { perguntaDeCapacidade } from "./perguntaDeCapacidade";
import { classifyHeuristic } from "./router";
import { cabePapersPorAno, graficosDoTurno } from "./graficosDoTurno";

// A conversa do dono (07/12/2026, ChatTurn 6b16fd98… em prod): duas perguntas sobre a Aura, e a segunda virou busca de
// literatura + "Papers por ano — e buscar na internet" + "A base de documentos fornecida não contém…".
describe("pergunta sobre o que a Aura consegue fazer", () => {
  it("as duas mensagens da conversa do dono são perguntas de capacidade", () => {
    expect(perguntaDeCapacidade("voce consegue ler documentos")).toBe(true);
    expect(perguntaDeCapacidade("e buscar na internet?")).toBe(true);
  });

  it("variações do jeito que o aluno escreve", () => {
    for (const p of [
      "você consegue ler PDF?", "vc pode abrir links?", "consegue ver imagens?", "dá pra mandar arquivo aqui?",
      "você tem acesso à internet?", "tem como você assistir vídeo do youtube?", "você lê planilha?",
      "e ler pdf?", "e imagens?", "aura, você consegue lembrar das conversas anteriores?",
    ]) expect(perguntaDeCapacidade(p), p).toBe(true);
  });

  it("pedido com TEMA, objeto concreto ou conteúdo não é pergunta de capacidade", () => {
    for (const p of [
      "você pode me explicar a mitose?",                         // pedido educado, sem meio
      "consegue buscar na internet sobre a crise hídrica?",      // tem tema → é tarefa
      "pode abrir esse pdf?",                                    // objeto concreto → ler o anexo de verdade
      "consegue ler o documento que eu mandei?",
      "resume isso: https://exemplo.com/artigo",
      "me passa fontes sobre ansiedade em universitários",
      "como funciona um buscador da internet e por que alguns resultados aparecem primeiro que outros na página",
      "o que é a internet?",
    ]) expect(perguntaDeCapacidade(p), p).toBe(false);
  });
});

describe("roteador: pergunta de capacidade vira conversa (sem coleta, sem gráfico)", () => {
  it("a heurística manda pra conversa", () => {
    expect(classifyHeuristic("e buscar na internet?", {}).intent).toBe("conversa");
    expect(classifyHeuristic("voce consegue ler documentos", {}).intent).toBe("conversa");
  });

  it("pedido de fontes continua pedido de fontes", () => {
    expect(classifyHeuristic("me indique fontes sobre mudanças climáticas", {}).intent).toBe("pesquisar_fontes");
  });
});

describe("'Papers por ano' precisa de um TEMA", () => {
  const fontes = [{ year: 2012 }, { year: 2015 }, { year: 2018 }, { year: 2020 }, { year: 2023 }];

  it("o caso do dono: mesmo se o roteador errar, a série não sai sem tema", () => {
    expect(cabePapersPorAno("pesquisar_fontes", "e buscar na internet?")).toBe(false);
    expect(graficosDoTurno({ fontes, env: {}, intent: "pesquisar_fontes", objetivo: "e buscar na internet?" })).toEqual([]);
  });

  it("pedido sem assunto (só o verbo e o meio) não tem do que contar papers", () => {
    for (const o of ["busca papers", "me passa fontes", "pesquisa na web", "quero referências"]) {
      expect(cabePapersPorAno("pesquisar_fontes", o), o).toBe(false);
    }
  });

  it("com tema, continua saindo", () => {
    expect(cabePapersPorAno("pesquisar_fontes", "fontes sobre ansiedade")).toBe(true);
    expect(cabePapersPorAno("pesquisar_fontes", "artigos sobre sepse neonatal")).toBe(true);
    expect(cabePapersPorAno("explicar_conceito", "qual o estado da arte em CRISPR?")).toBe(true);
  });
});
