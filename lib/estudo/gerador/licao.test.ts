import { describe, expect, it, vi } from "vitest";
import { contarFalha, gerarLicao, normalizarConteudo, quizEmMarkdown, type ConteudoLicao, type LicaoDb } from "./licao";
import type { Geracao } from "./criar";
import type { GenJson } from "@/lib/map/gatekeeper";

const texto = "Uma lição de verdade. ".repeat(15);
const quiz = Array.from({ length: 5 }, (_, i) => ({ pergunta: `P${i + 1}?`, opcoes: ["a", "b", "c"], certa: i % 3 }));
const bom = (): Record<string, unknown> => ({ texto, diagrama: "flowchart LR\n  A --> B", quiz, codigo: { lang: "tsx", fonte: "export default () => <p>oi</p>;" } });

describe("normalizarConteudo", () => {
  it("quiz com 4 perguntas → null", () => expect(normalizarConteudo({ ...bom(), quiz: quiz.slice(0, 4) })).toBeNull());
  it("texto curto → null", () => expect(normalizarConteudo({ ...bom(), texto: "curto" })).toBeNull());
  it("certa 7 com 3 opções → null", () => {
    const q = quiz.map((x) => ({ ...x })); q[2].certa = 7;
    expect(normalizarConteudo({ ...bom(), quiz: q })).toBeNull();
  });
  it("diagrama que não é mermaid é descartado, o resto passa", () => {
    const c = normalizarConteudo({ ...bom(), diagrama: "olá" })!;
    expect(c.diagrama).toBeUndefined();
    expect(c.quiz).toHaveLength(5);
  });
  it("diagrama com cerca ```mermaid é aceito sem a cerca", () => {
    expect(normalizarConteudo({ ...bom(), diagrama: "```mermaid\ngraph TD\n A-->B\n```" })!.diagrama).toBe("graph TD\n A-->B");
  });
});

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

function fake(dominio = "saude") {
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
    $runCommandRaw: async (cmd: any) => {
      if (cmd.findAndModify) {
        for (const [k, v] of Object.entries(cmd.update.$inc)) (estudo.geracao as any)[k.split(".")[1]] += v as number;
        for (const [k, v] of Object.entries(cmd.update.$addToSet ?? {})) { const c = k.split(".")[1]; const l = ((estudo.geracao as any)[c] ??= []); if (!l.includes(v)) l.push(v); }
        return { value: { geracao: { ...estudo.geracao } } };
      }
      if (cmd.update) { Object.assign(estudo.geracao, { estado: cmd.updates[0].u.$set["geracao.estado"] }); return { n: 1 }; }
      throw new Error("comando estranho");
    },
  };
  return { db, estudo, arquivos };
}

describe("gerarLicao", () => {
  it("grava texto, diagrama e quiz com as chaves ia:<noId>:…, origem ia; soma feitas; avisa", async () => {
    const { db, estudo, arquivos } = fake();
    const gen = vi.fn(async () => bom()) as unknown as GenJson;
    const avisar = vi.fn(async () => undefined);
    expect(await gerarLicao({ db, gen, avisar }, "e1", "l1")).toBe("feita");
    expect(arquivos.map((a) => a.chave).sort()).toEqual(["ia:l1:diagrama", "ia:l1:quiz", "ia:l1:texto"]);
    expect(arquivos.every((a) => a.origem === "ia" && a.noId === "l1")).toBe(true);
    expect(arquivos.find((a) => a.chave === "ia:l1:diagrama").conteudo).toBe("```mermaid\nflowchart LR\n  A --> B\n```");
    expect(estudo.geracao).toMatchObject({ feitas: 1, estado: "gerando" });
    expect(avisar).toHaveBeenCalledWith("licao-pronta", { noId: "l1" });
    expect((gen as any).mock.calls[0][1]).toContain("o1");
  });
  it("domínio código numa lição de Produto grava também o código", async () => {
    const { db, arquivos } = fake("codigo");
    await gerarLicao({ db, gen: (async () => bom()) as unknown as GenJson }, "e1", "l2");
    const c = arquivos.find((a) => a.chave === "ia:l2:codigo");
    expect(c).toMatchObject({ tipo: "codigo", lang: "tsx", nome: "Exemplo.tsx" });
  });
  it("de novo → ja_tinha, sem modelo e sem somar", async () => {
    const { db, estudo } = fake();
    const gen = vi.fn(async () => bom()) as unknown as GenJson;
    await gerarLicao({ db, gen }, "e1", "l1");
    expect(await gerarLicao({ db, gen }, "e1", "l1")).toBe("ja_tinha");
    expect(gen).toHaveBeenCalledTimes(1);
    expect(estudo.geracao.feitas).toBe(1);
  });
  it("a última lição fecha estado pronto", async () => {
    const { db, estudo } = fake();
    const gen = (async () => bom()) as unknown as GenJson;
    await gerarLicao({ db, gen }, "e1", "l1");
    await gerarLicao({ db, gen }, "e1", "l2");
    expect(estudo.geracao).toMatchObject({ feitas: 2, estado: "pronto" });
  });
  it("lixo duas vezes lança (a fila tenta de novo)", async () => {
    const { db, arquivos } = fake();
    await expect(gerarLicao({ db, gen: (async () => ({})) as unknown as GenJson }, "e1", "l1")).rejects.toThrow();
    expect(arquivos).toHaveLength(0);
  });
});

describe("contarFalha", () => {
  it("na última: pronto com falhas 1", async () => {
    const { db, estudo } = fake();
    await gerarLicao({ db, gen: (async () => bom()) as unknown as GenJson }, "e1", "l1");
    await contarFalha(db, "e1", "l2");
    expect(estudo.geracao).toMatchObject({ feitas: 1, falhas: 1, estado: "pronto" });
    expect(estudo.geracao.falharam).toEqual(["l2"]);
  });
});
