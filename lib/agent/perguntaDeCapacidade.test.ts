import { describe, it, expect } from "vitest";
import { perguntaDeCapacidade, pedidoConcreto } from "./perguntaDeCapacidade";
import { EXEMPLOS } from "./roteadorKnn";
import { INTENTS } from "./contracts";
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
      "e ler pdf?", "aura, você consegue lembrar das conversas anteriores?",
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
      // revisão do PR #932 (Sourcery): assunto sem "sobre", pedido de instrução, arquivo "enviado", elipse sem verbo
      "você consegue buscar na internet artigos de dengue?",
      "pode me ensinar a buscar na internet?",
      "consegue abrir o arquivo enviado?",
      "e links?", "e imagens?",
    ]) expect(perguntaDeCapacidade(p), p).toBe(false);
  });
});

describe("roteador: pergunta de capacidade vira sobre_a_aura (sem coleta, sem gráfico)", () => {
  it("a heurística (rede de segurança) manda pra sobre_a_aura", () => {
    expect(classifyHeuristic("e buscar na internet?", {}).intent).toBe("sobre_a_aura");
    expect(classifyHeuristic("voce consegue ler documentos", {}).intent).toBe("sobre_a_aura");
    // a frase que o roteador recebe agora, com a pergunta anterior (lib/agent/continuacao)
    expect(classifyHeuristic("voce consegue ler documentos e buscar na internet?", {}).intent).toBe("sobre_a_aura");
  });

  it("a intenção não coleta nada e tem exemplos no kNN (o conserto que escala é DADO)", () => {
    expect(INTENTS.sobre_a_aura.tools).toEqual([]);
    expect(INTENTS.sobre_a_aura.mode).toBe("quick");
    expect(EXEMPLOS.sobre_a_aura.length).toBeGreaterThanOrEqual(12);
  });

  it("tema ou objeto concreto desfaz um voto em sobre_a_aura", () => {
    for (const p of ["pode abrir esse pdf?", "consegue buscar na internet sobre a crise hídrica?", "lê isso https://x.com/a"]) expect(pedidoConcreto(p), p).toBe(true);
    for (const p of ["você consegue ler pdf?", "o que você consegue fazer?"]) expect(pedidoConcreto(p), p).toBe(false);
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

  it("palavra genérica que sobra não é tema; sigla em maiúsculas é", () => {
    for (const o of ["busca papers atuais", "artigos do último ano", "fontes recentes e confiáveis"]) {
      expect(cabePapersPorAno("pesquisar_fontes", o), o).toBe(false);
    }
    expect(cabePapersPorAno("pesquisar_fontes", "papers sobre IA")).toBe(true);
    expect(cabePapersPorAno("pesquisar_fontes", "fontes de TI na escola")).toBe(true);
  });

  it("com tema, continua saindo", () => {
    expect(cabePapersPorAno("pesquisar_fontes", "fontes sobre ansiedade")).toBe(true);
    expect(cabePapersPorAno("pesquisar_fontes", "artigos sobre sepse neonatal")).toBe(true);
    expect(cabePapersPorAno("explicar_conceito", "qual o estado da arte em CRISPR?")).toBe(true);
  });
});
