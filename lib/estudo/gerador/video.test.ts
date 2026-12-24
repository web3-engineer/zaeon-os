import { describe, expect, it, vi } from "vitest";
import { buscarVideoDaLicao, conteudoDoVideo, melhorVideo, videoDoConteudo } from "./video";

const resposta = (items: unknown[], ok = true) => vi.fn(async () => ({ ok, json: async () => ({ items }) })) as unknown as typeof fetch;

describe("melhorVideo", () => {
  const v = (id: string, titulo = "T") => ({ id, titulo, canal: "C" }), nada = async () => null;
  it("a lição-chave usa o curado; a comum nem chama a curadoria", async () => {
    const curar = vi.fn(async () => v("curado00000")), oficial = vi.fn(async () => v("oficial0000"));
    expect((await melhorVideo("Derivada", "Cálculo", true, { curar, oficial }))?.id).toBe("curado00000");
    expect((await melhorVideo("Derivada", "Cálculo", false, { curar, oficial }))?.id).toBe("oficial0000");
    expect(curar).toHaveBeenCalledTimes(1);
  });
  it("chave recusada: a busca pública, só com título do assunto e que o YouTube confirma existir", async () => {
    const confirmar = vi.fn(async (id: string) => (id === "existe00000" ? v(id, "Derivada em 10 minutos") : null));
    const publica = async () => [{ id: "outroassunt", titulo: "Receita de bolo" }, { id: "sumiu000000", titulo: "Derivadas: derivada" }, { id: "existe00000", titulo: "Derivada fácil" }];
    const curar = async () => { throw new Error("403"); };
    expect(await melhorVideo("A derivada", "Cálculo", true, { curar, oficial: nada, publica, confirmar })).toMatchObject({ id: "existe00000" });
    expect(confirmar.mock.calls.map((c) => c[0])).toEqual(["sumiu000000", "existe00000"]);
    expect(await melhorVideo("A derivada", "Cálculo", false, { oficial: nada, publica: async () => { throw new Error("x"); }, confirmar })).toBeNull();
  });
});

describe("buscarVideoDaLicao", () => {
  it("sem chave não busca (e não inventa)", async () => {
    const f = resposta([]);
    expect(await buscarVideoDaLicao("Sensores ESP32", { fetchImpl: f, env: {} })).toBeNull();
    expect(f).not.toHaveBeenCalled();
  });
  it("devolve o 1º vídeo com id válido; pede embutível, em português, busca segura", async () => {
    const f = resposta([{ id: { videoId: "ruim" }, snippet: { title: "x" } }, { id: { videoId: "abcdefghijk" }, snippet: { title: "Aula [1] &amp; mais", channelTitle: "Canal" } }]);
    expect(await buscarVideoDaLicao("Sensores ESP32", { fetchImpl: f, env: { YOUTUBE_API_KEY: "k" } })).toEqual({ id: "abcdefghijk", titulo: "Aula 1 & mais", canal: "Canal" });
    const url = String((f as unknown as { mock: { calls: unknown[][] } }).mock.calls[0][0]);
    expect(url).toContain("videoEmbeddable=true");
    expect(url).toContain("safeSearch=strict");
    expect(url).toContain("relevanceLanguage=pt");
  });
  it("erro da API, lista vazia ou rede caída = null", async () => {
    const env = { YOUTUBE_API_KEY: "k" };
    expect(await buscarVideoDaLicao("tema bom", { fetchImpl: resposta([], false), env })).toBeNull();
    expect(await buscarVideoDaLicao("tema bom", { fetchImpl: resposta([]), env })).toBeNull();
    expect(await buscarVideoDaLicao("tema bom", { fetchImpl: (async () => { throw new Error("rede"); }) as unknown as typeof fetch, env })).toBeNull();
  });
});

describe("videoDoConteudo", () => {
  it("reconhece o arquivo que o gerador grava", () => {
    expect(videoDoConteudo(conteudoDoVideo({ id: "abcdefghijk", titulo: "Aula", canal: "Canal" }))).toEqual({ id: "abcdefghijk", rotulo: "Aula — Canal" });
  });
  it("texto comum, link no meio de um texto e outro site não são vídeo", () => {
    expect(videoDoConteudo("# Lição\n\n[v](https://www.youtube.com/watch?v=abcdefghijk)")).toBeNull();
    expect(videoDoConteudo("[v](https://evil.example/watch?v=abcdefghijk)")).toBeNull();
    expect(videoDoConteudo("")).toBeNull();
  });
});
