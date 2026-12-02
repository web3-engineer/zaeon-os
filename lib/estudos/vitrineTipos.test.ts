import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { NOME_TIPO } from "./vitrineTipos";
import { NOME_TIPO as NOME_TIPO_REEXPORTADO } from "./vitrine";

const ler = (caminho: string) => readFileSync(caminho, "utf8");

describe("lib/estudos/vitrineTipos — módulo leve sem apostilas", () => {
  it("não tem imports de runtime (só import type) e não referencia catálogos nem apostilas", () => {
    const fonte = ler("lib/estudos/vitrineTipos.ts");
    const imports = [...fonte.matchAll(/^\s*import\s+([^\r\n]+)/gm)].map((m) => m[1]!);
    expect(imports.length).toBeGreaterThan(0);
    for (const linha of imports) {
      expect(linha.startsWith("type "), `import de runtime inesperado: ${linha}`).toBe(true);
      expect(linha).not.toMatch(/vitrineExemplos|cadernosEstudo|\.\/cadernos|catalogoIniciantes|catalogoAvancado|orquestra\/catalogo|\/vitrine["']/);
    }
  });

  it("CartaVitrine e ConhecimentoShowcase importam de vitrineTipos e não de vitrine", () => {
    for (const arquivo of ["components/estudos/CartaVitrine.tsx", "components/main/ConhecimentoShowcase.tsx"]) {
      const fonte = ler(arquivo);
      expect(fonte, arquivo).toMatch(/from\s+["']@\/lib\/estudos\/vitrineTipos["']/);
      expect(fonte, arquivo).not.toMatch(/from\s+["']@\/lib\/estudos\/vitrine["']/);
    }
  });

  it("vitrine.ts continua reexportando o mesmo NOME_TIPO para compatibilidade", () => {
    expect(NOME_TIPO_REEXPORTADO).toBe(NOME_TIPO);
    expect(NOME_TIPO.curso).toBe("Curso");
    expect(NOME_TIPO.pesquisa).toBe("Pesquisa");
  });
});
