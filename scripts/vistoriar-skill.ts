/** npx tsx scripts/vistoriar-skill.ts <pasta da skill> [--trava]
 *  Lê os arquivos de texto da pasta (sem rodar nada dela) e diz se a skill pode entrar: aprovada, com ressalvas ou recusada.
 *  Com --trava, imprime a trava (impressão digital do que foi conferido) para guardar junto da skill. Sai com 1 se for recusada. */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { travar, vistoriar } from "../lib/agent/skillVistoria";

const MAX_ARQUIVO = 400_000, MAX_ARQUIVOS = 400;
function ler(raiz: string): Record<string, string> {
  const out: Record<string, string> = {};
  const anda = (dir: string) => { for (const n of readdirSync(dir).sort()) {
    if (n === ".git" || n === "node_modules") continue;
    const p = join(dir, n), st = statSync(p);
    if (st.isDirectory()) anda(p);
    else if (st.isFile() && st.size <= MAX_ARQUIVO && Object.keys(out).length < MAX_ARQUIVOS) { const t = readFileSync(p, "utf8"); if (!t.includes("\u0000")) out[relative(raiz, p)] = t; }
  } };
  anda(raiz); return out;
}
const pasta = process.argv[2];
if (!pasta || pasta.startsWith("--")) { console.error("Uso: npx tsx scripts/vistoriar-skill.ts <pasta da skill> [--trava]"); process.exit(2); }
const arquivos = ler(pasta), v = vistoriar(arquivos);
console.log(`${Object.keys(arquivos).length} arquivos lidos. Veredito: ${v.veredito.replace("_", " ")}.`);
for (const a of v.achados) console.log(`  [${a.gravidade}] ${a.arquivo}:${a.linha}  ${a.porque}\n      ${a.trecho}`);
if (process.argv.includes("--trava")) console.log(JSON.stringify(travar(pasta.split("/").filter(Boolean).pop() ?? "skill", pasta, v), null, 2));
process.exit(v.veredito === "recusada" ? 1 : 0);
