/** P3 · o curso-trilha Solana Blockchain Basics: conteúdo bem-formado, só existe com QUEST_PROVA, e o card da vitrine. */
import { describe, it, expect, afterEach, vi } from "vitest";
import cru from "./cursos/solana-basico.json";
import { arvoreELicoesDeCurso, type CursoJsonCru } from "./licaoCurada";
import { QUESTS_ESQUELETOS, itemVitrineDaQuest } from "./catalogoQuests";
import { esqueletoPorId } from "./cursoRepo";
import { CATALOGO_CURSOS } from "./cursosCatalogo";

afterEach(() => vi.unstubAllEnvs());

describe("conteúdo da Solana Blockchain Basics", () => {
  const { arvore, licoesPorNo } = arvoreELicoesDeCurso(cru as CursoJsonCru, "Solana Blockchain Basics")!;
  const nos = Object.keys(licoesPorNo);
  it("10 módulos: mod:0 … mod:9", () => {
    expect(nos).toEqual(Array.from({ length: 10 }, (_, i) => `mod:${i}`));
    expect(arvore.raiz.filhos).toHaveLength(10);
  });
  it.each(Array.from({ length: 10 }, (_, i) => `mod:${i}`))("%s: 3 de escolha (1 certa, explicação em todas) + 1 escrita (3–6 aceitas); estudo com Fontes", (no) => {
    const l = licoesPorNo[no]!;
    expect(l.prova).toHaveLength(4);
    const escolhas = l.prova.filter((q) => q.tipo === "escolha");
    const escritas = l.prova.filter((q) => q.tipo === "escrita");
    expect(escolhas).toHaveLength(3);
    expect(escritas).toHaveLength(1);
    for (const q of escolhas) {
      if (q.tipo !== "escolha") continue;
      expect(q.opcoes.filter((o) => o.correta)).toHaveLength(1);
      expect(q.opcoes.every((o) => !!o.explicacao)).toBe(true);
    }
    const w = escritas[0]!;
    if (w.tipo === "escrita") { expect(w.aceitas.length).toBeGreaterThanOrEqual(3); expect(w.aceitas.length).toBeLessThanOrEqual(6); }
    expect(l.estudo).toContain("Fontes:");
  });
  it("registrado no catálogo de conteúdo", () => {
    expect(CATALOGO_CURSOS["solana-basico"]).toBeDefined();
  });
});

describe("catálogo da trilha", () => {
  it("só resolve com QUEST_PROVA ligada", () => {
    vi.stubEnv("QUEST_PROVA", "");
    expect(esqueletoPorId("solana-basico")).toBeUndefined();
    vi.stubEnv("QUEST_PROVA", "1");
    expect(esqueletoPorId("solana-basico")).toMatchObject({ id: "solana-basico", quest: true, repo: "" });
  });
  it("card da vitrine", () => {
    expect(itemVitrineDaQuest(QUESTS_ESQUELETOS[0]!)).toMatchObject({
      id: "forja:solana-basico", tipo: "curso", preco: 0, autor: "Zaeon", raridade: "rara",
      tags: ["solana", "blockchain", "trilha"], entrega: ["Trilha verificada: provas corrigidas no servidor"],
    });
  });
});

describe("revisão final P3 · conteúdo", () => {
  const txt = JSON.stringify(cru);
  it("Token-2022 é um programa SEPARADO (nada de 'todos usam o mesmo Token Program')", () => {
    expect(txt).not.toContain("todos usam o mesmo **Token Program**");
    expect(txt).toMatch(/Token-2022\*\* é um \*\*programa separado/);
  });
  it("sem rascunho esquecido no módulo 2", () => {
    expect(txt).not.toContain("é dona... na verdade");
  });
  it("aceitas: 'anchor' não é linguagem; '12 palavras' vale; 'solana config set -ud' vale", () => {
    const m = (cru as any).modulos;
    const escrita = (i: number) => m[i].prova.find((p: any) => p.kind === "q-written").block.accepted as string[];
    expect(escrita(4)).not.toContain("anchor");
    expect(escrita(2)).toEqual(expect.arrayContaining(["12 palavras", "24 palavras"]));
    expect(escrita(8)).toContain("solana config set -ud");
  });
});

it("toda resposta aceita cabe no limite de palavras da correção (senão nunca valeria)", async () => {
  const { normalize } = await import("@/lib/aulas/normalize");
  const { MAX_PALAVRAS_ESCRITA } = await import("@/lib/quest/prova");
  for (const m of (cru as any).modulos) for (const p of m.prova) if (p.kind === "q-written")
    for (const a of p.block.accepted) expect(normalize(a).split(" ").length, a).toBeLessThanOrEqual(MAX_PALAVRAS_ESCRITA);
});
