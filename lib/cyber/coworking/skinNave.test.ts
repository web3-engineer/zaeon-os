import { describe, expect, it } from "vitest";
import { CARTOES_SKIN, CHAVE_SKIN_NAVE, guardarSkinLocal, lerSkinLocal, plantaDaSkin, podeTrocarSkin, skinEfetiva } from "./skinNave";
import { NAVE_MINI, SKINS_MINI, SKIN_MINI_PADRAO, moveisDaMini } from "@/lib/cyber/naveMini";

const guarda = (ini: Record<string, string> = {}) => { const d = { ...ini }; return { getItem: (k: string) => d[k] ?? null, setItem: (k: string, v: string) => { d[k] = v; }, d }; };

describe("a skin que vale", () => {
  it("prioridade: endereço → sala → aparelho → padrão", () => {
    expect(skinEfetiva({})).toBe(SKIN_MINI_PADRAO);
    expect(skinEfetiva({ local: "agradavel" })).toBe("agradavel");
    expect(skinEfetiva({ sala: "tron", local: "agradavel" })).toBe("tron");
    expect(skinEfetiva({ url: "agradavel", sala: "tron", local: "tron" })).toBe("agradavel");
  });
  it("valor que não é skin é ignorado", () => {
    expect(skinEfetiva({ url: "rosa", sala: 3, local: "agradavel" })).toBe("agradavel");
    expect(skinEfetiva({ url: null, sala: undefined, local: "" })).toBe(SKIN_MINI_PADRAO);
  });
  it("guarda e lê do aparelho; lixo e armazenamento quebrado não derrubam", () => {
    const g = guarda();
    expect(lerSkinLocal(g)).toBeNull();
    guardarSkinLocal(g, "agradavel");
    expect(g.d[CHAVE_SKIN_NAVE]).toBe("agradavel");
    expect(lerSkinLocal(g)).toBe("agradavel");
    expect(lerSkinLocal(guarda({ [CHAVE_SKIN_NAVE]: "outra" }))).toBeNull();
    const quebrado = { getItem: () => { throw new Error("bloqueado"); }, setItem: () => { throw new Error("bloqueado"); } };
    expect(lerSkinLocal(quebrado)).toBeNull();
    expect(() => guardarSkinLocal(quebrado, "tron")).not.toThrow();
    expect(lerSkinLocal(null)).toBeNull();
  });
});

describe("quem troca", () => {
  it("sozinho sempre; numa sala só o dono", () => {
    expect(podeTrocarSkin({ temSala: false, donoDaSala: false })).toBe(true);
    expect(podeTrocarSkin({ temSala: true, donoDaSala: true })).toBe(true);
    expect(podeTrocarSkin({ temSala: true, donoDaSala: false })).toBe(false);
  });
});

describe("a tela de skins", () => {
  it("um cartão por skin, com nome e resumo", () => {
    expect(CARTOES_SKIN.map((c) => c.id).sort()).toEqual([...SKINS_MINI].sort());
    for (const c of CARTOES_SKIN) { expect(c.nome.length).toBeGreaterThan(2); expect(c.resumo.length).toBeGreaterThan(10); }
  });
  it("a planta cabe na caixa, tem todos os móveis e as skins são diferentes", () => {
    for (const skin of SKINS_MINI) {
      const p = plantaDaSkin(skin), [x, y, w, h] = p.caixa;
      expect(p.moveis).toHaveLength(moveisDaMini(skin).length);
      for (const m of p.moveis) { expect(m.x).toBeGreaterThanOrEqual(x); expect(m.y).toBeGreaterThanOrEqual(y); expect(m.x + m.w).toBeLessThanOrEqual(x + w); expect(m.y + m.h).toBeLessThanOrEqual(y + h); expect(m.w).toBeGreaterThan(0); expect(m.h).toBeGreaterThan(0); }
      expect(p.casco.split(" ").length).toBeGreaterThan(40);
      expect(p.moveis.some((m) => m.destaque)).toBe(true);
    }
    expect(JSON.stringify(plantaDaSkin("tron").moveis)).not.toBe(JSON.stringify(plantaDaSkin("agradavel").moveis));
  });
  it("a proa fica pra cima: o painel da cabine (z grande) tem y pequeno", () => {
    const p = plantaDaSkin("tron"), painel = moveisDaMini("tron").findIndex((m) => m.tipo === "painel");
    expect(p.moveis[painel]!.y).toBeLessThan(-NAVE_MINI.b / 2);
  });
});
