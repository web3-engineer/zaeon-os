/** #1026 PR 1 — as contas: zoom (1, 10), troca de foto (11), miniatura e legenda (3, 12), foto pequenina (8), online (9) */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { degrau, encaixar, passou, PARADA, segurar, ZOOM_MAX, zoomEm } from "./zoomFoto";
import { COPIAS_MAX, enderecoDaFoto, esquecerCopia, fotosDasMensagens, fotosDosArquivos, guardarCopia, quandoFoi } from "./fotosDaTela";
import { lerAnexos, MINI_MAX, miniDaFoto, primeiraFoto, textoComFoto } from "./extras";
import { trechoDaMensagem, trocarMensagem } from "./acoes";
import { bytesDoJson, LIMITE_AVISO_BYTES } from "@/lib/canal/aviso";
import { baterPresenca, estaOnline, marcarSaida, SAIDA_MS } from "./presenca";

const FOTO = { l: 1000, a: 2000 }, TELA = { l: 400, a: 600 };
const A = "a".repeat(24), B = "b".repeat(24), C = "c".repeat(24);
const foto = (id: string, x: object = {}) => ({ id, nome: `${id[0]}.jpg`, bytes: 9, tipo: "foto" as const, ...x });

describe("zoom (itens 1 e 10)", () => {
  it("a foto inteira cabe na caixa; o que cabe fica no centro", () => {
    expect(encaixar(FOTO, TELA)).toEqual({ l: 300, a: 600 });
    expect(segurar({ z: 1, x: 90, y: -90 }, FOTO, TELA)).toEqual(PARADA);
  });
  it("aumentar pelo botão mantém o centro — não empurra para fora", () => {
    expect(zoomEm(PARADA, 2, { x: 0, y: 0 }, FOTO, TELA)).toEqual({ z: 2, x: 0, y: 0 });
  });
  it("o ponto tocado fica parado, e o arrasto chega até as bordas, nunca além", () => {
    expect(zoomEm(PARADA, 2, { x: 50, y: 100 }, FOTO, TELA)).toEqual({ z: 2, x: -50, y: -100 });
    // 300×600 em 2x = 600×1200: sobram 100 px de cada lado e 300 em cima e embaixo
    expect(segurar({ z: 2, x: 999, y: -999 }, FOTO, TELA)).toEqual({ z: 2, x: 100, y: -300 });
    expect(zoomEm({ z: 2, x: 100, y: -300 }, 1, { x: 9, y: 9 }, FOTO, TELA)).toEqual(PARADA);
  });
  it("entre 1 e o máximo; os degraus partem de qualquer zoom", () => {
    expect(zoomEm(PARADA, 99, { x: 0, y: 0 }, FOTO, TELA).z).toBe(ZOOM_MAX);
    expect(zoomEm(PARADA, 0.2, { x: 0, y: 0 }, FOTO, TELA).z).toBe(1);
    expect([degrau(1, 1), degrau(2.5, 1), degrau(4, 1), degrau(2.5, -1), degrau(1, -1)]).toEqual([1.5, 3, 4, 2, 1]);
  });
  it("trocar de foto: longe ou rápido; um tremor não troca", () => {
    expect(passou(-120, 600, 400)).toBe(1);
    expect(passou(120, 600, 400)).toBe(-1);
    expect(passou(-40, 60, 400)).toBe(1);
    expect(passou(-40, 600, 400)).toBe(0);
    expect(passou(-15, 5, 400)).toBe(0);
  });
});

describe("as fotos da conversa (itens 11 e 12)", () => {
  const m = (id: string, x: object) => ({ id, canalId: C, autorTipo: "humano", autorId: B, autorNome: "Giulia", texto: "", mencoes: [], createdAt: "2026-12-28T22:34:00.000Z", ...x }) as any;
  it("na ordem da conversa, com quem mandou, a legenda e a conta dentro da mensagem; apagada e PDF ficam fora", () => {
    const r = fotosDasMensagens([
      m("1", { texto: "olha a lousa", anexos: [foto(A), foto(B)] }),
      m("2", { texto: "📎 x.pdf", anexos: [{ id: C, nome: "x.pdf", bytes: 9 }] }),
      m("3", { apagada: true, anexos: [foto(C)] }),
      m("4", { autorId: "eu", texto: "📷 Foto", anexos: [foto(C)] }),
    ], "eu");
    expect(r.map((f) => [f.anexo.id, f.autorNome, f.legenda, f.n, f.total])).toEqual([[A, "Giulia", "olha a lousa", 1, 2], [B, "Giulia", "olha a lousa", 2, 2], [C, "Você", "", undefined, undefined]]);
  });
  it("em Arquivos (mais nova primeiro) passa na mesma ordem da conversa", () => {
    const i = (mensagemId: string, id: string) => ({ mensagemId, autorNome: "Você", em: "2026-12-28T22:34:00.000Z", anexo: foto(id) });
    expect(fotosDosArquivos([i("2", C), i("1", A), i("1", B)]).map((f) => f.anexo.id)).toEqual([A, B, C]);
  });
  it("a data só aparece quando não é hoje", () => {
    const em = new Date(2026, 11, 28, 19, 34).toISOString();
    expect(quandoFoi(em, new Date(2026, 11, 28, 23))).toBe("19:34");
    expect(quandoFoi(em, new Date(2026, 11, 29, 1))).toBe("28/12, 19:34");
  });
});

describe("a cópia do aparelho (item 8)", () => {
  beforeEach(() => { let n = 0; URL.createObjectURL = vi.fn(() => `blob:${++n}`); URL.revokeObjectURL = vi.fn(); });
  it("vale para quem enviou, e a mais antiga é solta quando passa do limite", () => {
    expect(enderecoDaFoto(C, A)).toBe(`/api/canal/${C}/anexo/${A}`);
    for (let i = 0; i <= COPIAS_MAX; i++) guardarCopia(`f${i}`, new Blob(["x"]));
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(1);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:1");
    expect(enderecoDaFoto(C, "f1")).toBe("blob:2");
    for (let i = 0; i <= COPIAS_MAX; i++) esquecerCopia(`f${i}`);
    expect(enderecoDaFoto(C, "f1")).toBe(`/api/canal/${C}/anexo/f1`);
  });
});

describe("a foto pequenina (item 8)", () => {
  const boa = "data:image/jpeg;base64,/9j/4AAQ==";
  it("só JPG embutido e curto; o resto é ignorado", () => {
    expect(miniDaFoto(boa)).toBe(boa);
    for (const ruim of ["https://x.com/a.jpg", "data:image/svg+xml;base64,AAAA", 'data:image/jpeg;base64,AA" onerror="x', `data:image/jpeg;base64,${"A".repeat(MINI_MAX)}`, null, 3]) expect(miniDaFoto(ruim)).toBeUndefined();
    expect(lerAnexos([foto(A, { mini: boa })])[0]!.mini).toBe(boa);
    expect(lerAnexos([foto(A, { mini: "javascript:1" })])[0]).not.toHaveProperty("mini");
  });
  it("5 fotos com a pequenina de tamanho comum (1 KB) cabem no aviso ao vivo", () => {
    const mini = `data:image/jpeg;base64,${"A".repeat(1000)}`;
    expect(bytesDoJson({ texto: "legenda", anexos: Array.from({ length: 5 }, () => foto(A, { mini, largura: 1600, altura: 1200 })) })).toBeLessThan(LIMITE_AVISO_BYTES);
  });
});

describe("a miniatura na resposta e no encaminhar (item 3)", () => {
  it("o texto diz foto, quantas e a legenda; PDF fica como era", () => {
    expect(textoComFoto({ texto: "📷 Foto", anexos: [foto(A)] })).toBe("📷 Foto");
    expect(textoComFoto({ texto: "olha", anexos: [foto(A)] })).toBe("📷 Foto · olha");
    expect(textoComFoto({ texto: "olha", anexos: [foto(A), foto(B)] })).toBe("📷 2 fotos · olha");
    expect(textoComFoto({ texto: "oi" })).toBe("oi");
    expect(primeiraFoto({ texto: "x", anexos: [{ id: C, nome: "x.pdf" }] })).toBeUndefined();
  });
  it("o trecho leva o id da foto; apagou a original → a miniatura some", () => {
    expect(trechoDaMensagem({ texto: "olha", anexos: [foto(A)] })).toEqual({ texto: "📷 Foto · olha", foto: A });
    expect(trechoDaMensagem({ texto: "oi", anexos: null })).toEqual({ texto: "oi" });
    const base = { canalId: C, autorTipo: "humano", autorId: B, mencoes: [], createdAt: "2026-12-28T22:34:00.000Z" };
    const lista = [{ ...base, id: "1", texto: "olha" }, { ...base, id: "2", texto: "sim", respondeA: { id: "1", autorNome: "G", texto: "📷 Foto", foto: A } }] as any[];
    const r = trocarMensagem(lista, { ...lista[0], apagada: true, texto: "" } as any) as any[];
    expect(r.find((x) => x.id === "2").respondeA).toMatchObject({ apagada: true, foto: undefined });
  });
});

describe("online de verdade (item 9)", () => {
  const agora = Date.parse("2026-12-28T20:00:00Z"), ha = (ms: number) => new Date(agora - ms).toISOString();
  it("avisou que saiu: some depois da folga (o tempo de outro aparelho em uso bater)", () => {
    expect(estaOnline(ha(10_000), agora, null)).toBe(true);
    expect(estaOnline(ha(10_000), agora, ha(SAIDA_MS - 1000))).toBe(true);
    expect(estaOnline(ha(80_000), agora, ha(SAIDA_MS))).toBe(false);
  });
  it("outra aba em uso: a batida dela apaga o aviso mesmo com menos de 1 min da última", async () => {
    const u: any = { vistoEm: new Date(agora - 5_000), saiuEm: null };
    const db: any = { user: { updateMany: async ({ where, data }: any) => { if (!where.OR || where.OR.some((c: any) => (c.saiuEm && u.saiuEm > c.saiuEm.gt) || (c.vistoEm?.lt && u.vistoEm < c.vistoEm.lt))) Object.assign(u, data); } } };
    await marcarSaida(db, A, new Date(agora));
    expect(u.saiuEm).toEqual(new Date(agora));
    await baterPresenca(db, A, new Date(agora + 1000));
    expect(u).toEqual({ vistoEm: new Date(agora + 1000), saiuEm: null });
  });
  it("banco fora do ar: o aviso de saída não derruba nada", async () => {
    await expect(marcarSaida({ user: { updateMany: async () => { throw new Error("caiu"); }, findMany: async () => [] } }, A)).resolves.toBeUndefined();
  });
});
