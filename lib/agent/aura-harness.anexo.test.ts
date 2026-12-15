import { describe, it, expect, vi } from "vitest";

const classifyMock = vi.fn(async () => ({ intent: "explicar_conceito", mode: "elaborated", academicMode: "flexible" }) as any);
vi.mock("@/lib/agent/router", () => ({
  classify: (...a: any[]) => classifyMock(...(a as [])),
}));

import { buildHarnessDeps, passosDeAnexo } from "@/lib/agent/aura-harness";
import { MAX_ANEXOS_NO_PLANO, anexoDe, paginasDeParagrafos } from "@/lib/agent/anexos";
import { INTENTS } from "@/lib/agent/contracts";
import { runTrajectoryTraced, type TrajectoryState } from "@/lib/agent/trajectory";
import { runToolByName, type ToolContext } from "@/lib/agent/runtime";

const semAnexo: ToolContext = { activeTab: "estudos", plan: "free", execMode: "auto" };
const anexo = (id: string, nome: string, texto = "Conteúdo do documento sobre entropia de Shannon.") =>
  anexoDe({ id, nome, tipo: "application/pdf", texto, paginas: 3 });
const comAnexo = { ...semAnexo, anexos: [anexo("a1", "artigo.pdf")] } as ToolContext;

const smartGen = () =>
  vi.fn(async (system: string, _user?: string, _o?: any): Promise<any> => {
    if (/Você decide se FALTA/.test(system)) return { pronto: true };
    if (/reasoning/i.test(system)) return { reasoning: "R" };
    return { nucleo: "N", conceitos: ["c"], proximos_passos: ["p"] };
  });

const stFor = (over: Partial<TrajectoryState> = {}): TrajectoryState =>
  ({
    objective: "o que esse artigo diz?", intent: "explicar_conceito", mode: "elaborated",
    academicMode: "flexible", spec: INTENTS.explicar_conceito, iter: 1, evidence: [], artifacts: [], reasoning: "",
    ...over,
  }) as TrajectoryState;

const promptDoDraft = (gen: ReturnType<typeof smartGen>, i: 0 | 1) =>
  String(gen.mock.calls.find((c) => /Campos obrigat/i.test(String(c[0])))?.[i] ?? "");

/**
 * As tools de ANEXO rodam DE VERDADE (passando pelo `permit`, que é o que esta fase mudou); as de
 * busca viram dublê. Sem isto o `literature_search` do plano sai pra internet de verdade —
 * 4,4 s por teste e dependência de OpenAlex/arXiv estarem no ar, que é o que se descobriu medindo.
 */
const soAnexoDeVerdade = () =>
  vi.fn(async (name: string, args: any, c: any, o: any) => {
    if (name === "ler_anexo" || name === "listar_anexos" || name === "buscar_no_anexo") return runToolByName(name, args, c, o);
    return { ok: true, findings: [], provenance: {} } as any;
  });

describe("passosDeAnexo · o plano lê o arquivo sozinho (F3 funciona com a F2 desligada)", () => {
  it("um passo de leitura por anexo", () => {
    const ctx = { ...semAnexo, anexos: [anexo("a1", "um.pdf"), anexo("a2", "dois.pdf")] };
    expect(passosDeAnexo(ctx)).toEqual([
      { tool: "ler_anexo", args: { anexo: "a1" } },
      { tool: "ler_anexo", args: { anexo: "a2" } },
    ]);
  });

  it("sem anexo, nenhum passo", () => {
    expect(passosDeAnexo(semAnexo)).toEqual([]);
    expect(passosDeAnexo(undefined)).toEqual([]);
  });

  it("respeita o teto (uma pasta de 20 arquivos não vira 20 leituras)", () => {
    const muitos = Array.from({ length: 20 }, (_, i) => anexo(`a${i}`, `d${i}.pdf`));
    expect(passosDeAnexo({ ...semAnexo, anexos: muitos })).toHaveLength(MAX_ANEXOS_NO_PLANO);
  });
});

describe("o plano põe o ARQUIVO DA PESSOA na frente", () => {
  it("antes da página colada e antes das buscas da intenção", async () => {
    const ctx = { ...comAnexo };
    const deps = buildHarnessDeps(ctx, { genJson: smartGen() });
    const plano = await deps.plan(stFor({ objective: "compara com https://x.gov.br/nota" }));
    expect(plano[0]).toEqual({ tool: "ler_anexo", args: { anexo: "a1" } });
    expect(plano.length).toBeGreaterThan(1);   // a busca da intenção continua
  });

  it("em toda intenção", async () => {
    const deps = buildHarnessDeps(comAnexo, { genJson: smartGen() });
    for (const intent of ["explicar_conceito", "gerar_artefato", "criar_trabalho"] as const) {
      const plano = await deps.plan(stFor({ intent, spec: INTENTS[intent], mode: INTENTS[intent].mode }));
      expect(plano[0], intent).toEqual({ tool: "ler_anexo", args: { anexo: "a1" } });
    }
  });
});

describe("ponta a ponta · o anexo chega no rascunho", () => {
  it("o turno lê o arquivo e o TEXTO dele entra no prompt da resposta", async () => {
    const genJson = smartGen();
    const { state } = await runTrajectoryTraced(
      "o que esse artigo diz?",
      comAnexo,
      buildHarnessDeps(comAnexo, { genJson, runToolImpl: soAnexoDeVerdade(), retryDelayMs: 0 }),
    );
    expect(state.evidence.some((f) => f.claim.includes("entropia de Shannon"))).toBe(true);
    expect(promptDoDraft(genJson, 1)).toContain("entropia de Shannon");
    // e o turno NÃO é degradado: o arquivo da pessoa é evidência
    expect(state.degraded).toBeFalsy();
  });

  it("documento grande: o rascunho recebe o aviso de que sobrou documento", async () => {
    const grande = { ...semAnexo, anexos: [anexo("a1", "tese.pdf", `COMEÇO ${"x".repeat(30_000)}`)] } as ToolContext;
    const genJson = smartGen();
    await runTrajectoryTraced("resume", grande, buildHarnessDeps(grande, { genJson, runToolImpl: soAnexoDeVerdade(), retryDelayMs: 0 }));
    expect(promptDoDraft(genJson, 1)).toContain("HÁ MAIS DEPOIS DISTO");
  });
});

describe("o cardápio e o menu só anunciam o anexo quando ele existe", () => {
  const comFlag = async (vals: Record<string, string>, fn: () => Promise<void>) => {
    const antes: Record<string, string | undefined> = {};
    for (const [k, v] of Object.entries(vals)) { antes[k] = process.env[k]; process.env[k] = v; }
    try { await fn(); } finally {
      for (const [k, v] of Object.entries(antes)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    }
  };

  it("F0: com anexo o cardápio diz que lê; SEM anexo, não promete", async () => {
    await comFlag({ HARNESS_CAPACIDADE: "1" }, async () => {
      const comGen = smartGen();
      await buildHarnessDeps(comAnexo, { genJson: comGen, retryDelayMs: 0 }).draft(stFor());
      expect(promptDoDraft(comGen, 0)).toContain("ler um arquivo que a pessoa anexou");

      const semGen = smartGen();
      await buildHarnessDeps(semAnexo, { genJson: semGen, retryDelayMs: 0 }).draft(stFor());
      expect(promptDoDraft(semGen, 0)).not.toContain("ler um arquivo que a pessoa anexou");
    });
  });

  it("F2: o menu de ação só traz `ler_anexo` no turno que tem anexo", async () => {
    await comFlag({ HARNESS_ACAO: "1" }, async () => {
      const menuDe = async (ctx: ToolContext) => {
        const genJson = smartGen();
        const deps = buildHarnessDeps(ctx, { genJson, retryDelayMs: 0 });
        await deps.proximosPassos!(stFor({ feitas: new Set(), voltas: 0 } as any));
        return String(genJson.mock.calls.find((c) => /Você decide se FALTA/.test(String(c[0])))?.[1] ?? "");
      };
      expect(await menuDe(comAnexo)).toContain("ler_anexo");
      expect(await menuDe(semAnexo)).not.toContain("ler_anexo");
    });
  });
});

describe("#499 Parte 2 · pergunta curta com anexo sai do modo quick e sempre lê o arquivo", () => {
  it("com anexo, quick sobe pra elaborated (duvida_rapida, conversa, explicar_conceito); sem anexo continua quick", async () => {
    for (const intent of ["duvida_rapida", "conversa", "explicar_conceito"] as const) {
      classifyMock.mockResolvedValueOnce({ intent, mode: "quick", academicMode: "flexible" });
      const com = await buildHarnessDeps(comAnexo, { genJson: smartGen() }).classify("qual o valor na p. 6?", comAnexo);
      expect(com.mode, intent).toBe("elaborated");

      classifyMock.mockResolvedValueOnce({ intent, mode: "quick", academicMode: "flexible" });
      const sem = await buildHarnessDeps(semAnexo, { genJson: smartGen() }).classify("qual o valor na p. 6?", semAnexo);
      expect(sem.mode, intent).toBe("quick");
    }
  });

  it("sobre_a_aura continua quick mesmo com anexo na conversa", async () => {
    classifyMock.mockResolvedValueOnce({ intent: "sobre_a_aura", mode: "quick", academicMode: "flexible" });
    const r = await buildHarnessDeps(comAnexo, { genJson: smartGen() }).classify("você consegue buscar na internet?", comAnexo);
    expect(r.mode).toBe("quick");
  });

  it("ponta a ponta: pergunta curta sobre fato plantado na p. 6 roda ler_anexo e entrega p. 6 ao rascunho", async () => {
    classifyMock.mockResolvedValueOnce({ intent: "duvida_rapida", mode: "quick", academicMode: "flexible" });
    const apostila = {
      ...semAnexo,
      anexos: [anexo("a1", "apostila.pdf", "p. 1 introdução\n\np. 6: o valor apurado na vistoria foi R$ 42.500,00.")],
    } as ToolContext;
    const genJson = smartGen();
    const runToolImpl = soAnexoDeVerdade();
    const { state } = await runTrajectoryTraced(
      "qual o valor na p. 6?",
      apostila,
      buildHarnessDeps(apostila, { genJson, runToolImpl, retryDelayMs: 0 }),
    );
    expect(state.mode).toBe("elaborated");
    expect(runToolImpl).toHaveBeenCalledWith("ler_anexo", { anexo: "a1" }, expect.anything(), expect.anything());
    expect(promptDoDraft(genJson, 1)).toContain("R$ 42.500,00");
    expect(state.degraded).toBeFalsy();
  });
});

describe("#499 Parte 3 · documento longo (150 páginas) planeja buscar_no_anexo e entrega p. 120 ao rascunho", () => {
  it("passosDeAnexo inclui buscar_no_anexo quando o PDF passa de 8 páginas ou do teto de leitura", () => {
    const paragrafos = Array.from({ length: 150 }, (_, i) => ({
      page: i + 1,
      text: i + 1 === 120
        ? "Na página 120 foi definida a constante Ômega-120 igual a 9,81."
        : `Página ${i + 1}: conteúdo introdutório e desenvolvimento regular.`,
    }));
    const longo = anexoDe({
      id: "a1",
      nome: "tratado-150p.pdf",
      tipo: "application/pdf",
      texto: paragrafos.map((p) => p.text).join("\n\n"),
      paginas: 150,
      paginasTexto: paginasDeParagrafos(paragrafos),
    });
    const steps = passosDeAnexo({ ...semAnexo, anexos: [longo] }, "o que é a constante Ômega-120?");
    expect(steps).toEqual([
      { tool: "ler_anexo", args: { anexo: "a1" } },
      { tool: "buscar_no_anexo", args: { pergunta: "o que é a constante Ômega-120?" } },
    ]);
  });

  it("ponta a ponta: PDF de 150 páginas responde sobre fato plantado na p. 120", async () => {
    classifyMock.mockResolvedValueOnce({ intent: "duvida_rapida", mode: "quick", academicMode: "flexible" });
    const paragrafos = Array.from({ length: 150 }, (_, i) => ({
      page: i + 1,
      text: i + 1 === 120
        ? "A constante Ômega-120 vale exatamente 77,4 unidades no ensaio térmico."
        : `Bloco regular da página ${i + 1} (${"k ".repeat(700)}).`,
    }));
    const longo = anexoDe({
      id: "a1",
      nome: "tratado-150p.pdf",
      tipo: "application/pdf",
      texto: paragrafos.map((p) => p.text).join("\n\n"),
      paginas: 150,
      paginasTexto: paginasDeParagrafos(paragrafos),
    });
    const ctx = { ...semAnexo, anexos: [longo] } as ToolContext;
    const genJson = smartGen();
    const runToolImpl = soAnexoDeVerdade();
    const { state } = await runTrajectoryTraced(
      "qual o valor da constante Ômega-120?",
      ctx,
      buildHarnessDeps(ctx, { genJson, runToolImpl, retryDelayMs: 0 }),
    );
    expect(state.mode).toBe("elaborated");
    expect(runToolImpl).toHaveBeenCalledWith("buscar_no_anexo", { pergunta: "qual o valor da constante Ômega-120?" }, expect.anything(), expect.anything());
    const prompt = promptDoDraft(genJson, 1);
    expect(prompt).toContain("(p. 120)");
    expect(prompt).toContain("77,4 unidades");
  });
});

describe("#499 Parte 4 · passosDeAnexo aciona ver_pagina_anexo para escaneado e pergunta sobre gráfico/figura", () => {
  it("PDF escaneado planeja ver_pagina_anexo; pergunta sobre gráfico com visão ativa acrescenta ver_pagina_anexo", () => {
    const escaneado = anexoDe({
      id: "a1",
      nome: "scan.pdf",
      tipo: "application/pdf",
      texto: "[PDF escaneado]",
      paginas: 2,
      paginasSemTexto: [1, 2],
      escaneado: true,
      hash: "e".repeat(64),
    });
    expect(passosDeAnexo({ ...semAnexo, anexos: [escaneado] }, "leia essa folha", { visao: true })).toEqual([
      { tool: "ver_pagina_anexo", args: { anexo: "a1", pergunta: "leia essa folha" } },
    ]);

    const comGrafico = anexoDe({
      id: "a1",
      nome: "relatorio.pdf",
      tipo: "application/pdf",
      texto: "Relatório com análise completa e gráfico na página 3.",
      paginas: 4,
      paginasTexto: [{ pagina: 1, texto: "Introdução." }, { pagina: 3, texto: "Gráfico de barras." }],
      hash: "f".repeat(64),
    });
    expect(passosDeAnexo({ ...semAnexo, anexos: [comGrafico] }, "o que mostra o gráfico na p. 3?", { visao: true })).toEqual([
      { tool: "ler_anexo", args: { anexo: "a1" } },
      { tool: "ver_pagina_anexo", args: { anexo: "a1", pagina: 3, pergunta: "o que mostra o gráfico na p. 3?" } },
    ]);
  });
});
