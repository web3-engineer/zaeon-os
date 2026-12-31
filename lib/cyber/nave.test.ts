import { existsSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("nave — todo arquivo que a página do jogo pede existe em public/nave, e nada aponta para `build/` (está no .gitignore)", () => {
  const html = readFileSync("public/nave/index.html", "utf8"), arquivos = html.match(/jogo\/[^"]+/g) ?? [];
  expect(arquivos.length).toBeGreaterThanOrEqual(4); expect(new Set(arquivos).size).toBe(arquivos.length); expect(html).not.toMatch(/build\//i);
  for (const a of arquivos) expect(existsSync(`public/nave/${a}`), a).toBe(true);
});
