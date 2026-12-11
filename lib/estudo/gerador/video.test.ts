import { describe, expect, it, vi } from "vitest";
import { buscarVideoDaLicao, conteudoDoVideo, videoDoConteudo } from "./video";

const resposta = (items: unknown[], ok = true) => vi.fn(async () => ({ ok, json: async () => ({ items }) })) as unknown as typeof fetch;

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
