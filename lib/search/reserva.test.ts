import { describe, expect, it, vi } from "vitest";
import { AVISO_DA_RESERVA, MAX_TRECHO_DA_RESERVA, achadosDaReserva, buscaCaiu, buscarNaReserva, reservaLigada } from "./reserva";

const texto = (titulo: string, t = "Um parágrafo\n  sobre o tema.") => ({ titulo, url: `https://pt.wikipedia.org/wiki/${titulo}`, texto: t });
describe("reserva da busca na web", () => {
  it("ligada por padrão, desligável por chave, e quieta dentro dos testes a menos que o teste peça", () => {
    expect(reservaLigada({})).toBe(true); expect(reservaLigada({ WEB_RESERVA: "0" })).toBe(false); expect(reservaLigada({ WEB_RESERVA: "1" })).toBe(true);
    expect(reservaLigada({ VITEST: "true" })).toBe(false); expect(reservaLigada({ VITEST: "true", WEB_RESERVA: "1" })).toBe(true); expect(reservaLigada({ VITEST: "true", WEB_RESERVA: "0" })).toBe(false);
  });
  it("só queda aciona a reserva; busca sem resultado não", () => {
    expect(buscaCaiu("web_unavailable")).toBe(true); expect(buscaCaiu("web_error")).toBe(true); expect(buscaCaiu("no_results")).toBe(false); expect(buscaCaiu("bad_args")).toBe(false);
  });
  it("cada achado diz que é da Wikipédia, o primeiro leva o aviso, e texto vazio não entra", () => {
    const a = achadosDaReserva([texto("Cafeína"), texto("Vazio", "   "), texto("Sono", "z".repeat(5000))]);
    expect(a.map((x) => x.source.title)).toEqual(["Cafeína (Wikipédia)", "Sono (Wikipédia)"]);
    expect(a[0]!.claim).toBe(`${AVISO_DA_RESERVA}\nCafeína (Wikipédia): Um parágrafo sobre o tema.`); expect(a[1]!.claim.startsWith("Sono (Wikipédia): zzz")).toBe(true);
    expect(a[1]!.claim.length).toBeLessThanOrEqual("Sono (Wikipédia): ".length + MAX_TRECHO_DA_RESERVA); expect(achadosDaReserva([])).toEqual([]);
  });
  it("procura em português e só vai ao inglês quando não achou nada; falha vira lista vazia", async () => {
    const soPt = vi.fn(async () => [texto("Cafeína")]);
    expect((await buscarNaReserva("cafeína", soPt)).length).toBe(1); expect(soPt).toHaveBeenCalledTimes(1); expect((soPt.mock.calls[0] as any)[1].idioma).toBe("pt");
    const soEn = vi.fn(async (_c: string, o: { idioma: string }) => (o.idioma === "en" ? [texto("Caffeine")] : []));
    expect((await buscarNaReserva("caffeine", soEn))[0]!.source.title).toBe("Caffeine (Wikipédia)"); expect(soEn).toHaveBeenCalledTimes(2);
    expect(await buscarNaReserva("x", vi.fn(async () => { throw new Error("rede"); }))).toEqual([]);
  });
});
