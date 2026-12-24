/** A peça 3D da lição, contra o atlas DE VERDADE (public/models/atlas.json): o que baixa, o que mostra, como se chama. */
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import type { Atlas } from "./atlas";
import { afastar, criarCofre, pedacosDasPecas } from "./pedacos";
import { grupoDaPeca, nomeDaPeca } from "./nomesDasPecas";
import { CRANIO } from "./recorte";
import { gruposDePecas, pecasParaMostrar } from "@/components/estudo/Peca3D";
import { eh3D } from "@/lib/estudo/tipos";
import { ESTUDO_EXEMPLO } from "@/lib/estudo/exemplo";

const atlas = JSON.parse(readFileSync("public/models/atlas.json", "utf8")) as Atlas;
const mostrar = (id: string) => { const r = pecasParaMostrar(atlas, { conceito: { id, nome: "x" } } as never); if (!r.ok) throw new Error(r.motivo); return r.ids; };
const nomes = (ids: string[]) => atlas.parts.filter((p) => ids.includes(p.id));

describe("a peça da lição", () => {
  it("o crânio: 22 ossos e os dentes, sem olhos nem hioide; baixa menos da metade do atlas", () => {
    const ids = mostrar(CRANIO), partes = nomes(ids);
    const dentes = partes.filter((p) => grupoDaPeca(p.name) === "Dentes");
    expect(partes.length - dentes.length).toBe(22);
    expect(dentes.length).toBe(28);
    expect(partes.some((p) => /eye|hyoid/i.test(p.name))).toBe(false);
    expect(pedacosDasPecas(atlas.parts, ids).length).toBeLessThan(atlas.chunks.length / 2);
  });
  it("estrutura que não existe no atlas: diz que não dá, nunca mostra o corpo inteiro", () => {
    expect(pecasParaMostrar(atlas, { conceito: { id: "FMA0", nome: "x" } } as never).ok).toBe(false);
  });
  it("toda peça 3D do estudo de exemplo abre, e as partes têm nome em português", () => {
    const dados = ESTUDO_EXEMPLO.arquivos.filter(eh3D).map((a) => JSON.parse(a.conteudo ?? "{}"));
    expect(dados.length).toBeGreaterThanOrEqual(5);
    for (const d of dados) {
      const r = pecasParaMostrar(atlas, d);
      expect(r.ok, d.conceito?.nome).toBe(true);
      if (r.ok) for (const p of nomes(r.ids)) expect(nomeDaPeca(p.name), p.name).not.toMatch(/\b(left|right|bone|muscle|vertebra|of|the|lobe|gyrus|tooth)\b/i);
    }
  });
  it("os dois lados do mesmo osso viram uma linha na lista", () => {
    const g = gruposDePecas(nomes(mostrar(CRANIO)));
    expect(g.find((x) => x.nome === "Osso parietal")?.ids).toHaveLength(2);
  });
});

describe("pedaços e cofre", () => {
  it("só os pedaços das peças pedidas, sem repetir e em ordem", () => {
    expect(pedacosDasPecas([{ id: "a", chunk: 3 }, { id: "b", chunk: 1 }, { id: "c", chunk: 3 }, { id: "d", chunk: 2 }], ["a", "b", "c"])).toEqual([1, 3]);
  });
  it("o cofre não busca duas vezes, solta o mais antigo e não guarda falha", async () => {
    const c = criarCofre<number>(2), busca = vi.fn(async () => 1);
    await c("a", busca); await c("a", busca); expect(busca).toHaveBeenCalledTimes(1);
    await c("b", busca); await c("a", busca); await c("c", busca); // sai o b, o usado há mais tempo
    await c("a", busca); expect(busca).toHaveBeenCalledTimes(3);
    await c("b", busca); expect(busca).toHaveBeenCalledTimes(4);
    await expect(c("x", async () => { throw new Error("rede"); })).rejects.toThrow("rede");
    expect(await c("x", async () => 7)).toBe(7);
  });
  it("separar: junto em 0, para longe do centro em 1", () => {
    expect(afastar([1, 2, 3], [0, 2, 0], 0)).toEqual([0, 0, 0]);
    const [x, y, z] = afastar([1, 2, 3], [0, 2, 0], 1);
    expect(x).toBeGreaterThan(0); expect(y).toBe(0); expect(z).toBeGreaterThan(x);
  });
});
