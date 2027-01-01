import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { pacotesDeTelemetria, rastreadoresNoTexto } from "./semTelemetria";

const RAIZ = process.cwd();
function arquivos(dir: string, out: string[] = []): string[] {
  let nomes: string[] = []; try { nomes = readdirSync(dir); } catch { return out; }
  for (const n of nomes) {
    if (n === "node_modules" || n.startsWith(".")) continue;
    const p = join(dir, n), s = statSync(p);
    if (s.isDirectory()) arquivos(p, out); else if (/\.(tsx?|jsx?|mjs|html|css)$/.test(n) && !/\.test\.[tj]sx?$/.test(n) && s.size < 2_000_000) out.push(p);
  }
  return out;
}
describe("sem telemetria de terceiros", () => {
  it("a regra reconhece pacote e script de telemetria, e não confunde com o resto", () => {
    expect(pacotesDeTelemetria(["next", "react", "@sentry/nextjs", "posthog-js", "@vercel/analytics", "@vercel/functions", "mermaid", "react-ga4"])).toEqual(["@sentry/nextjs", "@vercel/analytics", "posthog-js", "react-ga4"]);
    const html = ["<p>oi</p>", '<script src="https://www.googletagmanager.com/gtag/js?id=G-X"></script>', 'gtag("config", "G-X")', "const marcas = { posthog: 1, sentry: 2 }", 'fbq("track", "PageView")', "https://fonts.googleapis.com/css2?family=X"].join("\n");
    expect(rastreadoresNoTexto(html).map((a) => a.linha)).toEqual([2, 3, 5]);
  });
  it("o package.json de verdade não instala nenhum pacote de telemetria", () => {
    const pkg = JSON.parse(readFileSync(join(RAIZ, "package.json"), "utf8")) as Record<string, Record<string, string> | undefined>;
    const nomes = [...Object.keys(pkg.dependencies ?? {}), ...Object.keys(pkg.devDependencies ?? {}), ...Object.keys(pkg.optionalDependencies ?? {})];
    expect(nomes.length).toBeGreaterThan(20); expect(pacotesDeTelemetria(nomes)).toEqual([]);
  });
  it("nenhum arquivo do site carrega ou chama um serviço de telemetria", () => {
    const lista = ["app", "components", "lib", "src", "public"].flatMap((d) => arquivos(join(RAIZ, d))).filter((p) => !p.endsWith(join("lib", "privacidade", "semTelemetria.ts")));
    expect(lista.length).toBeGreaterThan(500);
    const achados = lista.flatMap((p) => rastreadoresNoTexto(readFileSync(p, "utf8")).map((a) => `${p.slice(RAIZ.length + 1)}:${a.linha} ${a.trecho}`));
    expect(achados).toEqual([]);
  }, 60_000);
});
