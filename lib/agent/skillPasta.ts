/** LER UMA PASTA DE SKILL (só Node): os arquivos de texto da pasta, sem rodar nada dela, e a conferência do formato do SKILL.md.
 *  Usado pelo comando `scripts/vistoriar-skill.ts` e pelo teste que vistoria todas as skills do repositório. */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

export const MAX_ARQUIVO = 400_000, MAX_ARQUIVOS = 400;
export function lerPastaDaSkill(raiz: string): Record<string, string> {
  const out: Record<string, string> = {};
  const anda = (dir: string) => { for (const n of readdirSync(dir).sort()) {
    if (n === ".git" || n === "node_modules") continue;
    const p = join(dir, n), st = statSync(p);
    if (st.isDirectory()) anda(p);
    else if (st.isFile() && st.size <= MAX_ARQUIVO && Object.keys(out).length < MAX_ARQUIVOS) { const t = readFileSync(p, "utf8"); if (!t.includes("\u0000")) out[relative(raiz, p)] = t; }
  } };
  anda(raiz); return out;
}
/** as pastas que têm SKILL.md debaixo de `raiz`, sem descer em dependências nem em pastas de outros */
export function acharSkills(raiz: string, pular: readonly string[] = ["node_modules", ".git", ".next", ".agents"]): string[] {
  const out: string[] = [];
  const anda = (dir: string, fundo: number) => {
    if (fundo > 6) return; let nomes: string[] = [];
    try { nomes = readdirSync(dir); } catch { return; }
    if (nomes.includes("SKILL.md")) { out.push(dir); return; }
    for (const n of nomes) { if (pular.includes(n)) continue; const p = join(dir, n); try { if (statSync(p).isDirectory()) anda(p, fundo + 1); } catch { /* link quebrado */ } }
  };
  anda(raiz, 0); return out.sort();
}
/** o que falta no cabeçalho do SKILL.md: bloco entre `---`, com `name` e `description` */
export function conferirFormato(skillMd: string): string[] {
  const m = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---/.exec(skillMd);
  if (!m) return ["O SKILL.md não começa com o cabeçalho entre linhas de três traços."];
  const campo = (k: string) => { const l = new RegExp(`^${k}:[ \\t]*(.*)$`, "m").exec(m[1]); if (!l) return null; const v = l[1].trim(); return /^[>|][+-]?$/.test(v) || v === "" ? (new RegExp(`^${k}:.*\\r?\\n((?:[ \\t]+.*\\r?\\n?)+)`, "m").exec(m[1])?.[1] ?? "").replace(/\s+/g, " ").trim() : v.replace(/^["']|["']$/g, ""); };
  const erros: string[] = [], nome = campo("name"), desc = campo("description");
  if (!nome) erros.push("Falta o nome (name) no cabeçalho."); else if (nome.length > 80) erros.push("O nome passa de 80 letras.");
  if (!desc) erros.push("Falta a descrição (description) no cabeçalho."); else if (desc.length < 20) erros.push("A descrição é curta demais para dizer quando usar a skill."); else if (desc.length > 2000) erros.push("A descrição passa de 2000 letras.");
  return erros;
}
