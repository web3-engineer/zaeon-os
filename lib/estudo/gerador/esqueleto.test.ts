import { describe, expect, it, vi } from "vitest";
import { gerarEsqueleto, normalizarEsqueleto } from "./esqueleto";
import { adaptadorDe } from "./adaptadores";
import { ErroGerador } from "./modelo";
import type { GenJson } from "@/lib/map/gatekeeper";

const ad = adaptadorDe("codigo");
const lics = (n: number) => Array.from({ length: n }, (_, i) => ({ titulo: `Lição ${i + 1}`, objetivo: `obj ${i + 1}` }));
const bom = () => ({
  titulo: "API de pagamentos",
  fases: [{ titulo: "x", licoes: lics(3) }, { titulo: "y", licoes: lics(2) }, { titulo: "z", licoes: lics(9) }, { titulo: "w", licoes: lics(2) }],
  partes: [{ nome: "app/", tipo: "pasta", fase: 2, filhos: [{ nome: "pix.ts", tipo: "arquivo" }] }, { nome: "x".repeat(300), tipo: "nave", fase: 7, filhos: [] }],
  tarefas: [{ titulo: "Webhook", descricao: "d", criterio: "c", tipoProva: "xyz", peso: 9, parte: "app/" }],
});

describe("normalizarEsqueleto", () => {
  it("fases fixas na ordem, lições cortadas em 6", () => {
    const e = normalizarEsqueleto(bom(), ad, "tema")!;
    expect(e.fases.map((f) => f.titulo)).toEqual(["Fundamento", "Prova de conceito", "Produto", "Final"]);
    expect(e.fases[2].licoes).toHaveLength(6);
  });
  it("todo estudo começa pela Introdução: entra na frente do Fundamento, ou sobe para o 1º lugar", () => {
    const e = normalizarEsqueleto(bom(), ad, "tema")!;
    expect(e.fases[0].licoes[0]!.titulo).toBe("Introdução: API de pagamentos");
    expect(e.fases[0].licoes).toHaveLength(4);
    const b = bom(); b.fases[0].licoes = [...lics(2), { titulo: "Introdução ao Pix", objetivo: "o" }];
    const f = normalizarEsqueleto(b, ad, "tema")!;
    expect(f.fases[0].licoes.map((l) => l.titulo)).toEqual(["Introdução ao Pix", "Lição 1", "Lição 2"]);
  });
  it("guarda a marca de lição-chave só quando é true de verdade", () => {
    const b = bom();
    b.fases[1].licoes = [{ titulo: "A", objetivo: "o", chave: true } as never, { titulo: "B", objetivo: "o", chave: "sim" } as never];
    const e = normalizarEsqueleto(b, ad, "tema")!;
    expect(e.fases[1].licoes).toEqual([{ titulo: "A", objetivo: "o", chave: true }, { titulo: "B", objetivo: "o" }]);
  });
  it("fase com 1 lição → null; menos de 4 fases → null", () => {
    const b = bom(); b.fases[1].licoes = lics(1);
    expect(normalizarEsqueleto(b, ad, "tema")).toBeNull();
    const c = bom(); c.fases = c.fases.slice(0, 3);
    expect(normalizarEsqueleto(c, ad, "tema")).toBeNull();
    expect(normalizarEsqueleto("lixo", ad, "tema")).toBeNull();
  });
  it("partes: tipo fora do adaptador vira o 1º, fase fora de 1–3 vira 1, nome cortado em 120", () => {
    const e = normalizarEsqueleto(bom(), ad, "tema")!;
    expect(e.partes[1]).toMatchObject({ tipo: "pasta", fase: 1 });
    expect(e.partes[1].nome).toHaveLength(120);
    expect(e.partes[0]).toEqual({ nome: "app/", tipo: "pasta", fase: 2, filhos: [{ nome: "pix.ts", tipo: "arquivo" }] });
  });
  it("tarefas: tipoProva inválido vira o 1º do adaptador, peso fora de 1–3 vira 1, e sempre UMA \"Entrega final\" peso 3", () => {
    const b = bom(); b.tarefas.push({ titulo: "Entrega final", descricao: "", criterio: "", tipoProva: "commit", peso: 1, parte: "" });
    const e = normalizarEsqueleto(b, ad, "tema")!;
    expect(e.tarefas[0]).toMatchObject({ titulo: "Webhook", tipoProva: "commit", peso: 1 });
    const finais = e.tarefas.filter((t) => t.titulo === "Entrega final");
    expect(finais).toHaveLength(1);
    expect(finais[0]).toMatchObject({ tipoProva: ad.provaFinal, peso: 3 });
  });
  it("título vazio vira o tema", () => {
    const b = bom(); b.titulo = "  ";
    expect(normalizarEsqueleto(b, ad, "Meu tema")!.titulo).toBe("Meu tema");
  });
  it("no máximo 12 partes × 8 filhos e 12 tarefas + a final", () => {
    const b = bom();
    b.partes = Array.from({ length: 20 }, (_, i) => ({ nome: `p${i}`, tipo: "pasta", fase: 1, filhos: Array.from({ length: 15 }, (_, j) => ({ nome: `f${j}`, tipo: "arquivo" })) }));
    b.tarefas = Array.from({ length: 20 }, (_, i) => ({ titulo: `t${i}`, descricao: "", criterio: "c", tipoProva: "link", peso: 2, parte: "" }));
    const e = normalizarEsqueleto(b, ad, "tema")!;
    expect(e.partes).toHaveLength(12);
    expect(e.partes[0].filhos).toHaveLength(8);
    expect(e.tarefas).toHaveLength(13);
  });
});

describe("gerarEsqueleto", () => {
  it("lixo duas vezes → ErroGerador('formato')", async () => {
    const gen = vi.fn(async () => ({ nada: 1 })) as unknown as GenJson;
    const e = (await gerarEsqueleto("tema", "codigo", { userId: "u", gen }).catch((x: unknown) => x)) as ErroGerador;
    expect(e).toBeInstanceOf(ErroGerador);
    expect(e.motivo).toBe("formato");
    expect(gen).toHaveBeenCalledTimes(2);
  });
  it("lixo e depois válido → esqueleto, com o prompt do adaptador no system", async () => {
    const gen = vi.fn().mockResolvedValueOnce({}).mockResolvedValueOnce(bom()) as unknown as GenJson;
    const e = await gerarEsqueleto("API de pagamentos", "codigo", { userId: "u", gen });
    expect(e.fases).toHaveLength(4);
    expect((gen as any).mock.calls[0][0]).toContain(ad.promptEsqueleto);
    expect((gen as any).mock.calls[0][1]).toContain("API de pagamentos");
  });
});
