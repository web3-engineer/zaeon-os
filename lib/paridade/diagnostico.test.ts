import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PILARES, caminhosCitados, conferirProvas, diagnosticar, diagnosticoEmMarkdown, indiceDeUso, type Repo } from "./diagnostico";

const repoDe = (arqs: Record<string, string>): Repo => ({ arquivos: Object.keys(arqs), ler: (p) => arqs[p] ?? "" });
const falso = repoDe({
  "lib/a/busca.ts": "export const x = 1;", "lib/a/busca.test.ts": "import { x } from './busca';",
  "lib/a/orfa.ts": "export const y = 2;", "lib/a/orfa.test.ts": "import { y } from './orfa';",
  "lib/b/usa.ts": "import { x } from '../a/busca';\nimport { z } from '@/lib/c/semTeste';", "lib/c/semTeste.ts": "export const z = 3;",
  "app/p/page.tsx": "import Usa from '@/lib/b/usa';", "docs/x.md": "texto",
});

describe("diagnóstico repetível da paridade", () => {
  it("acha os caminhos citados entre crases, sem repetir e sem pontuação grudada", () => {
    expect(caminhosCitados("veja `lib/a/busca` e `lib/a/busca`, mais `app/p/page.tsx`. Nada de `npm run x` nem de `outra/coisa`; pasta `lib/a/`.")).toEqual(["lib/a/busca", "app/p/page.tsx", "lib/a"]);
  });

  it("diz se existe, se tem teste ao lado e se alguém fora de teste usa (import relativo e com @/)", () => {
    const p = Object.fromEntries(conferirProvas(["lib/a/busca", "lib/a/orfa", "lib/c/semTeste", "lib/a", "app/p/page.tsx", "lib/nao/existe", "docs/x.md"], falso).map((x) => [x.citado, x]));
    expect(p["lib/a/busca"]).toMatchObject({ arquivo: "lib/a/busca.ts", temTeste: true, temQuemUse: true });
    expect(p["lib/a/orfa"]).toMatchObject({ temTeste: true, temQuemUse: false }); // só o teste a importa: não conta
    expect(p["lib/c/semTeste"]).toMatchObject({ temTeste: false, temQuemUse: true });
    expect(p["lib/a"]).toMatchObject({ pasta: true, temTeste: true, temQuemUse: null });
    expect(p["app/p/page.tsx"]).toMatchObject({ arquivo: "app/p/page.tsx", temTeste: null, temQuemUse: null }); // página é ponta
    expect(p["lib/nao/existe"].arquivo).toBeNull(); expect(p["docs/x.md"].arquivo).toBe("docs/x.md");
    expect([...indiceDeUso(falso).get("lib/a/busca")!]).toEqual(["lib/b/usa.ts"]);
  });

  it("pilar com arquivo ausente cai, e o relatório diz como repetir", () => {
    const d = diagnosticar({ plano: "`lib/a/busca` e `lib/sumiu`", repo: falso, commit: "abc1234", data: "2027-01-01" });
    expect(d.resumo).toMatchObject({ citados: 2, ausentes: ["lib/sumiu"], pilaresDePe: 0 });
    const md = diagnosticoEmMarkdown(d);
    expect(md).toContain("npx tsx scripts/paridade-diagnostico.ts --conferir"); expect(md).toContain("abc1234"); expect(md).toContain("| NÃO |"); expect(md).toContain("Não mede");
  });

  it("NO REPOSITÓRIO DE VERDADE: todo pilar está de pé e nenhum caminho citado no plano sumiu", () => {
    const arquivos = execFileSync("git", ["ls-files"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).split("\n").filter(Boolean);
    const ler = (p: string) => { try { return readFileSync(p, "utf8"); } catch { return ""; } };
    const d = diagnosticar({ plano: ler("docs/PLANO_PARIDADE.md"), repo: { arquivos, ler } });
    expect(d.pilares.filter((p) => !(p.existe && p.comTeste)).map((p) => p.id)).toEqual([]);
    expect(d.resumo.ausentes).toEqual([]); expect(d.resumo.citados).toBeGreaterThan(200); expect(d.resumo.pilares).toBe(PILARES.length);
    expect(new Set(PILARES.map((p) => p.id)).size).toBe(PILARES.length);
  }, 60_000);
});
