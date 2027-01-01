/**
 * scripts/paridade-diagnostico.ts — roda o diagnóstico repetível (lib/paridade/diagnostico) no repositório de verdade.
 *   npx tsx scripts/paridade-diagnostico.ts             escreve docs/DIAGNOSTICO_PARIDADE.md
 *   npx tsx scripts/paridade-diagnostico.ts --conferir  não escreve; sai com erro se um pilar cair ou um caminho citado sumir
 * Só lê arquivos do repositório (git ls-files). Não toca banco nem rede.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { diagnosticar, diagnosticoEmMarkdown, type Inventario } from "../lib/paridade/diagnostico";

const git = (...a: string[]) => execFileSync("git", a, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).trim();
async function inventario(): Promise<Inventario | null> {
  try {
    const { inventarioDoServidor } = await import("../lib/inventario/doServidor");
    const { fichas, resumo } = inventarioDoServidor();
    return { ferramentas: resumo.ferramentas, skills: resumo.skills, noAr: resumo.porEstado.chamavel, dependemDoServidor: resumo.porEstado.depende_do_servidor, desligadas: resumo.porEstado.desligada, presas: resumo.precisamDeAtencao, letrasDoCardapio: resumo.cardapio.letras, ...(fichas.length ? {} : {}) };
  } catch { return null; }
}
(async () => {
  const arquivos = git("ls-files").split("\n").filter(Boolean), cache = new Map<string, string>();
  const ler = (p: string) => { if (!cache.has(p)) { try { cache.set(p, readFileSync(p, "utf8")); } catch { cache.set(p, ""); } } return cache.get(p)!; };
  const d = diagnosticar({ plano: ler("docs/PLANO_PARIDADE.md"), repo: { arquivos, ler }, commit: git("rev-parse", "--short", "HEAD"), data: new Date().toISOString().slice(0, 10), inventario: await inventario() });
  const r = d.resumo, caidos = d.pilares.filter((p) => !(p.existe && p.comTeste)).map((p) => p.id);
  console.log(`pilares de pé ${r.pilaresDePe}/${r.pilares} · citados ${r.citados} · ausentes ${r.ausentes.length} · sem teste ${r.semTeste.length} · sem uso ${r.semUso.length}`);
  if (caidos.length) console.log("pilares caídos:", caidos.join(", "));
  if (r.ausentes.length) console.log("ausentes:", r.ausentes.join(", "));
  if (process.argv.includes("--conferir")) process.exit(caidos.length || r.ausentes.length ? 1 : 0);
  writeFileSync("docs/DIAGNOSTICO_PARIDADE.md", diagnosticoEmMarkdown(d));
  console.log("escrito docs/DIAGNOSTICO_PARIDADE.md");
  process.exit(0);
})();
