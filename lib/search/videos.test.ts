import { describe, expect, it } from "vitest";
import { buscarVideos, parseVideosSearxng } from "./videos";

const resp = (j: unknown) => new Response(JSON.stringify(j), { status: 200, headers: { "content-type": "application/json" } });

describe("busca de vídeos", () => {
  it("do SearXNG fica só com o YouTube, sem repetir", () => {
    const vs = parseVideosSearxng({ results: [
      { url: "https://www.youtube.com/watch?v=aaaaaaaaaaa", title: "Aula", author: "Canal", length: "12:01" },
      { url: "https://vimeo.com/1", title: "outro" },
      { url: "https://youtu.be/aaaaaaaaaaa", title: "repetido" },
    ] });
    expect(vs).toEqual([{ id: "aaaaaaaaaaa", titulo: "Aula", canal: "Canal", duracao: "12:01" }]);
  });
  it("pede a categoria de vídeos ao SearXNG", async () => {
    const urls: string[] = [];
    const f = (async (u: string) => { urls.push(u); return resp({ results: [{ url: "https://www.youtube.com/watch?v=bbbbbbbbbbb", title: "B" }] }); }) as unknown as typeof fetch;
    expect((await buscarVideos("fotossíntese", { env: { SEARXNG_URL: "http://s" }, fetchImpl: f }))[0]!.id).toBe("bbbbbbbbbbb");
    expect(urls[0]).toContain("categories=videos");
  });
  it("SearXNG sem YouTube: cai na busca web com site:youtube.com", async () => {
    const urls: string[] = [];
    const f = (async (u: string) => {
      urls.push(u);
      return u.includes("categories=videos") ? resp({ results: [] }) : resp({ results: [{ url: "https://www.youtube.com/watch?v=ccccccccccc", title: "C - YouTube", content: "" }] });
    }) as unknown as typeof fetch;
    const vs = await buscarVideos("fotossíntese", { env: { SEARXNG_URL: "http://s" }, fetchImpl: f });
    expect(vs).toEqual([{ id: "ccccccccccc", titulo: "C" }]);
    expect(decodeURIComponent(urls[1]!)).toContain("site:youtube.com fotossíntese");
  });
  it("sem provedor nenhum: lista vazia, sem lançar", async () => {
    expect(await buscarVideos("x", { env: {} })).toEqual([]);
  });
});
