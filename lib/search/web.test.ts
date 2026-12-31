import { describe, it, expect, vi } from "vitest";
import { webSearch, provedoresConfigurados, parseSearxng, webParaPrompt, webSearchConfigurada } from "@/lib/search/web";

const resp = (body: unknown, ok = true, status = 200) => ({ ok, status, json: async () => body }) as unknown as Response;

describe("provedores", () => {
  it("só o SearXNG da casa conta: chave de serviço de busca de fora é ignorada", () => {
    expect(provedoresConfigurados({})).toEqual([]);
    expect(webSearchConfigurada({})).toBe(false);
    expect(provedoresConfigurados({ SEARXNG_URL: "http://s", TAVILY_API_KEY: "t", BRAVE_API_KEY: "b" })).toEqual(["searxng"]);
    expect(provedoresConfigurados({ TAVILY_API_KEY: "t", BRAVE_API_KEY: "b", WEB_SEARCH_PROVIDER: "brave" })).toEqual([]);
    expect(webSearchConfigurada({ TAVILY_API_KEY: "t" })).toBe(false);
  });
});

describe("parsers (só http(s), texto limpo, teto)", () => {
  it("searxng → WebResult; descarta url perigosa e sem título", () => {
    expect(parseSearxng({ results: [{ title: " A ", url: "https://a.com/x", content: "txt  longo" }, { title: "B", url: "javascript:alert(1)", content: "x" }, { title: "", url: "https://c.com" }] })).toEqual([{ title: "A", url: "https://a.com/x", snippet: "txt longo" }]);
    expect(parseSearxng({})).toEqual([]);
    expect(parseSearxng({ results: [...Array(20)].map((_, i) => ({ title: "t" + i, url: "https://x.com/" + i })) }, 3)).toHaveLength(3);
  });
  it("webParaPrompt respeita o teto", () => {
    expect(webParaPrompt([...Array(50)].map((_, i) => ({ title: "t" + i, url: "https://x.com/" + i, snippet: "s".repeat(100) })), 300).length).toBeLessThanOrEqual(300);
  });
});

describe("webSearch", () => {
  it("sem provedor → web_unavailable (nunca lança); consulta vazia → no_results", async () => {
    expect(await webSearch("x", { env: {} })).toMatchObject({ ok: false, code: "web_unavailable" });
    expect(await webSearch("   ", { env: { SEARXNG_URL: "http://s" } })).toMatchObject({ ok: false, code: "no_results" });
  });
  it("searxng: monta a URL JSON com a consulta e devolve os resultados", async () => {
    const f = vi.fn(async () => resp({ results: [{ title: "Solo", url: "https://solo.org", content: "ph" }] }));
    const r = await webSearch("ph do solo", { env: { SEARXNG_URL: "http://searxng:8080/" }, fetchImpl: f as any });
    expect(r).toMatchObject({ ok: true, provider: "searxng", results: [{ title: "Solo" }] });
    expect((f.mock.calls[0] as any[])[0]).toBe("http://searxng:8080/search?q=ph%20do%20solo&format=json&language=pt-BR&safesearch=1");
  });
  it("SearXNG fora do ar NÃO cai em serviço de fora, mesmo com a chave dele no ambiente", async () => {
    const f = vi.fn().mockResolvedValueOnce(resp({}, false, 502));
    const r = await webSearch("q", { env: { SEARXNG_URL: "http://s", TAVILY_API_KEY: "k", BRAVE_API_KEY: "b" }, fetchImpl: f as any });
    expect(r).toMatchObject({ ok: false, code: "web_error" });
    expect(f).toHaveBeenCalledTimes(1);
    expect(String((f.mock.calls[0] as any[])[0])).toMatch(/^http:\/\/s\/search\?/);
  });
  it("falhou → ok:false com o motivo; timeout aborta", async () => {
    const f = vi.fn(async () => { throw new Error("boom"); });
    expect(await webSearch("q", { env: { SEARXNG_URL: "http://s" }, fetchImpl: f as any })).toMatchObject({ ok: false, code: "web_error" });
    const lento = vi.fn((_u: any, init: any) => new Promise((_r, rej) => init.signal.addEventListener("abort", () => rej(Object.assign(new Error("abort"), { name: "AbortError" })))));
    const r = await webSearch("q", { env: { SEARXNG_URL: "http://s" }, fetchImpl: lento as any, timeoutMs: 20 });
    expect(r).toMatchObject({ ok: false }); expect((r as any).error).toMatch(/timeout/);
    expect(await webSearch("q", { env: { SEARXNG_URL: "http://s" }, fetchImpl: (async () => resp({ results: [] })) as any })).toMatchObject({ ok: false, code: "no_results" });
  });
});
