import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** todo link do rodapé precisa de rótulo em TODAS as línguas: sem ele o link aparece vazio (o rodapé usa defaultValue ""). */
const raiz = process.cwd(), fonte = readFileSync(join(raiz, "components/main/footer.tsx"), "utf8");
const rotulos = [...fonte.matchAll(/\{ label: "([a-z_0-9]+)", href: "([^"]+)"/g)].map((m) => ({ label: m[1]!, href: m[2]! }));
const linguas = readdirSync(join(raiz, "public/locales")).filter((l) => !l.startsWith("."));

describe("rodapé do site", () => {
  it("tem a entrada da Bancada de engenharia", () => {
    expect(rotulos).toContainEqual({ label: "bancada_engenharia", href: "/engenharia" });
  });
  it("cada link tem rótulo preenchido em todas as línguas", () => {
    expect(rotulos.length).toBeGreaterThan(10); expect(linguas.length).toBeGreaterThanOrEqual(7);
    const faltas: string[] = [];
    for (const l of linguas) {
      const t = JSON.parse(readFileSync(join(raiz, "public/locales", l, "common.json"), "utf8")) as { landing?: { interface?: Record<string, unknown> } };
      for (const r of rotulos) { const v = t.landing?.interface?.[r.label]; if (typeof v !== "string" || !v.trim()) faltas.push(`${l}:${r.label}`); }
    }
    expect(faltas).toEqual([]);
  });
});
