/**
 * O relatório do laboratório: junta os `<dir-do-tema>/<rotulo>/resultado.json` (main primeiro) num `relatorio.html`.
 *   npx tsx scripts/estudo-laboratorio/relatorio.mts .laboratorio/deep-learning
 */
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { relatorioHtml, totais, type ResultadoLab } from "../../lib/estudo/laboratorio/relatorio";

const dir = path.resolve(process.argv[2] ?? "");
const rotulos = (await readdir(dir, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name);
const rs: ResultadoLab[] = [];
for (const r of rotulos) {
  try { rs.push(JSON.parse(await readFile(path.join(dir, r, "resultado.json"), "utf8"))); } catch { /* rodada incompleta */ }
}
if (!rs.length) { console.error(`nenhum resultado.json em ${dir}`); process.exit(1); }
rs.sort((x, y) => (x.rotulo === "main" ? -1 : y.rotulo === "main" ? 1 : x.rotulo.localeCompare(y.rotulo)));
const saida = path.join(dir, "relatorio.html");
await writeFile(saida, relatorioHtml(rs));
for (const r of rs) { const t = totais(r); console.log(`${r.rotulo}: ${t.ok}/${t.total} lições, ${t.m.palavras} palavras, ${t.m.esquemas} esquemas, ${t.m.citacoes} citações, ${t.m.referencias} refs, ${t.m.exercicios} exercícios`); }
console.log(saida);
