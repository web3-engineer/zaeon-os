import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FATIAS_COWORKING, fatiaLigada, fatiasDe } from "./flags";

describe("chaves do coworking vivo", () => {
  it("vazio, ausente ou lixo: nada ligado", () => {
    for (const v of [undefined, null, "", "  ", "1", "true", "on", "tudo", ","]) {
      expect(fatiasDe(v)).toEqual([]);
      for (const f of FATIAS_COWORKING) expect(fatiaLigada(f, v)).toBe(false);
    }
  });
  it("liga só as palavras da lista", () => {
    expect(fatiaLigada("voz", "voz")).toBe(true);
    expect(fatiaLigada("skins", "voz")).toBe(false);
    expect(fatiasDe("skins,voz")).toEqual(["voz", "skins"]);   // (na ordem das fatias, não na da lista)
  });
  it("tolera espaço, caixa, repetida e palavra desconhecida", () => {
    expect(fatiasDe(" Voz , SKINS,voz, naoexiste ,,")).toEqual(["voz", "skins"]);
  });
  it("uma palavra não liga outra que a contém", () => {
    expect(fatiaLigada("voz", "vozes")).toBe(false);
    expect(fatiaLigada("vivo", "vivos,ao-vivo")).toBe(false);
  });
  it("sem o segundo argumento lê NEXT_PUBLIC_COWORKING", () => {
    const antes = process.env.NEXT_PUBLIC_COWORKING;
    try {
      process.env.NEXT_PUBLIC_COWORKING = "telas";
      expect(fatiaLigada("telas")).toBe(true);
      expect(fatiaLigada("voz")).toBe(false);
      delete process.env.NEXT_PUBLIC_COWORKING;
      expect(fatiaLigada("telas")).toBe(false);
    } finally { if (antes === undefined) delete process.env.NEXT_PUBLIC_COWORKING; else process.env.NEXT_PUBLIC_COWORKING = antes; }
  });
});

describe("a fiação da variável (build do Next)", () => {
  const ler = (arq: string) => readFileSync(arq, "utf8");
  it("deploy.yml: Variable → env do passo, lista do SSH e o laço que exporta", () => {
    const y = ler(".github/workflows/deploy.yml");
    expect(y).toContain("NEXT_PUBLIC_COWORKING: ${{ vars.NEXT_PUBLIC_COWORKING || '' }}");
    expect(y).toMatch(/envs: [^\n]*,NEXT_PUBLIC_COWORKING[,\n]/);
    expect(y).toMatch(/for k in [^\n]* NEXT_PUBLIC_COWORKING[ ;]/);
  });
  it("compose e Dockerfile: build-arg que nasce vazio (desligado)", () => {
    expect(ler("docker-compose.beta.yml")).toContain("NEXT_PUBLIC_COWORKING: ${NEXT_PUBLIC_COWORKING:-}");
    const d = ler("Dockerfile");
    expect(d).toContain('ARG NEXT_PUBLIC_COWORKING=""');
    expect(d).toContain("NEXT_PUBLIC_COWORKING=$NEXT_PUBLIC_COWORKING");
  });
});
