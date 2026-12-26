/** #998 PR 2 — as regras puras: o último toque vence (15), a foto (9), os arquivos por mês (10) e os textos do grupo (12). */
import { describe, it, expect, vi, afterEach } from "vitest";
import { UltimoToque, FOLGA_MS } from "./ultimoToque";
import { porMinhaReacao, minhaReacao } from "./acoes";
import { legendaDe, lerAnexos, medidaDaFoto, pareceFoto, textoSemLegenda, tipoDaFoto } from "./extras";
import { disposicao, nomeSeguro } from "./anexosServidor";
import { medidasFinais } from "./prepararFoto";
import { agruparPorMes, separarArquivosDaConversa } from "./arquivos";
import { textoEntrou, textoRemovido } from "@/lib/canal/presenca";

const ANX = "5".repeat(24);
const assentar = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };
afterEach(() => vi.useRealTimers());

describe("#998 PR 2 · item 15: o último toque vence", () => {
  it("um pedido por vez; no meio, só o último vai depois, e a tela sabe o que eu quero", async () => {
    const idas: [string, unknown][] = []; const soltar: (() => void)[] = [];
    const f = new UltimoToque<number | null>((k, v) => { idas.push([k, v]); return new Promise((ok) => soltar.push(ok)); }, () => { throw new Error("não devia"); });
    f.pedir("m", 1, null); f.pedir("m", null, 1); f.pedir("m", 1, null); f.pedir("m", null, 1);
    f.pedir("outra", 2, null);
    expect(idas).toEqual([["m", 1], ["outra", 2]]);
    expect(f.querido("m")).toEqual({ v: null });
    soltar[0]!(); await assentar();
    expect(idas.at(-1)).toEqual(["m", null]);
    soltar[2]!(); await assentar();
    expect(idas).toHaveLength(3);
  });
  it("falhou: volta ao que o servidor confirmou por último; falhou mas já há outro toque: segue com ele", async () => {
    const voltas: unknown[] = []; let n = 0;
    const f = new UltimoToque<string | null>(async () => { n++; if (n === 2) throw new Error("x"); }, (_k, v) => voltas.push(v));
    f.pedir("m", "👍", null); f.pedir("m", null, "👍");
    await assentar();
    expect(voltas).toEqual(["👍"]);
    expect(f.querido("m")).toBeNull();
    n = 1;
    f.pedir("m", "❤️", "👍"); f.pedir("m", "😂", "❤️");
    await assentar();
    expect(voltas).toHaveLength(1);
    expect(n).toBe(3);
  });
  it("depois da folga, vale o que o servidor disser", async () => {
    vi.useFakeTimers();
    const f = new UltimoToque<number>(async () => undefined, () => undefined);
    f.pedir("m", 1, 0); await assentar();
    expect(f.querido("m")).toEqual({ v: 1 });
    vi.advanceTimersByTime(FOLGA_MS + 1);
    expect(f.querido("m")).toBeNull();
  });
  it("pôr a minha reação é repetível, troca a anterior e não mexe na dos outros", () => {
    const m = { id: "1", texto: "x", reacoes: [{ emoji: "👍", quem: ["b", "a"] }] };
    expect(porMinhaReacao(m, "👍", "a")).toBe(m);
    expect(porMinhaReacao(m, "❤️", "a").reacoes).toEqual([{ emoji: "👍", quem: ["b"] }, { emoji: "❤️", quem: ["a"] }]);
    const sem = porMinhaReacao(m, null, "a");
    expect(minhaReacao(sem, "a")).toBeNull();
    expect(porMinhaReacao(sem, null, "a")).toBe(sem);
  });
});

describe("#998 PR 2 · item 9: a foto", () => {
  it("o tipo vem dos bytes, não do nome", () => {
    expect(tipoDaFoto(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(tipoDaFoto(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    expect(tipoDaFoto(new TextEncoder().encode("GIF89a"))).toBe("image/gif");
    expect(tipoDaFoto(new TextEncoder().encode("RIFF1234WEBPVP8 "))).toBe("image/webp");
    expect(tipoDaFoto(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
    expect(tipoDaFoto(new TextEncoder().encode("<html>"))).toBeNull();
  });
  it("o que parece foto (SVG não); medidas estranhas não passam; reduz sem aumentar", () => {
    expect(["a.jpg", "b.HEIC"].map((name) => pareceFoto({ name }))).toEqual([true, true]);
    expect(pareceFoto({ name: "a.svg", type: "image/svg+xml" })).toBe(false);
    expect(pareceFoto({ name: "a.txt", type: "text/plain" })).toBe(false);
    expect([medidaDaFoto("800"), medidaDaFoto("0"), medidaDaFoto("x"), medidaDaFoto(null), medidaDaFoto(9e9)]).toEqual([800, undefined, undefined, undefined, undefined]);
    expect(medidasFinais(4000, 3000)).toEqual({ largura: 1600, altura: 1200 });
    expect(medidasFinais(300, 200)).toEqual({ largura: 300, altura: 200 });
  });
  it("sem legenda a lista mostra '📷 Foto'; a legenda é só o que a pessoa escreveu", () => {
    const f = { nome: "IMG_1.jpg", tipo: "foto" as const };
    expect(textoSemLegenda([f])).toBe("📷 Foto");
    expect(textoSemLegenda([f, f])).toBe("📷 2 fotos");
    expect(textoSemLegenda([f, { nome: "a.pdf" }])).toBe("📎 IMG_1.jpg, a.pdf");
    expect(legendaDe({ texto: "📷 Foto", anexos: [f] })).toBe("");
    expect(legendaDe({ texto: "o quadro", anexos: [f] })).toBe("o quadro");
    expect(lerAnexos([{ id: ANX, nome: "a.jpg", bytes: 3, tipo: "foto", largura: 8, altura: 6 }])[0]).toMatchObject({ tipo: "foto", largura: 8, altura: 6 });
    expect(lerAnexos([{ id: ANX, nome: "a.pdf", bytes: 3 }])[0]).not.toHaveProperty("tipo");
  });
  it("o nome sai com a extensão do que o arquivo é", () => {
    expect(nomeSeguro("quadro.html", "image/png")).toBe("quadro.png");
    expect(nomeSeguro("", "image/jpeg")).toMatch(/\.jpg$/);
    expect(disposicao("lousa.jpg", true, "image/jpeg")).toMatch(/^attachment; filename="lousa\.jpg"/);
  });
});

describe("#998 PR 2 · item 10: os arquivos por mês", () => {
  it("separa PDFs, fotos e links; links do agente e avisos do sistema não entram", () => {
    const l = (id: string, x: any) => ({ id, autorTipo: "humano", autorId: "a", texto: "", createdAt: new Date("2026-12-24T12:00:00Z"), ...x });
    const r = separarArquivosDaConversa([
      l("1", { anexos: [{ id: ANX, nome: "a.pdf", bytes: 1 }, { id: "6".repeat(24), nome: "b.jpg", bytes: 1, tipo: "foto" }] }),
      l("2", { texto: "olha https://pt.wikipedia.org/wiki/Mitose" }),
      l("3", { autorTipo: "agente", texto: "https://fonte.org/x" }),
    ], () => "Ana");
    expect(r.pdfs.map((x) => x.anexo.nome)).toEqual(["a.pdf"]);
    expect(r.fotos.map((x) => x.anexo.nome)).toEqual(["b.jpg"]);
    expect(r.links.map((x) => [x.url, x.autorNome])).toEqual([["https://pt.wikipedia.org/wiki/Mitose", "Ana"]]);
  });
  it("o ano só aparece quando não é o de agora", () => {
    const g = agruparPorMes([{ em: "2026-12-24T12:00:00Z" }, { em: "2026-12-02T12:00:00Z" }, { em: "2026-11-02T12:00:00Z" }, { em: "2025-12-02T12:00:00Z" }], new Date("2026-12-26T12:00:00Z"));
    expect(g.map((x) => [x.mes, x.itens.length])).toEqual([["Dezembro", 2], ["Novembro", 1], ["Dezembro de 2025", 1]]);
  });
});

it("#998 PR 2 · item 12: no grupo os avisos dizem 'grupo'; no Escritório nada muda", () => {
  expect(textoEntrou("Ana", { grupo: true })).toBe("Ana entrou no grupo");
  expect(textoRemovido("Ana", { grupo: true })).toBe("Ana saiu do grupo");
  expect(textoRemovido("Ana")).toBe("Ana não está mais no escritório");
});
