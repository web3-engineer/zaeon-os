import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { nomeDoCaminho, purlNpm, resumoDoIntegrity, resumoDoSbom, sbomDoLock, type Lock, type Sbom } from "./sbom";

const LOCK: Lock = { name: "app", version: "1.2.3", lockfileVersion: 3, packages: {
  "": { name: "app", version: "1.2.3" },
  "node_modules/left": { version: "1.0.0", resolved: "https://registry.npmjs.org/left/-/left-1.0.0.tgz", integrity: "sha512-AAEC", license: "MIT" },
  "node_modules/@escopo/pacote": { version: "2.0.0", integrity: "sha512-/w==", license: "(MIT OR Apache-2.0)" },
  "node_modules/so-dev": { version: "0.1.0", dev: true, license: "ISC", integrity: "sha1-AQ==" },
  "node_modules/a/node_modules/left": { version: "1.0.0", dev: true, license: "MIT" },
  "node_modules/sem-nada": { version: "3.0.0", resolved: "git+ssh://git@exemplo.com/x.git" },
  "node_modules/elo": { link: true }, "packages/local": { version: "0.0.1" },
} };
describe("SBOM a partir do lock", () => {
  it("converte o resumo do lock para hexadecimal, tira o nome do caminho e monta o purl com escopo", () => {
    expect(resumoDoIntegrity("sha512-AAEC")).toEqual({ alg: "SHA-512", content: "000102" }); expect(resumoDoIntegrity("md5-AAEC")).toBeNull(); expect(resumoDoIntegrity("sha512-@@")).toBeNull(); expect(resumoDoIntegrity(undefined)).toBeNull();
    expect([nomeDoCaminho("node_modules/a/node_modules/@b/c"), nomeDoCaminho("packages/local")]).toEqual(["@b/c", ""]); expect(purlNpm("@b/c", "1.0.0")).toBe("pkg:npm/%40b/c@1.0.0");
  });
  it("um componente por pacote e versão, com licença, resumo, origem e escopo; link e pasta local ficam de fora", () => {
    const s = sbomDoLock(LOCK, { quando: "2026-12-31T00:00:00.000Z" }) as Sbom;
    expect([s.bomFormat, s.specVersion, s.metadata.component["bom-ref"], s.metadata.timestamp]).toEqual(["CycloneDX", "1.5", "pkg:npm/app@1.2.3", "2026-12-31T00:00:00.000Z"]);
    expect(s.components.map((c) => `${c.purl}:${c.scope}`)).toEqual(["pkg:npm/%40escopo/pacote@2.0.0:required", "pkg:npm/left@1.0.0:required", "pkg:npm/sem-nada@3.0.0:required", "pkg:npm/so-dev@0.1.0:optional"]);
    expect(s.components[0]).toMatchObject({ group: "@escopo", name: "pacote", licenses: [{ expression: "(MIT OR Apache-2.0)" }], hashes: [{ alg: "SHA-512", content: "ff" }] });
    expect(s.components[1]).toMatchObject({ name: "left", licenses: [{ license: { id: "MIT" } }], hashes: [{ alg: "SHA-512", content: "000102" }], externalReferences: [{ type: "distribution", url: "https://registry.npmjs.org/left/-/left-1.0.0.tgz" }] });
    expect(s.components[2].licenses).toBeUndefined(); expect(s.components[2].externalReferences).toBeUndefined(); expect(s.components[3].hashes).toEqual([{ alg: "SHA-1", content: "01" }]);
    expect(resumoDoSbom(s)).toEqual({ total: 4, producao: 3, desenvolvimento: 1, semLicenca: ["sem-nada@3.0.0"], semResumo: ["sem-nada@3.0.0"], licencas: [["(MIT OR Apache-2.0)", 1], ["ISC", 1], ["MIT", 1]] });
    expect((sbomDoLock(LOCK, { quando: "x", soProducao: true }) as Sbom).components).toHaveLength(3);
  });
  it("recusa o que não é um lock recente", () => {
    expect(sbomDoLock({ lockfileVersion: 1, packages: {} })).toEqual({ erro: "preciso de um package-lock.json na versão 2 ou 3" }); expect(sbomDoLock({} as Lock)).toHaveProperty("erro");
  });
  it("o lock de verdade do projeto vira um SBOM com resumo em todo pacote e referências únicas", () => {
    const s = sbomDoLock(JSON.parse(readFileSync(join(process.cwd(), "package-lock.json"), "utf8")) as Lock, { quando: "2026-12-31T00:00:00.000Z" }) as Sbom, r = resumoDoSbom(s);
    expect(r.total).toBeGreaterThan(1000); expect(r.semResumo).toEqual([]); expect(new Set(s.components.map((c) => c["bom-ref"])).size).toBe(r.total); expect(r.producao + r.desenvolvimento).toBe(r.total);
    expect(s.components.every((c) => !c.hashes || /^[0-9a-f]{128}$/.test(c.hashes[0].content) || c.hashes[0].alg !== "SHA-512")).toBe(true);
  });
});
