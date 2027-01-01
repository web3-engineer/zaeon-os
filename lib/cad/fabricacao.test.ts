import { describe, expect, it } from "vitest";
import { PROCESSOS, conferirCorte, conferirImpressao, processoPorId } from "./fabricacao";
import { chapaComFuros } from "./perfil2d";

const chapa = (furos: { x: number; y: number; diametro: number }[], o: { espessura?: number; largura?: number; altura?: number; material?: string } = {}) => chapaComFuros({ nome: "c", largura: o.largura ?? 120, altura: o.altura ?? 80, espessura: "espessura" in o ? o.espessura : 3, material: o.material ?? "aço", furos });
describe("conferência para o corte", () => {
  it("chapa boa: sem problema, com comprimento de corte, perfurações, área e peso", () => {
    const r = conferirCorte(chapa([{ x: 30, y: 40, diametro: 10 }, { x: 90, y: 40, diametro: 10 }]), processoPorId("laser"));
    expect(r.problemas).toEqual([]); expect(r.perfuracoes).toBe(3);
    expect(r.comprimentoDeCorte).toBeCloseTo(400 + 2 * Math.PI * 10, 6); expect(r.areaMm2).toBeCloseTo(9600 - 2 * Math.PI * 25, 6);
    expect(r.material).toBe("aço"); expect(r.massaG).toBeCloseTo(((9600 - 2 * Math.PI * 25) * 3 * 7.85) / 1000, 6);
  });
  it("canto arredondado entra na conta do perímetro e da área", () => {
    const r = conferirCorte(chapaComFuros({ nome: "c", largura: 100, altura: 50, raio: 10, espessura: 2, material: "alumínio" }), processoPorId("laser"));
    expect(r.comprimentoDeCorte).toBeCloseTo(300 - 80 + 2 * Math.PI * 10, 6); expect(r.areaMm2).toBeCloseTo(5000 - (4 - Math.PI) * 100, 6); expect(r.material).toBe("alumínio");
  });
  it("furo pequeno demais, parede fina entre furos, furos sobrepostos e chapa grossa demais viram problema dito em palavras", () => {
    const plasma = processoPorId("plasma");
    expect(conferirCorte(chapa([{ x: 60, y: 40, diametro: 3 }], { espessura: 6 }), plasma).problemas[0]).toMatch(/furo 1 tem 3 mm.*perto de 9 mm/);
    expect(conferirCorte(chapa([{ x: 40, y: 40, diametro: 10 }, { x: 52, y: 40, diametro: 10 }]), processoPorId("laser")).problemas[0]).toMatch(/Entre os cortes 1 e 2 sobram 2 mm.*mínimo de referência é 3 mm/);
    expect(conferirCorte(chapa([{ x: 40, y: 40, diametro: 10 }, { x: 45, y: 40, diametro: 10 }]), processoPorId("laser")).problemas[0]).toMatch(/se sobrepõem/);
    expect(conferirCorte(chapa([], { espessura: 30 }), processoPorId("laser")).problemas[0]).toMatch(/Laser corta até cerca de 20 mm/);
    expect(conferirCorte(chapa([], { largura: 4000, altura: 2000 }), processoPorId("laser")).problemas[0]).toMatch(/não cabe na mesa de referência/);
    expect(conferirCorte(chapa([], { largura: 1400, altura: 2900 }), processoPorId("laser")).problemas).toEqual([]);
  });
  it("avisos: rasgo largo no plasma e no jato; canto vivo na fresa; sem espessura não confere furo nem pesa", () => {
    expect(conferirCorte(chapa([]), processoPorId("plasma")).avisos[0]).toMatch(/rasgo de plasma tira cerca de 1,5 mm/); expect(conferirCorte(chapa([]), processoPorId("laser")).avisos).toEqual([]);
    const comRasgo = { ...chapa([]), cortes: [{ tipo: "retangulo" as const, x: 40, y: 30, largura: 30, altura: 10 }] };
    expect(conferirCorte(comRasgo, processoPorId("fresa")).avisos[0]).toMatch(/canto interno vivo.*1,5 mm/);
    const s = conferirCorte(chapa([{ x: 60, y: 40, diametro: 1 }], { espessura: undefined }), processoPorId("laser"));
    expect(s.avisos[0]).toMatch(/Sem a espessura/); expect(s.massaG).toBeUndefined();
    expect(conferirCorte(chapa([{ x: 500, y: 40, diametro: 10 }]), processoPorId("laser")).problemas[0]).toMatch(/sai da chapa/);
    expect(processoPorId("x").id).toBe("laser"); expect(PROCESSOS.length).toBe(4);
  });
});
describe("conferência para a impressão 3D", () => {
  it("peso, filamento e custo são o teto da peça maciça", () => {
    const r = conferirImpressao({ volumeMm3: 10000, tamanho: [40, 40, 20], filamento: "pla", precoPorKg: 120 });
    expect(r.problemas).toEqual([]); expect(r.massaMaxG).toBeCloseTo(12.4, 6); expect(r.filamentoMaxM).toBeCloseTo(10000 / (Math.PI * 0.875 ** 2) / 1000, 6); expect(r.custoMax).toBeCloseTo(1.488, 6);
    expect(conferirImpressao({ volumeMm3: 10000, tamanho: [40, 40, 20], filamento: "abs" }).massaMaxG).toBeCloseTo(10.4, 6); expect(conferirImpressao({ volumeMm3: 1, tamanho: [1, 1, 1] }).custoMax).toBeUndefined();
  });
  it("não cabe vira problema; cabe deitada vira aviso; medida muito fina avisa; entradas ruins não quebram", () => {
    expect(conferirImpressao({ volumeMm3: 1e6, tamanho: [300, 100, 50] }).problemas[0]).toMatch(/não cabe na impressora de 220 × 220 × 250 mm/);
    const deitada = conferirImpressao({ volumeMm3: 1e5, tamanho: [240, 50, 50] }); expect(deitada.problemas).toEqual([]); expect(deitada.avisos[0]).toMatch(/deitar a peça/);
    expect(conferirImpressao({ volumeMm3: 100, tamanho: [50, 50, 1] }).avisos[0]).toMatch(/menor que 1,2 mm/);
    expect(conferirImpressao({ volumeMm3: Number.NaN, tamanho: [0, 1, 1] }).problemas[0]).toMatch(/não tem volume/);
    expect(conferirImpressao({ volumeMm3: 10, tamanho: [1, 1, 1], mesa: [0, 220, 250] }).problemas[0]).toMatch(/tamanho da mesa/);
    expect(conferirImpressao({ volumeMm3: 1000, tamanho: [10, 10, 10], filamento: "nao-existe" }).massaMaxG).toBeCloseTo(1.24, 6);
  });
});
