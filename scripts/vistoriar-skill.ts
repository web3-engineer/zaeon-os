/** npx tsx scripts/vistoriar-skill.ts <pasta da skill> [--trava]
 *  Lê os arquivos de texto da pasta (sem rodar nada dela) e diz se a skill pode entrar: aprovada, com ressalvas ou recusada.
 *  Com --trava, imprime a trava (impressão digital do que foi conferido) para guardar junto da skill. Sai com 1 se for recusada. */
import { travar, vistoriar } from "../lib/agent/skillVistoria";
import { conferirFormato, lerPastaDaSkill } from "../lib/agent/skillPasta";

const pasta = process.argv[2];
if (!pasta || pasta.startsWith("--")) { console.error("Uso: npx tsx scripts/vistoriar-skill.ts <pasta da skill> [--trava]"); process.exit(2); }
const arquivos = lerPastaDaSkill(pasta), v = vistoriar(arquivos), formato = arquivos["SKILL.md"] === undefined ? ["A pasta não tem SKILL.md."] : conferirFormato(arquivos["SKILL.md"]);
console.log(`${Object.keys(arquivos).length} arquivos lidos. Veredito: ${v.veredito.replace("_", " ")}.`);
for (const a of v.achados) console.log(`  [${a.gravidade}] ${a.arquivo}:${a.linha}  ${a.porque}\n      ${a.trecho}`);
for (const f of formato) console.log(`  [formato] ${f}`);
if (process.argv.includes("--trava")) console.log(JSON.stringify(travar(pasta.split("/").filter(Boolean).pop() ?? "skill", pasta, v), null, 2));
process.exit(v.veredito === "recusada" ? 1 : 0);
