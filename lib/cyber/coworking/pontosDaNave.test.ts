import { describe, expect, it } from "vitest";
import { FATIAS_COWORKING } from "./flags";
import { CONSELHO_NA_NAVE, ZAEON_NO_CENTRO, pontoPerto, pontosDaNave } from "./pontosDaNave";
import { SKINS_MINI, noCascoMini } from "@/lib/cyber/naveMini";
import { resolverNaMini } from "@/lib/cyber/minhaNave";

describe("pontos de interação da nave", () => {
  it("sem fatia ligada, nenhum ponto", () => {
    for (const skin of SKINS_MINI) expect(pontosDaNave(skin, [])).toEqual([]);
  });
  it("cada ponto só aparece com a fatia dele", () => {
    for (const skin of SKINS_MINI) for (const p of pontosDaNave(skin, FATIAS_COWORKING)) {
      expect(pontosDaNave(skin, [p.fatia]).map((q) => q.id)).toContain(p.id);
      expect(pontosDaNave(skin, FATIAS_COWORKING.filter((f) => f !== p.fatia)).map((q) => q.id)).not.toContain(p.id);
    }
  });
  it("o Conselho não aparece dentro da nave, nem com a fatia dele ligada (o que ele faz por trás segue)", () => {
    expect(CONSELHO_NA_NAVE).toBe(false);
    for (const skin of SKINS_MINI) expect(pontosDaNave(skin, FATIAS_COWORKING).map((p) => p.id)).not.toContain("conselho");
  });
  it("todo ponto fica dentro do casco, em lugar onde dá pra ficar de pé (fora dos móveis)", () => {
    for (const skin of SKINS_MINI) for (const p of pontosDaNave(skin, FATIAS_COWORKING)) {
      expect(noCascoMini(p.x, p.z, 0.6), `${skin}/${p.id} no casco`).toBe(true);
      const livre = resolverNaMini({ x: p.x, z: p.z }, skin);
      expect(Math.hypot(livre.x - p.x, livre.z - p.z), `${skin}/${p.id} livre`).toBeLessThan(0.05);
    }
  });
  it("nenhum ponto cai em cima da conversa com a Zaeon nem de outro ponto", () => {
    for (const skin of SKINS_MINI) {
      const ps = pontosDaNave(skin, FATIAS_COWORKING);
      for (const p of ps) expect(Math.hypot(p.x - ZAEON_NO_CENTRO.x, p.z - ZAEON_NO_CENTRO.z), `${skin}/${p.id}`).toBeGreaterThan(ZAEON_NO_CENTRO.r + p.r);
      for (const a of ps) for (const b of ps) if (a.id < b.id) expect(Math.hypot(a.x - b.x, a.z - b.z), `${a.id}×${b.id}`).toBeGreaterThan(a.r + b.r);
      expect(new Set(ps.map((p) => p.id)).size).toBe(ps.length);
    }
  });
  it("pontoPerto: dentro do raio acha, fora não; entre dois, o mais perto", () => {
    const ps = pontosDaNave("tron", FATIAS_COWORKING), s = ps.find((p) => p.id === "skins")!;
    expect(pontoPerto({ x: s.x, z: s.z }, ps)?.id).toBe("skins");
    expect(pontoPerto({ x: s.x, z: s.z - s.r - 0.1 }, ps)).toBeNull();
    const a = { ...s, x: 0, z: 0, r: 5 }, b = { ...s, x: 3, z: 0, r: 5 };
    expect(pontoPerto({ x: 2.4, z: 0 }, [a, b])).toBe(b);
  });
});
