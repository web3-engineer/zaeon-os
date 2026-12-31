import { describe, expect, it, vi } from "vitest";
import { contarFalha, gerarLicao, quizEmMarkdown, retomarSeParada, type ConteudoLicao, type GenTexto, type LicaoDb } from "./licao";
import { lerQuiz } from "@/lib/estudo/passos";
import type { Geracao } from "./criar";
import type { GenJson } from "@/lib/map/gatekeeper";

vi.mock("./video", async (orig) => ({ ...(await orig<typeof import("./video")>()), buscarVideoDaLicao: async () => null }));
// a busca acadêmica de verdade não roda no teste: sem `fontes` injetadas, a lição sai sem citação
vi.mock("./referencias", async (orig) => ({ ...(await orig<typeof import("./referencias")>()), buscarFontes: async () => [] }));

// o que a lição mostra tem teste próprio (visual.test): aqui a escolha não roda, só o lugar dela na ordem
vi.mock("./visual", () => ({ escolherVisuais: async () => [], fontesDeVisual: async () => ({}) }));

// a conferência de fatos tem teste próprio (conferencia.test) e chama o modelo de verdade: aqui só quando o teste a injeta
vi.mock("./conferencia", async (orig) => ({ ...(await orig<typeof import("./conferencia")>()), conferenciaLigada: () => false }));

const secao = (t: string) => `## ${t}\n\n${Array.from({ length: 5 }, () => "Uma lição de verdade, com começo, meio e fim. ".repeat(6).trim()).join("\n\n")}`;
const md = (codigo = true) => ["Por que isso importa", "A ideia central", "Como funciona"].map(secao).join("\n\n") +
  "\n\n```mermaid\nflowchart LR\n  A --> B\n```\n\n" + ["Exemplo resolvido", "Resumo"].map(secao).join("\n\n") + "\n" + (codigo ? "\n```tsx arquivo\nexport default () => <p>oi</p>;\n```\n" : "");
const quiz = Array.from({ length: 5 }, (_, i) => ({ pergunta: `P${i + 1}?`, opcoes: ["a", "b", "c"], certa: i % 3 }));
const bom = (): Record<string, unknown> => ({ quiz });
/** a lição sai do `escrever` (markdown); o quiz, do `gen` (JSON) */
const escrever = (() => vi.fn(async () => md()))() as unknown as GenTexto;
const semEmbaralhar = () => 0.999;

describe("quizEmMarkdown", () => {
  it("numera, letra as opções e esconde o gabarito", () => {
    const md = quizEmMarkdown(quiz.slice(0, 2) as ConteudoLicao["quiz"]);
    expect(md).toContain("1. P1?");
    expect(md).toContain("   a) a");
    expect(md).toContain("<details><summary>Gabarito</summary>");
    expect(md).toContain("1. a");
    expect(md).toContain("2. b");
  });
});

/** um Mongo de mentira pros comandos crus que o licao.ts manda (findAndModify / update com $inc $addToSet $set $max) */
type OpcoesFake = { falharComandos?: number; extJson?: boolean };
function aplicar(estudo: any, u: any) {
  const g = (estudo.geracao ??= {});
  const campo = (k: string) => k.split(".")[1];
  for (const [k, v] of Object.entries(u.$inc ?? {})) g[campo(k)] = (g[campo(k)] ?? 0) + (v as number);
  for (const [k, v] of Object.entries(u.$addToSet ?? {})) { const l = (g[campo(k)] ??= []); if (!l.includes(v)) l.push(v); }
  for (const [k, v] of Object.entries(u.$set ?? {})) g[campo(k)] = v;
  for (const [k, v] of Object.entries(u.$max ?? {})) g[campo(k)] = Math.max(g[campo(k)] ?? -Infinity, v as number);
}
function casa(estudo: any, q: any): boolean {
  if (q._id?.$oid !== estudo.id) return false;
  for (const [k, v] of Object.entries(q)) {
    if (k === "_id") continue;
    const atual = estudo.geracao?.[k.split(".")[1]];
    if (v && typeof v === "object" && "$lt" in (v as any)) { if (!(typeof atual === "number" && atual < (v as any).$lt)) return false; }
    else if (atual !== v) return false;
  }
  return true;
}
/** extJson: o Prisma devolvendo números no Extended JSON canônico ({ $numberInt }) */
const comoExt = (g: any) => JSON.parse(JSON.stringify(g), (_k, v) => (typeof v === "number" ? { $numberInt: String(v) } : v));
async function mongoDeMentira(estudo: any, cmd: any, o: OpcoesFake): Promise<unknown> {
  if (o.falharComandos && o.falharComandos > 0) { o.falharComandos--; throw new Error("mongo caiu"); }
  if (cmd.findAndModify) {
    if (!casa(estudo, cmd.query)) return { value: null, ok: 1 };
    aplicar(estudo, cmd.update);
    const g = JSON.parse(JSON.stringify(estudo.geracao));
    return { value: { _id: { $oid: estudo.id }, geracao: o.extJson ? comoExt(g) : g }, ok: 1 };
  }
  if (cmd.update) { for (const x of cmd.updates) if (casa(estudo, x.q)) aplicar(estudo, x.u); return { n: 1, ok: 1 }; }
  throw new Error("comando estranho");
}

function fake(dominio = "saude", o: OpcoesFake = {}) {
  const geracao: Geracao = { estado: "gerando", total: 2, feitas: 0, falhas: 0, ordem: ["l1", "l2"], objetivos: { l1: "o1", l2: "o2" } };
  const estudo: any = {
    id: "e1", ownerId: "u1", titulo: "Tema", dominio, coletivo: true, geracao,
    arvore: [
      { id: "m1", tipo: "modulo", titulo: "Fundamento", filhos: [{ id: "l1", tipo: "licao", titulo: "Lição 1", filhos: [] }] },
      { id: "m3", tipo: "modulo", titulo: "Produto", filhos: [{ id: "l2", tipo: "licao", titulo: "Lição 2", filhos: [] }] },
    ],
  };
  const arquivos: any[] = [];
  let n = 0;
  const db: LicaoDb = {
    estudo: { findUnique: async ({ where }: any) => (where.id === "e1" ? estudo : null) } as any,
    estudoArquivo: {
      findFirst: async ({ where }: any) => arquivos.find((a) => a.estudoId === where.estudoId && a.chave === where.chave) ?? null,
      findMany: async ({ where }: any) => arquivos.filter((a) => a.estudoId === where.estudoId && (!where.noId || a.noId === where.noId) && (!where.origem || a.origem === where.origem)),
      create: async ({ data }: any) => { const a = { id: `a${++n}`, createdAt: new Date(), ...data }; arquivos.push(a); return a; },
    } as any,
    $runCommandRaw: (cmd: any) => mongoDeMentira(estudo, cmd, o),
  };
  return { db, estudo, arquivos };
}

describe("gerarLicao", () => {
  it("grava a explicação (com o desenho dentro) e o quiz, com as chaves ia:<noId>:… e o título da lição no nome; soma feitas; avisa", async () => {
    const { db, estudo, arquivos } = fake();
    const gen = vi.fn(async () => bom()) as unknown as GenJson;
    const escreveu = vi.fn(async () => md(false));
    const avisar = vi.fn(async () => undefined);
    expect(await gerarLicao({ db, escrever: escreveu, rand: semEmbaralhar, gen, avisar }, "e1", "l1")).toBe("feita");
    expect(arquivos.map((a) => a.chave).sort()).toEqual(["ia:l1:quiz", "ia:l1:texto"]);
    expect(arquivos.map((a) => a.nome).sort()).toEqual(["Lição 1.md", "Quiz — Lição 1.md"]);
    expect(escreveu).toHaveBeenCalledTimes(1); // passou no método de primeira
    expect(arquivos.every((a) => a.origem === "ia" && a.noId === "l1")).toBe(true);
    expect(estudo.geracao).toMatchObject({ feitas: 1, estado: "gerando" });
    expect(avisar).toHaveBeenCalledWith("licao-pronta", { noId: "l1" });
    expect((escreveu.mock.calls[0] as unknown[])[1]).toContain("o1");
    // o quiz sai do TEXTO pronto, frio
    expect((gen as any).mock.calls[0][1]).toContain("## Exemplo resolvido");
    expect((gen as any).mock.calls[0][2]).toMatchObject({ temperature: 0.2 });
    // o desenho mora dentro da explicação, antes do exemplo
    const texto = arquivos.find((a) => a.chave === "ia:l1:texto").conteudo as string;
    expect(texto).toContain("```mermaid\nflowchart LR\n  A --> B\n```");
    expect(texto.indexOf("```mermaid")).toBeLessThan(texto.indexOf("## Exemplo resolvido"));
  });
  it("os fatos são conferidos antes do quiz e dos visuais: os dois nascem do texto corrigido, e a pergunta de gabarito errado é consertada", async () => {
    const { db, arquivos } = fake();
    const errado = md(false).replace("## Resumo", "A valva mitral tem três folhetos finos.\n\n## Resumo").replace("A --> B", 'A["Mitral, três folhetos"] --> B');
    const gen = vi.fn(async () => bom()) as unknown as GenJson;
    const visuais = vi.fn(async () => []);
    const certas = quiz.map((q, i) => ({ n: i + 1, certas: [i === 1 ? "c" : "abc"[q.certa]], porque: "refiz" }));
    let leituras = 0, resolucoes = 0;
    const confere = async (system: string, user: string) => {
      if (/REVISOR/.test(system)) return { erros: leituras++ ? [] : [["A valva mitral tem três folhetos finos", "A valva mitral tem dois folhetos finos"], ["Mitral, três folhetos", "Mitral, dois folhetos"]].map(([trecho, correcao]) => ({ trecho, correcao, problema: "são dois", busca: "mitral valve" })) };
      if (/JUIZ/.test(system)) return { vereditos: user.split(/^### Caso /m).slice(1).map((c, i) => ({ n: i + 1, certa: /^A: .*dois/m.test(c) ? "A" : "B" })) };
      return { respostas: resolucoes++ ? [{ n: 1, certas: ["c"], porque: "refiz" }] : certas };
    };
    await gerarLicao({ db, escrever: vi.fn(async () => errado) as unknown as GenTexto, rand: semEmbaralhar, gen, visuais, conferencia: { gen: confere as never, provas: async () => [] } }, "e1", "l1");
    const texto = arquivos.find((a) => a.chave === "ia:l1:texto").conteudo as string;
    expect(texto).toContain("dois folhetos finos");
    expect(texto).not.toContain("três folhetos");
    expect((gen as any).mock.calls[0][1]).toContain("dois folhetos finos"); // o pedido do quiz
    expect((visuais.mock.calls[0] as unknown[])[0]).toMatchObject({ texto, diagrama: expect.stringContaining("dois folhetos") });
    const guardado = lerQuiz(arquivos.find((a) => a.chave === "ia:l1:quiz").conteudo)!;
    expect(guardado[1]).toMatchObject({ certa: 2, porque: "refiz" });
  });
  it("conferência fora do ar: a lição sai do mesmo jeito", async () => {
    const { db, arquivos } = fake();
    await gerarLicao({ db, escrever: vi.fn(async () => md(false)) as unknown as GenTexto, rand: semEmbaralhar, gen: (async () => bom()) as unknown as GenJson, conferencia: { gen: (async () => { throw new Error("fora"); }) as never, provas: async () => [] } }, "e1", "l1");
    expect(arquivos.map((a) => a.chave).sort()).toEqual(["ia:l1:quiz", "ia:l1:texto"]);
  });
  it("o lugar da pergunta só é guardado se o trecho está mesmo no texto", async () => {
    const { db, arquivos } = fake();
    const comTrecho = quiz.map((q, i) => (i === 0 ? { ...q, trecho: "de verdade, com começo, meio e fim" } : i === 1 ? { ...q, trecho: "uma frase que o modelo inventou agora" } : q));
    await gerarLicao({ db, escrever: vi.fn(async () => md(false)) as unknown as GenTexto, rand: semEmbaralhar, gen: (async () => ({ quiz: comTrecho })) as unknown as GenJson }, "e1", "l1");
    const guardado = lerQuiz(arquivos.find((a) => a.chave === "ia:l1:quiz").conteudo)!;
    expect(guardado.map((q) => q.trecho)).toEqual(["de verdade, com começo, meio e fim", undefined, undefined, undefined, undefined]);
  });
  it("com fontes: o pedido leva a lista numerada, a lição sem citação volta, e as Referências são montadas pelo código", async () => {
    const { db, arquivos } = fake();
    const FONTES = [1, 2, 3, 4].map((n) => ({ n, titulo: `Artigo ${n}`, autores: [`Autora ${n}`], ano: 2020 + n, doi: `10.1/${n}` }));
    const comCitacao = md(false).replace("## Resumo", "## O que a literatura diz\n\nOs estudos mostram o efeito [1] e a variação [2, 3].\n\n## Resumo") +
      "\n\n## Referências\n\n1. Inventada (1999). Livro que não existe.";
    const escreveu = vi.fn().mockResolvedValueOnce(md(false)).mockResolvedValue(comCitacao);
    await gerarLicao({ db, escrever: escreveu as unknown as GenTexto, rand: semEmbaralhar, gen: (async () => bom()) as unknown as GenJson, fontes: async () => FONTES }, "e1", "l1");
    expect((escreveu.mock.calls[0] as unknown[])[1]).toContain("[3] Autora 3 (2023). Artigo 3.");
    expect(escreveu).toHaveBeenCalledTimes(2);
    expect((escreveu.mock.calls[1] as unknown[])[1]).toContain("faltou citar as fontes");
    const texto = arquivos.find((a) => a.chave === "ia:l1:texto").conteudo as string;
    expect(texto).not.toContain("Livro que não existe"); // a lista do modelo sai
    expect(texto).toMatch(/## Referências\n\n1\. Autora 1 \(2021\)\. \*\*Artigo 1\*\*\. https:\/\/doi\.org\/10\.1\/1\n2\. /);
    expect(texto).toContain("## Para ir além\n\n- Autora 4 (2024)");
  });
  it("a 1ª lição chamada Introdução usa o molde da introdução (história, mapa, vocabulário)", async () => {
    const { db, estudo } = fake();
    (estudo.arvore as any)[0].filhos[0].titulo = "Introdução: o tema";
    const escreveu = vi.fn(async () => md(false));
    await gerarLicao({ db, escrever: escreveu as unknown as GenTexto, rand: semEmbaralhar, gen: (async () => bom()) as unknown as GenJson }, "e1", "l1");
    const system = (escreveu.mock.calls[0] as unknown[])[0] as string;
    expect(system).toContain("## Um pouco de história");
    expect(system).toContain("## Vocabulário essencial");
    expect((escreveu.mock.calls[0] as unknown[])[1]).toContain("não invente referências");
  });
  it("lição sem desenho: pede de novo dizendo o que faltou e grava a que passou", async () => {
    const { db, arquivos } = fake();
    const semDesenho = md(false).replace(/```mermaid[\s\S]*?```/, "");
    const escreveu = vi.fn().mockResolvedValueOnce(semDesenho).mockResolvedValue(md(false));
    await gerarLicao({ db, escrever: escreveu as unknown as GenTexto, rand: semEmbaralhar, gen: (async () => bom()) as unknown as GenJson }, "e1", "l1");
    expect(escreveu).toHaveBeenCalledTimes(2);
    expect((escreveu.mock.calls[1] as unknown[])[1]).toContain("faltou o desenho");
    expect(arquivos.find((a) => a.chave === "ia:l1:texto").conteudo).toContain("```mermaid");
  });
  it("nunca passa no método: depois de 3 tentativas grava a melhor (com corpo) em vez de perder a lição", async () => {
    const { db, arquivos } = fake();
    const semDesenho = md(false).replace(/```mermaid[\s\S]*?```/, "");
    const escreveu = vi.fn(async () => semDesenho);
    await gerarLicao({ db, escrever: escreveu as unknown as GenTexto, rand: semEmbaralhar, gen: (async () => bom()) as unknown as GenJson }, "e1", "l1");
    expect(escreveu).toHaveBeenCalledTimes(3);
    expect(arquivos.some((a) => a.chave === "ia:l1:texto")).toBe(true);
  });
  it("vídeo achado vira um arquivo da lição; busca que falha não derruba a lição", async () => {
    const a = fake();
    const video = vi.fn(async () => ({ id: "abcdefghijk", titulo: "Aula de sensores", canal: "Canal X" }));
    await gerarLicao({ db: a.db, escrever, rand: semEmbaralhar, gen: (async () => bom()) as unknown as GenJson, video }, "e1", "l1");
    expect(video).toHaveBeenCalledWith("Lição 1", "Tema", false);
    expect(a.arquivos.find((x) => x.chave === "ia:l1:video")).toMatchObject({ nome: "Vídeo — Lição 1.md", conteudo: "[Aula de sensores — Canal X](https://www.youtube.com/watch?v=abcdefghijk)\n" });
    const b = fake();
    await gerarLicao({ db: b.db, escrever, rand: semEmbaralhar, gen: (async () => bom()) as unknown as GenJson, video: async () => { throw new Error("caiu"); } }, "e1", "l1");
    expect(b.arquivos.map((x) => x.chave).sort()).toEqual(["ia:l1:quiz", "ia:l1:texto"]);
  });
  it("os visuais saem do texto e das perguntas prontos e são gravados ANTES do texto; a lição-chave pede vídeo curado", async () => {
    const { db, arquivos, estudo } = fake();
    estudo.titulo = "Física básica"; estudo.geracao.chave = ["l1"];
    const visuais = vi.fn(async () => [{ nome: "A curva", tipo: "diagrama" as const, conteudo: "```simulacao\n{}\n```", ref: { trecho: "com começo, meio e fim", perguntas: ["P1?"] } }]);
    const video = vi.fn(async () => null), escreveu = vi.fn(async () => md(false));
    await gerarLicao({ db, escrever: escreveu as unknown as GenTexto, rand: semEmbaralhar, gen: (async () => bom()) as unknown as GenJson, visuais, video }, "e1", "l1");
    expect(visuais).toHaveBeenCalledWith(expect.objectContaining({ titulo: "Lição 1", area: "fisica", diagrama: expect.stringContaining("A --> B"), quiz: expect.arrayContaining([expect.objectContaining({ pergunta: "P1?" })]) }));
    expect(arquivos.map((a) => a.chave)).toEqual(["ia:l1:visual:1", "ia:l1:quiz", "ia:l1:texto"]);
    expect(arquivos[0]).toMatchObject({ nome: "A curva", origem: "ia", ref: { perguntas: ["P1?"] } });
    expect(video).toHaveBeenCalledWith("Lição 1", "Física básica", true);
    expect((escreveu.mock.calls[0] as unknown[])[0]).toContain("unidades do SI");
  });
  it("engenharia reversa num estudo de código: a lição é de Ghidra e não ganha o exemplo de navegador", async () => {
    const { db, arquivos, estudo } = fake("codigo");
    estudo.titulo = "Engenharia reversa com Ghidra";
    const escreveu = vi.fn(async () => md(true));
    await gerarLicao({ db, escrever: escreveu as unknown as GenTexto, rand: semEmbaralhar, gen: (async () => bom()) as unknown as GenJson }, "e1", "l2");
    expect((escreveu.mock.calls[0] as unknown[])[0]).toContain("OBSERVADO");
    expect(arquivos.some((a) => a.chave === "ia:l2:codigo")).toBe(false);
  });
  it("lição curta (o modelo resumiu) três vezes: lança e não grava nada", async () => {
    const { db, arquivos } = fake();
    const curta = vi.fn(async () => "## Ideia\n\nCurta demais.");
    await expect(gerarLicao({ db, escrever: curta as unknown as GenTexto, gen: (async () => bom()) as unknown as GenJson }, "e1", "l1")).rejects.toThrow();
    expect(curta).toHaveBeenCalledTimes(3);
    expect(arquivos).toHaveLength(0);
  });
  it("domínio código numa lição de Produto grava também o código", async () => {
    const { db, arquivos } = fake("codigo");
    await gerarLicao({ db, escrever, rand: semEmbaralhar, gen: (async () => bom()) as unknown as GenJson }, "e1", "l2");
    const c = arquivos.find((a) => a.chave === "ia:l2:codigo");
    expect(c).toMatchObject({ tipo: "codigo", lang: "tsx", nome: "Exemplo — Lição 2.tsx" });
  });
  it("de novo → ja_tinha, sem modelo e sem somar", async () => {
    const { db, estudo } = fake();
    const gen = vi.fn(async () => bom()) as unknown as GenJson;
    await gerarLicao({ db, escrever, rand: semEmbaralhar, gen }, "e1", "l1");
    expect(await gerarLicao({ db, escrever, rand: semEmbaralhar, gen }, "e1", "l1")).toBe("ja_tinha");
    expect(gen).toHaveBeenCalledTimes(1);
    expect(estudo.geracao.feitas).toBe(1);
  });
  it("a última lição fecha estado pronto", async () => {
    const { db, estudo } = fake();
    const gen = (async () => bom()) as unknown as GenJson;
    await gerarLicao({ db, escrever, rand: semEmbaralhar, gen }, "e1", "l1");
    await gerarLicao({ db, escrever, rand: semEmbaralhar, gen }, "e1", "l2");
    expect(estudo.geracao).toMatchObject({ feitas: 2, estado: "pronto" });
  });
  it("lixo duas vezes lança (a fila tenta de novo)", async () => {
    const { db, arquivos } = fake();
    await expect(gerarLicao({ db, escrever, rand: semEmbaralhar, gen: (async () => ({})) as unknown as GenJson }, "e1", "l1")).rejects.toThrow();
    expect(arquivos).toHaveLength(0);
  });
});

describe("contarFalha", () => {
  it("na última: pronto com falhas 1", async () => {
    const { db, estudo } = fake();
    await gerarLicao({ db, escrever, rand: semEmbaralhar, gen: (async () => bom()) as unknown as GenJson }, "e1", "l1");
    await contarFalha(db, "e1", "l2");
    expect(estudo.geracao).toMatchObject({ feitas: 1, falhas: 1, estado: "pronto" });
    expect(estudo.geracao.falharam).toEqual(["l2"]);
  });
});

describe("contagem à prova de repetição (revisão final)", () => {
  const gen = (async () => bom()) as unknown as GenJson;
  it("o Mongo cai DEPOIS do texto gravado: a repetição (ja_tinha) completa a contagem", async () => {
    const { db, estudo } = fake("saude");
    const o = { falharComandos: 1 };
    (db as any).$runCommandRaw = (cmd: any) => mongoDeMentira(estudo, cmd, o);
    await expect(gerarLicao({ db, escrever, rand: semEmbaralhar, gen, avisar: async () => undefined }, "e1", "l1")).rejects.toThrow("mongo caiu");
    expect(await gerarLicao({ db, escrever, rand: semEmbaralhar, gen, avisar: async () => undefined }, "e1", "l1")).toBe("ja_tinha");
    expect(estudo.geracao).toMatchObject({ feitas: 1, prontas: ["l1"] });
  });
  it("a mesma lição contada duas vezes não soma duas vezes", async () => {
    const { db, estudo } = fake("saude");
    await gerarLicao({ db, escrever, rand: semEmbaralhar, gen, avisar: async () => undefined }, "e1", "l1");
    await gerarLicao({ db, escrever, rand: semEmbaralhar, gen, avisar: async () => undefined }, "e1", "l1");
    await contarFalha(db, "e1", "l2", async () => undefined);
    await contarFalha(db, "e1", "l2", async () => undefined);
    expect(estudo.geracao).toMatchObject({ feitas: 1, falhas: 1, estado: "pronto" });
  });
  it("números no Extended JSON canônico ({ $numberInt }) ainda fecham o estudo", async () => {
    const { db, estudo } = fake("saude", { extJson: true });
    await gerarLicao({ db, escrever, rand: semEmbaralhar, gen, avisar: async () => undefined }, "e1", "l1");
    expect(estudo.geracao.estado).toBe("gerando");
    await gerarLicao({ db, escrever, rand: semEmbaralhar, gen, avisar: async () => undefined }, "e1", "l2");
    expect(estudo.geracao.estado).toBe("pronto");
  });
});

describe("retomarSeParada", () => {
  const agora = 10_000_000;
  it("parada há mais de 15 min: reserva (tocadaEm = agora) e põe na fila só as que faltam", async () => {
    const { db, estudo } = fake();
    Object.assign(estudo.geracao, { tocadaEm: agora - 16 * 60_000, prontas: ["l1"], falharam: [] });
    const enfileirar = vi.fn(async () => "inline" as const);
    expect(await retomarSeParada(db, "e1", estudo.geracao, { agora, enfileirar })).toBe(true);
    expect(enfileirar).toHaveBeenCalledWith("e1", ["l2"]);
    expect(estudo.geracao.tocadaEm).toBe(agora);
  });
  it("mexeu há pouco, já pronta ou outra leitura reservou antes: nada", async () => {
    const { db, estudo } = fake();
    const enfileirar = vi.fn(async () => "inline" as const);
    Object.assign(estudo.geracao, { tocadaEm: agora - 60_000 });
    expect(await retomarSeParada(db, "e1", estudo.geracao, { agora, enfileirar })).toBe(false);
    const visto = { ...estudo.geracao, tocadaEm: agora - 11 * 60_000 };
    estudo.geracao.tocadaEm = agora - 30_000; // outra leitura já reservou
    expect(await retomarSeParada(db, "e1", visto, { agora, enfileirar })).toBe(false);
    expect(await retomarSeParada(db, "e1", { ...visto, estado: "pronto" }, { agora, enfileirar })).toBe(false);
    expect(enfileirar).not.toHaveBeenCalled();
  });
});

describe("fim do módulo: o 3D (aoFecharModulo)", () => {
  const forma = { tipo: "esfera", em: [0, 0, 0], gira: [0, 0, 0], tam: [1, 1, 1], cor: "#c0392b" };
  const CENA = { titulo: "Coração", resumo: "Gire e toque.", vistas: [{ id: "fora", nome: "Por fora" }], partes: ["a", "b", "c"].map((id) => ({ id, nome: id, texto: "O que faz.", vista: "fora", formas: [forma] })) };
  const escrever = (async () => md(false)) as unknown as GenTexto;
  const quizGen = (async () => bom()) as unknown as GenJson;

  it("a última lição do módulo ficou pronta: chama uma vez, com o módulo, o estudo e as lições (com objetivo)", async () => {
    const { db } = fake();
    const aoFecharModulo = vi.fn(async () => undefined);
    expect(await gerarLicao({ db, escrever, rand: semEmbaralhar, gen: quizGen, avisar: async () => undefined, aoFecharModulo }, "e1", "l1")).toBe("feita");
    expect(aoFecharModulo).toHaveBeenCalledTimes(1);
    expect(aoFecharModulo).toHaveBeenCalledWith({ estudoId: "e1", noId: "m1", estudo: "Tema", modulo: "Fundamento", licoes: [{ titulo: "Lição 1", objetivo: "o1" }] });
  });

  it("ainda falta lição no módulo: não chama; a que fecha, chama (lição que falhou também conta como resolvida)", async () => {
    const { db, estudo } = fake();
    estudo.arvore = [{ id: "m1", tipo: "modulo", titulo: "Fundamento", filhos: [{ id: "l1", tipo: "licao", titulo: "Lição 1", filhos: [] }, { id: "l2", tipo: "licao", titulo: "Lição 2", filhos: [] }, { id: "l3", tipo: "licao", titulo: "Lição 3", filhos: [] }] }];
    estudo.geracao.ordem = ["l1", "l2", "l3"]; estudo.geracao.total = 3;
    const aoFecharModulo = vi.fn(async () => undefined);
    const deps = { db, escrever, rand: semEmbaralhar, gen: quizGen, avisar: async () => undefined, aoFecharModulo };
    await gerarLicao(deps, "e1", "l1");
    expect(aoFecharModulo).not.toHaveBeenCalled();
    await contarFalha(db, "e1", "l3", async () => undefined);
    await gerarLicao(deps, "e1", "l2");
    expect(aoFecharModulo).toHaveBeenCalledTimes(1);
    expect((aoFecharModulo.mock.calls[0] as unknown as [{ licoes: unknown[] }])[0].licoes).toHaveLength(3);
  });

  it("o 3D caiu: a lição continua feita", async () => {
    const { db } = fake();
    const aviso = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(await gerarLicao({ db, escrever, rand: semEmbaralhar, gen: quizGen, avisar: async () => undefined, aoFecharModulo: async () => { throw new Error("modelo caiu"); } }, "e1", "l1")).toBe("feita");
    expect(aviso).toHaveBeenCalled();
    aviso.mockRestore();
  });

  it("padrão: desligado não gera nem grava; com ESTUDO_VISUAL3D=1 o modelo escreve a cena, ela é guardada e a sala é avisada", async () => {
    const criados: any[] = [];
    const comVisual = (db: LicaoDb) => Object.assign(db, { estudoVisual3D: {
      findFirst: async ({ where }: any) => criados.find((v) => v.estudoId === where.estudoId && v.noId === where.noId) ?? null,
      findUnique: async () => null, findMany: async () => criados,
      create: async ({ data }: any) => { const v = { id: "f".repeat(24), ...data }; criados.push(v); return v; },
    } });
    const gen = vi.fn(async (system: string) => (system.includes("modela em 3D") ? CENA : bom())) as unknown as GenJson;
    const antes = process.env.ESTUDO_VISUAL3D;
    try {
      delete process.env.ESTUDO_VISUAL3D;
      const a = fake(); const avisarA = vi.fn(async () => undefined);
      await gerarLicao({ db: comVisual(a.db), escrever, rand: semEmbaralhar, gen, avisar: avisarA }, "e1", "l1");
      expect(criados).toHaveLength(0);
      expect(avisarA).not.toHaveBeenCalledWith("visual3d-pronto", expect.anything());
      process.env.ESTUDO_VISUAL3D = "1";
      const b = fake(); const avisarB = vi.fn(async () => undefined);
      await gerarLicao({ db: comVisual(b.db), escrever, rand: semEmbaralhar, gen, avisar: avisarB }, "e1", "l1");
      expect(criados).toHaveLength(1);
      expect(criados[0]).toMatchObject({ estudoId: "e1", noId: "m1", titulo: "Coração" });
      expect(criados[0].chave).toMatch(/^[A-Za-z0-9_-]{16}$/);
      expect(avisarB).toHaveBeenCalledWith("visual3d-pronto", { noId: "m1" });
    } finally { if (antes === undefined) delete process.env.ESTUDO_VISUAL3D; else process.env.ESTUDO_VISUAL3D = antes; }
  });
});
