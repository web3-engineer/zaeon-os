import { describe, expect, it } from "vitest";
import { COMANDO, ehTeste, lerArquivos, mapaDoCodigo, mapaEmTexto } from "./mapaDoCodigo";

const LISTA = ["README.md", "package.json", "lib/chat/a.ts", "lib/chat/a.test.ts", "lib/chat/b.ts", ...Array.from({ length: 6 }, (_, i) => `lib/cad/p${i}.ts`), ...Array.from({ length: 5 }, (_, i) => `components/tela/T${i}.tsx`), "components/tela/T0.test.tsx", ...Array.from({ length: 5 }, (_, i) => `scripts/s${i}.py`), "docs/PLANO.md", "tests/e2e/fluxo.py", "public/logo.svg"].join("\n");
describe("mapa do código", () => {
  it("reconhece arquivo de teste pelo nome e pela pasta", () => {
    for (const c of ["a.test.ts", "x/b.spec.tsx", "tests/c.py", "pkg/__tests__/d.js", "e2e/f.ts", "test_g.py", "h_test.go", "src/test/I.java"]) expect(ehTeste(c)).toBe(true);
    for (const c of ["lib/testemunha.ts", "contest/a.ts", "latest.ts", "src/atestado.py"]) expect(ehTeste(c)).toBe(false);
  });
  it("lê a lista: tira repetidos, caminhos de fora e linhas que não são caminho", () => {
    expect(lerArquivos('a.ts\n./b.ts\n"c d.ts"\na.ts\n/etc/passwd\n../fora.ts\n M  status.ts\n\nlinha   com   espaços\n')).toEqual({ caminhos: ["a.ts", "b.ts", "c d.ts"], cortado: false });
    expect(lerArquivos("")).toEqual({ caminhos: [], cortado: false }); expect(lerArquivos(undefined as never).caminhos).toEqual([]); expect(COMANDO).toBe("git ls-files");
  });
  it("conta por pasta e subpasta, linguagens, testes e pastas de código sem teste", () => {
    const m = mapaDoCodigo(LISTA);
    expect(m.arquivos).toBe(25); expect(m.soltos).toBe(2); expect(m.cortado).toBe(false);
    expect(m.pastas.map((p) => [p.caminho, p.arquivos, p.testes])).toEqual([["lib", 9, 1], ["components", 6, 1], ["scripts", 5, 0], ["docs", 1, 0], ["public", 1, 0], ["tests", 1, 1]]);
    expect(m.pastas[0].subpastas.map((p) => [p.caminho, p.arquivos, p.testes])).toEqual([["lib/cad", 6, 0], ["lib/chat", 3, 1]]);
    expect(m.linguagens.slice(0, 3)).toEqual([["TypeScript", 9], ["Python", 6], ["TypeScript (telas)", 6]]);
    expect(m.semTeste).toEqual(["lib/cad", "scripts"]);
    expect(mapaDoCodigo(LISTA, { maxPastas: 2, maxSub: 1 }).pastas.map((p) => p.subpastas.length)).toEqual([1, 1]);
  });
  it("o texto sai pronto para a documentação, com caminhos como código", () => {
    const t = mapaEmTexto(mapaDoCodigo(LISTA), { agora: new Date("2026-12-31T12:00:00Z") });
    expect(t.startsWith("## Mapa do código\n\nGerado em 2026-12-31 a partir de 25 arquivos sob controle de versão. Vem só dos nomes")).toBe(true);
    expect(t).toContain("- `lib/`: 9 arquivos, 1 de teste\n  - `lib/cad/`: 6\n  - `lib/chat/`: 3 (1 de teste)"); expect(t).toContain("- Na raiz: 2 arquivos"); expect(t).toContain("### Pastas de código sem nenhum teste\n\nPelo nome dos arquivos. Antes de mexer nelas, confira à mão.\n\n- `lib/cad/`\n- `scripts/`");
    expect(mapaEmTexto(mapaDoCodigo(""))).toBe(""); expect(mapaEmTexto(mapaDoCodigo("pasta/`# x`/a.ts")).split("\n").filter((l) => l.startsWith("#")).every((l) => /^#{2,3} (Mapa|Linguagens|Pastas)/.test(l))).toBe(true);
  });
});
