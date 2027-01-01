import { describe, it, expect, vi } from "vitest";
import {
  permit,
  runTool,
  runToolByName,
  planAtLeast,
  type ToolDef,
  type ToolContext,
} from "./runtime";

// Gate do PR03: `runTool` NUNCA lança + `permit` nega por padrão quando o plano não cobre minPlan.
const ctx = (over: Partial<ToolContext> = {}): ToolContext => ({ plan: "free", execMode: "auto", ...over });
const def = (over: Partial<ToolDef> = {}): ToolDef => ({
  name: "t",
  runtime: "ts",
  risk: "read",
  minPlan: "free",
  schema: { name: "t", parameters: { type: "OBJECT" as any, properties: {} } } as any,
  async run() { return { ok: true, provenance: {} }; },
  ...over,
});

describe("runtime · planAtLeast", () => {
  it("ordena free<plus<pro<max (undefined = free)", () => {
    expect(planAtLeast("free", "free")).toBe(true);
    expect(planAtLeast("free", "pro")).toBe(false);
    expect(planAtLeast("max", "pro")).toBe(true);
    expect(planAtLeast(undefined, "plus")).toBe(false);
  });
});

describe("runtime · permit (deny-by-default)", () => {
  it("modo review/answer nega qualquer escrita, mesmo em auto e com aprovação", () => {
    expect(permit(def({ risk: "write" }), ctx({ taskMode: "review" }))).toBe("DENY");
    expect(permit(def({ risk: "destructive" }), ctx({ taskMode: "answer" }))).toBe("DENY");
    expect(permit(def({ risk: "read" }), ctx({ taskMode: "review" }))).toBe("ALLOW");
    expect(permit(def({ risk: "write" }), ctx({ taskMode: "change" }))).toBe("ALLOW");
  });
  it("nega quando o plano não cobre minPlan", () => {
    expect(permit(def({ minPlan: "pro" }), ctx({ plan: "free" }))).toBe("DENY");
    expect(permit(def({ minPlan: "pro" }), ctx({ plan: "max" }))).toBe("ALLOW");
  });
  it("destrutivo e GPU-por-demanda pedem aprovação", () => {
    expect(permit(def({ risk: "destructive" }), ctx())).toBe("REQUIRE_APPROVAL");
    expect(permit(def({ demandGpu: true }), ctx({ plan: "max" }))).toBe("REQUIRE_APPROVAL");
    expect(permit(def({ demandGpu: true }), ctx({ plan: "max", gpuAvailable: true }))).toBe("ALLOW");
  });
  it("guiado sobe write pra aprovação; auto libera leitura/geração", () => {
    expect(permit(def({ risk: "write" }), ctx({ execMode: "auto" }))).toBe("ALLOW");
    expect(permit(def({ risk: "write" }), ctx({ execMode: "guiado" }))).toBe("REQUIRE_APPROVAL");
    expect(permit(def({ risk: "read" }), ctx({ execMode: "guiado" }))).toBe("ALLOW");
  });
});

describe("runtime · runTool (nunca lança)", () => {
  const boom = def({ name: "boom", async run() { throw new Error("estourei"); } });
  it("libera o timer de prazo quando a ferramenta termina antes do timeout",async()=>{
    vi.useFakeTimers();
    try{
      const result=await runTool(def({timeoutMs:600_000}),{},ctx());
      expect(result.ok).toBe(true);
      expect(vi.getTimerCount()).toBe(0);
    }finally{vi.useRealTimers();}
  });

  it("tool que estoura → {ok:false,error} (não propaga a exceção)", async () => {
    const r = await runTool(boom, {}, ctx());
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/estourei/);
    expect(r.code).toBe("tool_error");
  });
  it("DENY por plano → {ok:false, code:tool_denied} sem chamar run()", async () => {
    const r = await runTool(def({ minPlan: "pro", async run() { throw new Error("não deveria rodar"); } }), {}, ctx({ plan: "free" }));
    expect(r.ok).toBe(false);
    expect(r.code).toBe("tool_denied");
  });
  it("REQUIRE_APPROVAL sem aprovador → needs_approval", async () => {
    const r = await runTool(def({ risk: "destructive" }), {}, ctx());
    expect(r.ok).toBe(false);
    expect(r.code).toBe("needs_approval");
  });
  it("REQUIRE_APPROVAL com aprovador true → roda", async () => {
    const r = await runTool(def({ risk: "destructive" }), {}, ctx(), { approve: async () => true });
    expect(r.ok).toBe(true);
  });
  it("comando que destrói nos argumentos pede o sim mesmo em ferramenta de leitura; com o sim, roda", async () => {
    let rodou = 0; const d = def({ async run() { rodou++; return { ok: true, provenance: {} }; } });
    const r = await runTool(d, { command: "rm -rf /tmp/x && echo ok" }, ctx());
    expect(r.code).toBe("needs_approval"); expect(r.error).toContain("Posso rodar?"); expect(r.error).toContain("rm -rf /tmp/x"); expect(rodou).toBe(0);
    expect((await runTool(d, { sql: "DROP TABLE alunos" }, ctx())).code).toBe("needs_approval");
    const visto: unknown[] = [];
    expect((await runTool(d, { command: "rm -rf /tmp/x" }, ctx(), { approve: async (_d, a) => { visto.push(a); return true; } })).ok).toBe(true);
    expect(rodou).toBe(1); expect(visto).toEqual([{ command: "rm -rf /tmp/x" }]);
  });
  it("comando comum e busca que fala de comando perigoso seguem sem pedir nada", async () => {
    for (const a of [{ command: "ls -la" }, { query: "como usar drop table no postgres" }, { sql: "select * from alunos where id = 1" }, { texto: "rm -rf /" }, null, "rm -rf /"])
      expect((await runTool(def(), a, ctx())).ok, JSON.stringify(a)).toBe(true);
  });
  it("resultado sem provenance é normalizado (contrato garantido)", async () => {
    const r = await runTool(def({ async run() { return { ok: true } as any; } }), {}, ctx());
    expect(r.ok).toBe(true);
    expect(r.provenance).toBeTruthy();
  });
});

describe("runtime · registry + tools Fase 0", () => {
  it("studio_generate devolve StudioRef normalizado", async () => {
    const r = await runToolByName("studio_generate", { kind: "mapa mental", topic: "fotossíntese" }, ctx());
    expect(r.ok).toBe(true);
    expect(r.artifact?.studioKind).toBe("mindmap");
    expect(r.artifact?.title).toMatch(/fotossíntese/);
  });
  it("research_generate exige tema", async () => {
    const vazio = await runToolByName("research_generate", { kind: "artigo" }, ctx());
    expect(vazio.ok).toBe(false);
    expect(vazio.code).toBe("missing_topic");
    const ok = await runToolByName("research_generate", { kind: "tcc", topic: "IA na educação" }, ctx());
    expect(ok.ok).toBe(true);
    expect(ok.artifact?.title).toMatch(/^TCC:/);
  });
  it("memory_search é stub memory_unavailable — free, nunca DENY por plano", async () => {
    const r = await runToolByName("memory_search", { query: "x" }, ctx({ plan: "free" }));
    expect(r.ok).toBe(false);
    expect(r.code).toBe("memory_unavailable");
  });
  it("literature_search é REAL: chama retrievePapers e devolve findings com fonte; vazio → no_results; erro → skill_error", async () => {
    const mod = await import("@/lib/scholar/retrieve");
    const spy = vi.spyOn(mod, "retrievePapers").mockResolvedValue({
      papers: [
        { id: "1", title: "Privacy in high-performance blockchains", authors: ["A", "B", "C", "D", "E"], year: 2024, doi: "10.1/x", abstract: "We study…", openAccess: true, sources: ["openalex", "crossref"] },
        { id: "2", title: "Zero-knowledge rollups", authors: [], openAccess: false, sources: ["arxiv"], url: "https://arxiv.org/abs/2" },
      ] as any, perSource: [], reachedMin: false,
    });
    const r = await runToolByName("literature_search", { query: "privacidade em blockchain de alta performance", domain: "cs" }, ctx({ plan: "free" }));
    expect(r.ok).toBe(true);
    expect(spy).toHaveBeenCalledWith("privacidade em blockchain de alta performance", expect.objectContaining({ domain: "cs" }));
    expect(r.findings).toHaveLength(2);
    expect(r.findings![0]).toMatchObject({ confidence: "alta", source: { title: "Privacy in high-performance blockchains", url: "https://doi.org/10.1/x", year: 2024, authors: "A, B, C, D" } });
    expect(r.findings![0]!.claim).toMatch(/\(2024\) — We study/);
    expect(r.findings![1]).toMatchObject({ confidence: "média", source: { url: "https://arxiv.org/abs/2" } });
    expect((r.provenance as any).sources).toHaveLength(2);
    spy.mockResolvedValue({ papers: [], perSource: [], reachedMin: false });
    expect((await runToolByName("literature_search", { query: "zzz" }, ctx())).code).toBe("no_results");
    spy.mockRejectedValue(new Error("rede"));
    expect((await runToolByName("literature_search", { query: "zzz" }, ctx())).code).toBe("skill_error");
    expect((await runToolByName("literature_search", { query: "" }, ctx())).code).toBe("bad_args");
    spy.mockRestore();
  });
  it("tool desconhecida → unknown_tool (deny-by-default)", async () => {
    const r = await runToolByName("does_not_exist", {}, ctx());
    expect(r.ok).toBe(false);
    expect(r.code).toBe("unknown_tool");
  });
});

describe("runtime · web_search + fallback do literature_search", () => {
  it("web_search sem provedor → web_unavailable (contorna, nunca lança); consulta vazia → bad_args", async () => {
    const env = { ...process.env }; delete process.env.SEARXNG_URL; delete process.env.TAVILY_API_KEY; delete process.env.BRAVE_API_KEY;
    expect((await runToolByName("web_search", { query: "x" }, ctx())).code).toBe("web_unavailable");
    expect((await runToolByName("web_search", { query: "" }, ctx())).code).toBe("bad_args");
    Object.assign(process.env, env);
  });
  it("web_search devolve Findings com fonte web (confiança baixa)", async () => {
    const mod = await import("@/lib/search/web");
    const spy = vi.spyOn(mod, "webSearch").mockResolvedValue({ ok: true, provider: "searxng", results: [{ title: "Solo", url: "https://solo.org", snippet: "ph ácido" }] });
    const r = await runToolByName("web_search", { query: "ph do solo" }, ctx());
    expect(r.ok).toBe(true); expect(r.findings![0]).toMatchObject({ confidence: "baixa", source: { title: "Solo", url: "https://solo.org" } });
    spy.mockRestore();
  });
  it("literature_search com bases vazias cai na WEB (não vira beco); web também vazia → no_results", async () => {
    const lit = await import("@/lib/scholar/retrieve"); const web = await import("@/lib/search/web");
    const s1 = vi.spyOn(lit, "retrievePapers").mockResolvedValue({ papers: [], perSource: [], reachedMin: false });
    const s2 = vi.spyOn(web, "webSearch").mockResolvedValue({ ok: true, provider: "searxng", results: [{ title: "W", url: "https://w.io", snippet: "s" }] });
    const r = await runToolByName("literature_search", { query: "tema raro" }, ctx());
    expect(r.ok).toBe(true); expect(r.findings![0]!.source!.url).toBe("https://w.io"); expect((r.provenance as any).toolsUsed).toEqual(["web_search"]);
    s2.mockResolvedValue({ ok: false, code: "web_unavailable", error: "x" });
    // a mesma consulta, feita há pouco, é reaproveitada mesmo com a busca fora do ar (lib/agent/cacheDeRede)
    expect((await runToolByName("literature_search", { query: "tema raro" }, ctx())).ok).toBe(true);
    (await import("@/lib/agent/buscasGuardadas")).buscasGuardadas.limpar();
    expect((await runToolByName("literature_search", { query: "tema raro" }, ctx())).code).toBe("no_results");
    s1.mockRestore(); s2.mockRestore();
  });
  it("busca geral fora do ar: a reserva procura na Wikipédia, avisa de onde veio e não fica guardada; busca sem resultado não aciona a reserva", async () => {
    const { buscasGuardadas } = await import("@/lib/agent/buscasGuardadas"); buscasGuardadas.limpar();
    const web = await import("@/lib/search/web");
    const s = vi.spyOn(web, "webSearch").mockResolvedValue({ ok: false, code: "web_error", error: "caiu" });
    const enc = vi.spyOn(await import("@/lib/search/enciclopedia"), "buscarEnciclopedia").mockResolvedValue([{ titulo: "Cafeína", url: "https://pt.wikipedia.org/wiki/Cafe%C3%ADna", texto: "A cafeína é um estimulante." }]);
    process.env.WEB_RESERVA = "1";   // dentro dos testes a reserva fica quieta; este a liga, com a enciclopédia simulada
    const r = await runToolByName("web_search", { query: "o que é cafeína" }, ctx());
    expect(r.ok).toBe(true); expect(r.findings![0]!.claim).toContain("busca geral na web estava fora do ar"); expect(r.findings![0]!.source).toEqual({ title: "Cafeína (Wikipédia)", url: "https://pt.wikipedia.org/wiki/Cafe%C3%ADna" });
    expect(r.findings![0]!.confidence).toBe("baixa"); expect(buscasGuardadas.entradas).toBe(0);
    s.mockResolvedValue({ ok: false, code: "no_results", error: "nada" }); enc.mockClear();
    expect((await runToolByName("web_search", { query: "outra consulta" }, ctx())).code).toBe("no_results"); expect(enc).not.toHaveBeenCalled();
    s.mockResolvedValue({ ok: false, code: "web_error", error: "caiu" }); process.env.WEB_RESERVA = "0";
    expect((await runToolByName("web_search", { query: "com a chave desligada" }, ctx())).code).toBe("web_error"); expect(enc).not.toHaveBeenCalled();
    delete process.env.WEB_RESERVA; s.mockRestore(); enc.mockRestore();
  });
  it("a mesma busca, repetida há pouco, não vai à rede de novo; busca vazia ou com falha não fica guardada", async () => {
    const { buscasGuardadas } = await import("@/lib/agent/buscasGuardadas"); buscasGuardadas.limpar();
    const web = await import("@/lib/search/web");
    const s = vi.spyOn(web, "webSearch").mockResolvedValue({ ok: true, provider: "searxng", results: [{ title: "A", url: "https://a.io", snippet: "s" }] });
    const r1 = await runToolByName("web_search", { query: "Marés  vivas" }, ctx()), r2 = await runToolByName("web_search", { query: "marés vivas " }, ctx());
    expect(s).toHaveBeenCalledTimes(1); expect(r2.findings).toEqual(r1.findings); expect((r2.provenance as any).at).toBe((r1.provenance as any).at);
    await runToolByName("web_search", { query: "outra coisa" }, ctx()); expect(s).toHaveBeenCalledTimes(2);
    s.mockResolvedValue({ ok: false, code: "web_error", error: "x" });
    await runToolByName("web_search", { query: "falhou" }, ctx()); await runToolByName("web_search", { query: "falhou" }, ctx()); expect(s).toHaveBeenCalledTimes(4);
    s.mockResolvedValue({ ok: true, provider: "searxng", results: [] });
    await runToolByName("web_search", { query: "vazia" }, ctx()); await runToolByName("web_search", { query: "vazia" }, ctx()); expect(s).toHaveBeenCalledTimes(6);
    s.mockRestore(); buscasGuardadas.limpar();
  });
});

describe("runtime · #562 memory_search lê só a memória do turno", () => {
  it("com memoriaDe (Escritório em grupo), busca na memória do escritório — nunca na de quem mandou", async () => {
    const { __setMemoryForTest } = await import("./memory-provider");
    const escopos: unknown[] = [];
    __setMemoryForTest({ wakeUp: async () => [], write: async () => {}, search: async (_q, scope) => { escopos.push(scope); return []; } });
    try {
      await runToolByName("memory_search", { query: "o que combinamos" }, ctx({ userId: "a".repeat(24), memoriaDe: "d".repeat(24) }));
      await runToolByName("memory_search", { query: "o que combinamos" }, ctx({ userId: "a".repeat(24) }));
    } finally { __setMemoryForTest(null); }
    expect(escopos).toEqual([{ userId: "d".repeat(24) }, { userId: "a".repeat(24) }]);
  });
});

// ─────────── PORTÃO DE HABILIDADE (ctx.toolsDoAgente) ───────────
// O que isto conserta: `enabledSkills` era um RÓTULO. `toolsDoTurno` nunca o leu — filtrava só por
// `disponivelNoTurno` —, então declarar `anatomia` num mentor e não declarar no outro mudava a
// vitrine do Escritório e NADA no turno. Com o conjunto no contexto, a diferença entre agentes passa
// a existir onde importa: na tool que o modelo recebe.
describe("portão de habilidade", () => {
  const anat = def({ name: "buscar_anatomia" });

  it("conjunto AUSENTE = sem portão (é o comportamento de antes; o Octa/canal/MCP dependem disso)", () => {
    expect(permit(anat, ctx())).toBe("ALLOW");
  });

  it("tool fora do conjunto = DENY", () => {
    expect(permit(anat, ctx({ toolsDoAgente: new Set(["memory_search"]) }))).toBe("DENY");
  });

  it("tool dentro do conjunto = ALLOW", () => {
    expect(permit(anat, ctx({ toolsDoAgente: new Set(["buscar_anatomia", "memory_search"]) }))).toBe("ALLOW");
  });

  it("o portão vem ANTES do plano: habilidade que a agente não tem não é upgrade de plano", () => {
    const pago = def({ name: "buscar_anatomia", minPlan: "pro" });
    // sem o portão, um `free` aqui também daria DENY — mas pelo motivo errado. Com plano de sobra,
    // o único motivo possível é a habilidade:
    expect(permit(pago, ctx({ plan: "pro", toolsDoAgente: new Set(["memory_search"]) }))).toBe("DENY");
  });

  it("o cardápio BATE com o portão: toolsDoTurno não anuncia o que o permit vai negar", async () => {
    const { toolsDoTurno, listTools } = await import("./runtime");
    const conjunto = new Set(["memory_search"]);
    const anunciadas = toolsDoTurno(ctx({ toolsDoAgente: conjunto })).map((t) => t.name);
    expect(anunciadas).toEqual(["memory_search"]);
    // e sem o conjunto o cardápio continua o de sempre (nada encolheu por acidente)
    expect(toolsDoTurno(ctx()).length).toBe(listTools().filter((d) => !d.disponivelNoTurno).length);
  });
});
