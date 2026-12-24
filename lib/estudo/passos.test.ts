import { describe, expect, it } from "vitest";
import { quizEmMarkdown } from "./gerador/licao";
import { blocosDoMarkdown, cardsDoTexto, lerQuiz, passosDaLicao, temTrecho, PALAVRAS_POR_CARD } from "./passos";

const QUIZ = [
  { pergunta: "O que une os ossos do crânio?", opcoes: ["Tendões", "Suturas", "Discos"], certa: 1, porque: "Suturas são articulações fibrosas." },
  { pergunta: "Quanto é $2^3$?", opcoes: ["6", "8"], certa: 1 },
];
const arq = (id: string, conteudo: string, x: object = {}) => ({ id, nome: `${id}.md`, tipo: "texto" as const, conteudo, ...x });
const frase = (n: number, p = "palavra") => Array.from({ length: n }, () => p).join(" ");

describe("lerQuiz", () => {
  it("lê de volta o que o gerador escreve", () => {
    expect(lerQuiz(quizEmMarkdown(QUIZ as never))).toEqual([QUIZ[0], { ...QUIZ[1], porque: undefined }]);
  });
  it("pergunta e porquê com mais de uma linha", () => {
    const q = lerQuiz(quizEmMarkdown([{ pergunta: "Leia:\nx = 1\n\nQuanto vale?", opcoes: ["1", "2"], certa: 0, porque: "Porque\nfoi dado." }] as never));
    expect(q).toHaveLength(1);
    expect(q![0]!.pergunta).toContain("Quanto vale?");
    expect(q![0]!.porque).toBe("Porque\nfoi dado.");
  });
  it("o lugar de cada pergunta vai e volta escondido num comentário, com qualquer pontuação", () => {
    const trecho = "unem-se por \"suturas\" --> fixas", q = [{ ...QUIZ[0], trecho }, QUIZ[1]];
    const md = quizEmMarkdown(q as never);
    expect(md.match(/-->/g)).toHaveLength(1); // o "-->" do trecho não fecha o comentário antes da hora
    expect(lerQuiz(md)!.map((x) => x.trecho)).toEqual([trecho, undefined]);
    expect(quizEmMarkdown(QUIZ as never)).not.toContain("<!--");
  });
  it("sem gabarito, gabarito que não bate ou texto comum: null (segue como texto)", () => {
    expect(lerQuiz("# Quiz\n\n1. A?\n   a) x\n   b) y")).toBeNull();
    expect(lerQuiz("# Quiz\n\n1. A?\n   a) x\n   b) y\n\n<details><summary>Gabarito</summary>\n\n1. d\n\n</details>")).toBeNull();
    expect(lerQuiz("## Resumo\n\ntexto")).toBeNull();
  });
});

describe("cards do texto", () => {
  it("não corta código, fórmula nem resposta escondida", () => {
    const md = "a\n\n```py\nx = 1\n\ny = 2\n```\n\n$$\na\n\nb\n$$\n\n<details><summary>Resposta</summary>\n\num\n\ndois\n\n</details>\n\nz";
    expect(blocosDoMarkdown(md)).toHaveLength(5);
  });
  it("seção longa vira vários cards e nada do texto se perde", () => {
    const md = `## Um\n\n${frase(90)}\n\n${frase(90)}\n\n## Dois\n\ncurto`;
    const c = cardsDoTexto(md);
    expect(c.map((x) => x.titulo)).toEqual(["Um", "Um", "Dois"]);
    expect(c.map((x) => x.md).join("\n\n")).toBe(md);
  });
  it("parágrafo maior que o limite fica inteiro com o título dele", () => {
    const c = cardsDoTexto(`## T\n\n${frase(PALAVRAS_POR_CARD + 50)}`);
    expect(c).toHaveLength(1);
  });
  it("fórmula ou frase curta no fim fica no card de cima; subtítulo desce com o texto dele", () => {
    expect(cardsDoTexto(`${frase(120)}\n\n$$y = f(Wx + b) + c - d$$\n\numa frase curta com mais de dez palavras para passar do limite do card`)).toHaveLength(1);
    const c = cardsDoTexto(`${frase(129)}\n\n### Sub com nome\n\n${frase(60)}`);
    expect(c).toHaveLength(2);
    expect(c[1]!.md.startsWith("### Sub")).toBe(true);
  });
  it("cada ### é uma ideia nova e abre o card dela", () => {
    expect(cardsDoTexto(`## T\n\n${frase(40)}\n\n### B\n\n${frase(40)}\n\n### C\n\n${frase(40)}`)).toHaveLength(3);
  });
  it("a lista não se separa da frase que a apresenta", () => {
    expect(cardsDoTexto(`${frase(125)}:\n\n- ${frase(20)}\n\n- fim`)).toHaveLength(1);
  });
});

describe("passosDaLicao", () => {
  it("a pergunta entra logo depois do trecho de que ela fala; as referências fecham", () => {
    const texto = "## Suturas\n\nOs ossos do crânio se unem por suturas, articulações fibrosas.\n\n## Coluna\n\nTrinta e três vértebras.\n\n## Referências\n\n[1] Gray.";
    const p = passosDaLicao([arq("t", texto), arq("q", quizEmMarkdown([QUIZ[0]] as never))]);
    expect(p.map((x) => x.id)).toEqual(["t:0", "q:q0", "t:1", "t:2"]);
  });
  it("com o trecho guardado pelo gerador, entra exatamente depois dele, mesmo que outro card fale mais do assunto", () => {
    const texto = "## Abertura\n\nO crânio tem **oito ossos** [2] bem encaixados.\n\n## Suturas\n\nOs ossos do crânio se unem por suturas fibrosas.";
    const p = passosDaLicao([arq("t", texto), arq("q", quizEmMarkdown([{ ...QUIZ[0], trecho: "o cranio tem oito ossos bem encaixados" }] as never))]);
    expect(p.map((x) => x.id)).toEqual(["t:0", "q:q0", "t:1"]);
    expect(temTrecho(texto, "tem 1")).toBe(false);
    expect(temTrecho(texto, "o crânio tem nove ossos")).toBe(false);
  });
  it("pergunta sem trecho parecido vai para o fim do corpo, antes das referências", () => {
    const p = passosDaLicao([arq("t", "## Coluna\n\nVértebras.\n\n## Referências\n\n[1] Gray."), arq("q", quizEmMarkdown([QUIZ[0]] as never))]);
    expect(p.map((x) => x.id)).toEqual(["t:0", "q:q0", "t:1"]);
  });
  it("o que não é texto vira um card do arquivo; quiz quebrado e lição só com quiz não somem", () => {
    expect(passosDaLicao([arq("i", "<svg/>", { tipo: "imagem" }), arq("s", "", { ref: { studio: "x" } })]).map((x) => x.tipo)).toEqual(["arquivo", "arquivo"]);
    expect(passosDaLicao([arq("q", "# Quiz\n\n1. Só isso?")]).map((x) => x.tipo)).toEqual(["texto"]);
    expect(passosDaLicao([arq("q", quizEmMarkdown(QUIZ as never))]).map((x) => x.tipo)).toEqual(["pergunta", "pergunta"]);
    expect(passosDaLicao([])).toEqual([]);
  });
});
