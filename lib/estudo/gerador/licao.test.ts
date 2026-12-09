import { describe, expect, it, vi } from "vitest";
import { contarFalha, gerarLicao, normalizarConteudo, quizEmMarkdown, retomarSeParada, type ConteudoLicao, type LicaoDb } from "./licao";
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

describe("contagem à prova de repetição (revisão final)", () => {
  const gen = (async () => bom()) as unknown as GenJson;
  it("o Mongo cai DEPOIS do texto gravado: a repetição (ja_tinha) completa a contagem", async () => {
    const { db, estudo } = fake("saude");
    const o = { falharComandos: 1 };
    (db as any).$runCommandRaw = (cmd: any) => mongoDeMentira(estudo, cmd, o);
    await expect(gerarLicao({ db, gen, avisar: async () => undefined }, "e1", "l1")).rejects.toThrow("mongo caiu");
    expect(await gerarLicao({ db, gen, avisar: async () => undefined }, "e1", "l1")).toBe("ja_tinha");
    expect(estudo.geracao).toMatchObject({ feitas: 1, prontas: ["l1"] });
  });
  it("a mesma lição contada duas vezes não soma duas vezes", async () => {
    const { db, estudo } = fake("saude");
    await gerarLicao({ db, gen, avisar: async () => undefined }, "e1", "l1");
    await gerarLicao({ db, gen, avisar: async () => undefined }, "e1", "l1");
    await contarFalha(db, "e1", "l2", async () => undefined);
    await contarFalha(db, "e1", "l2", async () => undefined);
    expect(estudo.geracao).toMatchObject({ feitas: 1, falhas: 1, estado: "pronto" });
  });
  it("números no Extended JSON canônico ({ $numberInt }) ainda fecham o estudo", async () => {
    const { db, estudo } = fake("saude", { extJson: true });
    await gerarLicao({ db, gen, avisar: async () => undefined }, "e1", "l1");
    expect(estudo.geracao.estado).toBe("gerando");
    await gerarLicao({ db, gen, avisar: async () => undefined }, "e1", "l2");
    expect(estudo.geracao.estado).toBe("pronto");
  });
});

describe("retomarSeParada", () => {
  const agora = 10_000_000;
  it("parada há mais de 10 min: reserva (tocadaEm = agora) e põe na fila só as que faltam", async () => {
    const { db, estudo } = fake();
    Object.assign(estudo.geracao, { tocadaEm: agora - 11 * 60_000, prontas: ["l1"], falharam: [] });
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
