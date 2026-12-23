import { describe, it, expect } from "vitest";
import { MAX_CHARS_TRECHO, anexoDe, paginasDeParagrafos } from "@/lib/agent/anexos";
import { anexosDoCtx, buscarAnexoDef, executarBuscaNoAnexo, executarVerPaginaAnexo, lerAnexoDef, listarAnexosDef, verPaginaAnexoDef } from "@/lib/agent/toolsAnexo";
import { getTool, permit, runToolByName, toolsDoTurno, type ToolContext } from "@/lib/agent/runtime";

const a1 = anexoDe({ id: "a1", nome: "artigo.pdf", tipo: "application/pdf", texto: "Corpo do artigo sobre entropia.", paginas: 3 });
const a2 = anexoDe({ id: "a2", nome: "notas.md", tipo: "text/markdown", texto: "Notas da aula." });

const semAnexo: ToolContext = { activeTab: "estudos", plan: "free", execMode: "auto" };
const comAnexo = { ...semAnexo, anexos: [a1, a2] } as ToolContext;

describe("anexosDoCtx · tolera contexto malformado", () => {
  it("lê os anexos do ToolContext", () => {
    expect(anexosDoCtx(comAnexo).map((a) => a.id)).toEqual(["a1", "a2"]);
  });
  it("sem anexos, ou com lixo, devolve lista vazia", () => {
    for (const c of [semAnexo, {}, null, undefined, { anexos: "x" }, { anexos: [null, { nome: "x" }] }]) {
      expect(anexosDoCtx(c), JSON.stringify(c)).toEqual([]);
    }
  });
});

describe("DISPONIBILIDADE POR TURNO · o conceito que a F3 precisou", () => {
  it("as duas tools ESTÃO no registry (quem decide é o turno, não o boot)", () => {
    expect(getTool("ler_anexo")?.name).toBe("ler_anexo");
    expect(getTool("listar_anexos")?.name).toBe("listar_anexos");
  });

  it("o permit NEGA num turno sem anexo e LIBERA num turno com anexo", () => {
    expect(permit(lerAnexoDef, semAnexo)).toBe("DENY");
    expect(permit(listarAnexosDef, semAnexo)).toBe("DENY");
    expect(permit(lerAnexoDef, comAnexo)).toBe("ALLOW");
    expect(permit(listarAnexosDef, comAnexo)).toBe("ALLOW");
  });

  it("`toolsDoTurno` é o que o cardápio da F0 e o menu da F2 devem usar", () => {
    const sem = toolsDoTurno(semAnexo).map((t) => t.name);
    const com = toolsDoTurno(comAnexo).map((t) => t.name);
    expect(sem).not.toContain("ler_anexo");
    expect(sem).not.toContain("listar_anexos");
    expect(com).toContain("ler_anexo");
    expect(com).toContain("listar_anexos");
    // as outras tools não são afetadas
    expect(sem).toContain("literature_search");
  });

  it("o gate é o permit, não a boa vontade de quem chama: por nome também nega", async () => {
    const r = await runToolByName("ler_anexo", { anexo: "a1" }, semAnexo);
    expect(r.ok).toBe(false);
    expect(r.code).toBe("tool_denied");
  });
});

describe("listar_anexos", () => {
  it("devolve o inventário (ids, nomes, tamanhos) — não o conteúdo", async () => {
    const r = await listarAnexosDef.run({}, comAnexo);
    expect(r.ok).toBe(true);
    const claim = r.findings![0].claim;
    expect(claim).toContain("a1");
    expect(claim).toContain("artigo.pdf");
    expect(claim).toContain("a2");
    expect(claim).not.toContain("Corpo do artigo");
  });

  it("sem anexo (se alguém chamar direto) responde `sem_anexo`, não vazio", async () => {
    const r = await listarAnexosDef.run({}, semAnexo);
    expect(r.ok).toBe(false);
    expect(r.code).toBe("sem_anexo");
  });
});

describe("ler_anexo", () => {
  it("sem referência, lê o primeiro", async () => {
    const r = await lerAnexoDef.run({}, comAnexo);
    expect(r.findings![0].claim).toContain("Corpo do artigo sobre entropia.");
    expect(r.findings![0].source).toEqual({ title: "artigo.pdf" });
  });

  it("por id e por nome", async () => {
    expect((await lerAnexoDef.run({ anexo: "a2" }, comAnexo)).findings![0].claim).toContain("Notas da aula.");
    expect((await lerAnexoDef.run({ anexo: "notas.md" }, comAnexo)).findings![0].claim).toContain("Notas da aula.");
  });

  it("id INVENTADO não cai no primeiro em silêncio", async () => {
    // responder sobre o documento errado é pior que dizer que não achou
    const r = await lerAnexoDef.run({ anexo: "tese-do-vizinho" }, comAnexo);
    expect(r.ok).toBe(false);
    expect(r.code).toBe("anexo_desconhecido");
  });

  it("documento grande vem em pedaços, e o claim avisa que sobrou", async () => {
    const grande = anexoDe({ id: "a1", nome: "tese.pdf", tipo: "application/pdf", texto: "x".repeat(MAX_CHARS_TRECHO + 5000) });
    const ctx = { ...semAnexo, anexos: [grande] } as ToolContext;
    const p1 = await lerAnexoDef.run({}, ctx);
    expect(p1.findings![0].claim).toContain("HÁ MAIS DEPOIS DISTO");
    const p2 = await lerAnexoDef.run({ de: MAX_CHARS_TRECHO }, ctx);
    expect(p2.findings![0].claim).toContain("até o fim");
  });

  it("`de` inválido não devolve trecho vazio (seria lido como 'acabou')", async () => {
    for (const de of ["abc", null, -1, 99_999_999]) {
      const r = await lerAnexoDef.run({ de }, comAnexo);
      expect(r.ok, String(de)).toBe(true);
      expect(r.findings![0].claim.length, String(de)).toBeGreaterThan(30);
    }
  });

  it("é tool de LEITURA (nunca cai em aprovação no modo guiado)", () => {
    expect(lerAnexoDef.risk).toBe("read");
    expect(listarAnexosDef.risk).toBe("read");
    expect(buscarAnexoDef.risk).toBe("read");
  });
});

describe("#499 Parte 3 · buscar_no_anexo e leitura por página/modelo", () => {
  const manual150 = () => {
    const paragrafos = Array.from({ length: 150 }, (_, i) => ({
      page: i + 1,
      text: i + 1 === 120
        ? "Cláusula 120: a multa contratual máxima é de 2% sobre o saldo."
        : `Seção ${i + 1}: considerações gerais sobre governança e auditoria (${"t ".repeat(600)}).`,
    }));
    return anexoDe({
      id: "a1",
      nome: "contrato-150p.pdf",
      tipo: "application/pdf",
      texto: paragrafos.map((p) => p.text).join("\n\n"),
      paginas: 150,
      paginasTexto: paginasDeParagrafos(paragrafos),
    });
  };

  it("está no registry, acompanha a disponibilidade por turno e encontra fato na p. 120", async () => {
    expect(getTool("buscar_no_anexo")?.name).toBe("buscar_no_anexo");
    expect(permit(buscarAnexoDef, semAnexo)).toBe("DENY");
    expect(permit(buscarAnexoDef, comAnexo)).toBe("ALLOW");

    const ctx150 = { ...semAnexo, anexos: [manual150()] } as ToolContext;
    const r = await runToolByName("buscar_no_anexo", { pergunta: "qual é a multa contratual?" }, ctx150);
    expect(r.ok).toBe(true);
    expect(r.findings![0].claim).toContain("(p. 120)");
    expect(r.findings![0].claim).toContain("2% sobre o saldo");
    expect(r.findings![0].source).toEqual({ title: "contrato-150p.pdf", page: 120 });
  });

  it("executarBuscaNoAnexo aceita vetorizador injetado e faz fallback silencioso se o vetorizador falhar", async () => {
    const ctx150 = { ...semAnexo, anexos: [manual150()] } as ToolContext;
    const falhando = await executarBuscaNoAnexo(
      { pergunta: "multa contratual" },
      ctx150,
      { embed: async () => { throw new Error("embed_offline"); } },
    );
    expect(falhando.ok).toBe(true);
    expect(falhando.findings![0].source?.page).toBe(120);
  });

  it("ler_anexo aceita `pagina` e amplia o teto quando o modelo tem janela grande", async () => {
    const ctxGemini = { ...semAnexo, anexos: [manual150()], modelo: "gemini-2.5-flash" } as ToolContext;
    const r = await lerAnexoDef.run({ anexo: "a1", pagina: 120 }, ctxGemini);
    expect(r.ok).toBe(true);
    expect(r.findings![0].claim).toContain("2% sobre o saldo");
    expect(r.findings![0].source).toEqual({ title: "contrato-150p.pdf", page: 120 });
  });
});

describe("#499 Parte 4 · ver_pagina_anexo (render + VLM)", () => {
  it("renderiza página escaneada/gráfico e devolve leitura visual com p. N", async () => {
    expect(getTool("ver_pagina_anexo")?.name).toBe("ver_pagina_anexo");
    expect(verPaginaAnexoDef.risk).toBe("read");

    const scan = anexoDe({
      id: "a1",
      nome: "mapa-escaneado.pdf",
      tipo: "application/pdf",
      texto: "[PDF escaneado — leitura visual]",
      paginas: 2,
      paginasSemTexto: [1, 2],
      escaneado: true,
      hash: "d".repeat(64),
    });
    const r = await executarVerPaginaAnexo(
      { anexo: "a1", pagina: 2, pergunta: "o que diz a tabela da figura?" },
      { ...semAnexo, anexos: [scan] },
      {
        obterPdfBytes: async () => new Uint8Array([37, 80, 68, 70]),
        renderizar: async (_b, pg) => ({ ok: true, mime: "image/png", dataB64: "AAAA", pagina: pg }),
        descrever: async (_img, q) => ({ ok: true, texto: `Tabela lida na pergunta (${q}): receita R$ 90 mil.` }),
      },
    );
    expect(r.ok).toBe(true);
    expect(r.findings![0].claim).toContain("(leitura visual · p. 2)");
    expect(r.findings![0].claim).toContain("R$ 90 mil");
    expect(r.findings![0].source).toEqual({ title: "mapa-escaneado.pdf", page: 2 });
  });
});
