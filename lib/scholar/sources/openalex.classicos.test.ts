import { describe, expect, it, vi } from "vitest";
import { searchOpenAlexClassicos } from "./openalex";

const resposta = (results: unknown[], status = 200) => new Response(JSON.stringify({ results }), { status });

describe("searchOpenAlexClassicos — os mais citados do assunto (laboratório dez/2026: os clássicos não vinham)", () => {
  it("ordena por citação, tira retratado e devolve os papers", async () => {
    const f = vi.fn(async () => resposta([{ id: "W1", title: "Deep learning", doi: "https://doi.org/10.1038/nature14539", cited_by_count: 80000, publication_year: 2015, authorships: [{ author: { display_name: "Yann LeCun" } }] }]));
    const r = await searchOpenAlexClassicos("deep learning", 6, f as unknown as typeof fetch, {});
    const url = String((f.mock.calls[0] as unknown[])[0]);
    expect(url).toContain("search=deep%20learning");
    expect(url).toContain("sort=cited_by_count:desc");
    expect(url).toContain("filter=is_retracted:false");
    expect(url).toContain("per-page=6");
    expect(r.status).toBe("ok");
    expect(r.papers[0]).toMatchObject({ title: "Deep learning", doi: "10.1038/nature14539", citationCount: 80000, authors: ["Yann LeCun"] });
  });
  it("429 = rate_limited; erro de rede = error; nunca lança", async () => {
    expect((await searchOpenAlexClassicos("x", 6, (async () => resposta([], 429)) as unknown as typeof fetch, {})).status).toBe("rate_limited");
    expect((await searchOpenAlexClassicos("x", 6, (async () => { throw new Error("rede"); }) as unknown as typeof fetch, {})).status).toBe("error");
  });
});
