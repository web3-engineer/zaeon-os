import { describe, expect, it } from "vitest";
import { validarMermaid } from "@/lib/chat/diagrama";
import { parseGrafico } from "@/lib/chat/grafico";
import { parsePassos } from "@/lib/chat/passos";
import { parseSimulacao } from "@/lib/chat/simulacao";
import { parseCodigoPassos } from "@/lib/chat/codigoPassos";
import { ESTUDO_EXATAS } from "./exemploExatas";
import { entregaResposta } from "./gerador/visual";
import { lerQuiz, passosDaLicao, separarPalco, temTrecho } from "./passos";

const ABRE: Record<string, (s: string) => boolean> = {
  simulacao: (s) => parseSimulacao(s).ok, grafico: (s) => parseGrafico(s).ok, passos: (s) => parsePassos(s).ok, "codigo-passos": (s) => parseCodigoPassos(s).ok, mermaid: (s) => validarMermaid(s).ok,
};
describe.each(ESTUDO_EXATAS.arvore.flatMap((m) => m.filhos.map((l) => [l.titulo, l.id] as const)))("a lição de exemplo %s", (_t, id) => {
  const as = ESTUDO_EXATAS.arquivos.filter((a) => a.noId === id), texto = as.find((a) => a.nome === "Lição.md")!.conteudo, quiz = lerQuiz(as.find((a) => a.nome === "Quiz.md")!.conteudo)!;
  const visuais = as.filter((a) => a.tipo === "diagrama");
  it("todo visual abre, está no lugar certo e não entrega a resposta", () => {
    expect(quiz.every((q) => temTrecho(texto, q.trecho))).toBe(true);
    for (const v of visuais) {
      const [, lang, corpo] = v.conteudo.match(/^```([\w-]+)\n([\s\S]*)\n```$/)!;
      expect(ABRE[lang](corpo), v.nome).toBe(true);
      if (v.ref?.trecho) expect(temTrecho(texto, v.ref.trecho), v.nome).toBe(true);
      for (const p of v.ref?.perguntas ?? []) expect(entregaResposta(v.nome, quiz.find((q) => q.pergunta === p)! as never), v.nome).toBe(false);
    }
  });
  it("cada pergunta puxa o visual que a explica (na engenharia reversa ele é só apoio)", () => {
    const { cards, visuais: ids, alvo } = separarPalco(passosDaLicao(as), as);
    cards.forEach((c, i) => {
      if (c.tipo !== "pergunta" || id === "x-rev") return;
      expect(as.find((a) => a.id === ids[alvo[i]])!.ref!.perguntas).toContain(c.q.pergunta);
    });
    expect(visuais.length).toBeLessThanOrEqual(id === "x-rev" ? 2 : 6);
  });
});
