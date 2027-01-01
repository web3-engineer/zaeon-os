import { describe, expect, it } from "vitest";
import { lerRelacao, limparDoi, vizinhosDeCitacao } from "./citacoes";
import { literatureSearchDef } from "@/lib/agent/runtime";

const resp = (corpo: unknown, status = 200) => ({ ok: status < 400, status, json: async () => corpo }) as Response;
const obra = { id: "https://openalex.org/W42", title: "Deep learning" };
const lista = { meta: { count: 321 }, results: [{ id: "https://openalex.org/W7", title: "Um que cita", publication_year: 2020, doi: "https://doi.org/10.1/abc", authorships: [{ author: { display_name: "Ana Lima" } }], cited_by_count: 50 }] };

describe("caminhar pelas citações", () => {
  it("limpa o DOI em todas as formas e recusa o que não é DOI", () => {
    for (const d of ["10.1038/nature14539", "doi:10.1038/NATURE14539", "https://doi.org/10.1038/nature14539"]) expect(limparDoi(d)).toBe("10.1038/nature14539");
    for (const d of ["", "nature14539", "10.1/a|b", "10.1038/x?y=1", null]) expect(limparDoi(d)).toBeNull();
    expect(lerRelacao("quem cita")).toBe("citado_por"); expect(lerRelacao("Referências")).toBe("cita"); expect(lerRelacao("parecidos")).toBeNull();
  });

  it("acha a obra pelo DOI e pede quem cita (cites:) ou o que ela cita (cited_by:), sem retratados", async () => {
    const urls: string[] = [];
    const f = (async (u: string) => { urls.push(u); return resp(urls.length % 2 ? obra : lista); }) as unknown as typeof fetch;
    const a = await vizinhosDeCitacao("10.1038/nature14539", "citado_por", 5, f, {});
    expect(a).toMatchObject({ status: "ok", titulo: "Deep learning", total: 321 }); expect(a.papers[0]).toMatchObject({ title: "Um que cita", year: 2020, doi: "10.1/abc" });
    expect(urls[0]).toContain("/works/doi:10.1038/nature14539"); expect(urls[1]).toContain("filter=cites:W42,is_retracted:false"); expect(urls[1]).toContain("per-page=5");
    await vizinhosDeCitacao("10.1038/nature14539", "cita", 99, f, {});
    expect(urls[3]).toContain("filter=cited_by:W42"); expect(urls[3]).toContain("per-page=25");
  });

  it("nunca lança: DOI inválido, obra não achada, cota esgotada e rede caída viram status", async () => {
    const com = (r: () => Response | never) => (async () => r()) as unknown as typeof fetch;
    expect((await vizinhosDeCitacao("nada", "cita", 5, com(() => resp(obra)), {})).status).toBe("doi_invalido");
    expect((await vizinhosDeCitacao("10.1234/x", "cita", 5, com(() => resp({}, 404)), {})).status).toBe("nao_achado");
    expect((await vizinhosDeCitacao("10.1234/x", "cita", 5, com(() => resp({}, 429)), {})).status).toBe("rate_limited");
    expect((await vizinhosDeCitacao("10.1234/x", "cita", 5, com(() => { throw new Error("rede"); }), {})).status).toBe("error");
    expect((await vizinhosDeCitacao("10.1234/x", "cita", 5, com(() => resp({ id: "sem-id" })), {})).status).toBe("nao_achado");
  });

  it("a busca de literatura do chat aceita doi + relacao e recusa relação desconhecida ou DOI ruim sem ir à rede", async () => {
    const props = (literatureSearchDef.schema.parameters as { properties: Record<string, unknown> }).properties;
    expect(Object.keys(props)).toEqual(expect.arrayContaining(["query", "doi", "relacao"]));
    const ruim = await literatureSearchDef.run({ query: "x", doi: "não é doi", relacao: "cita" }, {} as never);
    expect(ruim).toMatchObject({ ok: false, code: "bad_args" });
    const semRelacao = await literatureSearchDef.run({ query: "x", doi: "10.1234/x", relacao: "vizinhos" }, {} as never);
    expect(semRelacao).toMatchObject({ ok: false, code: "bad_args" });
  });
});
