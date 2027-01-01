import { describe, expect, it } from "vitest";
import { buscarImagens, lerCommons, semHtml } from "./imagens";
import { webSearchDef } from "@/lib/agent/runtime";

const pagina = (index: number, title: string, extra: Record<string, unknown> = {}, meta: Record<string, unknown> = { LicenseShortName: { value: "CC BY-SA 4.0" }, Artist: { value: '<a href="//commons.wikimedia.org/wiki/User:Ana">Ana <b>Lima</b></a>' } }) =>
  ({ index, title, imageinfo: [{ mime: "image/png", descriptionurl: `https://commons.wikimedia.org/wiki/${title}`, thumburl: `https://upload.wikimedia.org/thumb/${index}.png`, extmetadata: meta, ...extra }] });
const resp = (corpo: unknown, status = 200) => ({ ok: status < 400, status, json: async () => corpo }) as Response;

describe("busca de imagens de licença aberta", () => {
  it("lê o Commons na ordem da busca, limpa o autor e deixa de fora o que não tem licença, miniatura ou não é imagem", () => {
    const j = { query: { pages: {
      a: pagina(2, "File:Chloroplast_II.svg"), b: pagina(1, "File:Cloroplasto-diagrama.png"),
      c: pagina(3, "File:Sem_licenca.png", {}, { Artist: { value: "x" } }), d: pagina(4, "File:Documento.pdf", { mime: "application/pdf" }),
      e: pagina(5, "File:Fora.png", { thumburl: "https://outro.exemplo/x.png" }), f: pagina(6, "File:Sem_autor.png", {}, { LicenseShortName: { value: "CC0" } }),
    } } };
    const r = lerCommons(j);
    expect(r.map((i) => i.titulo)).toEqual(["Cloroplasto diagrama", "Chloroplast II", "Sem autor"]);
    expect(r[0]).toMatchObject({ licenca: "CC BY-SA 4.0", autor: "Ana Lima", pagina: "https://commons.wikimedia.org/wiki/File:Cloroplasto-diagrama.png" });
    expect(r[2].autor).toBe("autor não informado"); expect(semHtml("<i>a</i>&nbsp;b")).toBe("a b"); expect(lerCommons({})).toEqual([]);
  });

  it("nunca lança: ocupado (200 com erro), HTTP ruim, rede caída e busca vazia viram motivo", async () => {
    const com = (f: () => Response | never) => ({ fetchImpl: (async () => f()) as unknown as typeof fetch });
    expect(await buscarImagens("x", com(() => resp({ error: { code: "cirrussearch-too-busy-error" } })))).toMatchObject({ ok: false, code: "web_error" });
    expect(await buscarImagens("x", com(() => resp({}, 503)))).toMatchObject({ ok: false, code: "web_error" });
    expect(await buscarImagens("x", com(() => { throw new Error("rede"); }))).toMatchObject({ ok: false, code: "web_error" });
    expect(await buscarImagens("x", com(() => resp({ query: { pages: {} } })))).toMatchObject({ ok: false, code: "no_results" });
    expect(await buscarImagens("  ", com(() => resp({})))).toMatchObject({ ok: false, code: "no_results" });
    const urls: string[] = [];
    const ok = await buscarImagens("cloroplasto", { max: 1, fetchImpl: (async (u: string) => { urls.push(u); return resp({ query: { pages: { a: pagina(1, "File:A.png"), b: pagina(2, "File:B.png") } } }); }) as unknown as typeof fetch });
    expect(ok).toMatchObject({ ok: true }); expect(ok.ok && ok.imagens).toHaveLength(1);
    expect(urls[0]).toContain("commons.wikimedia.org/w/api.php"); expect(urls[0]).toContain("gsrnamespace=6");
  });

  it("a busca web do chat aceita tipo=imagens no esquema", () => {
    const props = (webSearchDef.schema.parameters as { properties: Record<string, unknown> }).properties;
    expect(Object.keys(props)).toEqual(expect.arrayContaining(["query", "tipo"]));
  });
});
