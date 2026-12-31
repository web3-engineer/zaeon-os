/**
 * PACOTE DE HABILIDADE PARA VÁRIOS APLICATIVOS: um SKILL.md válido vira os arquivos que cada aplicativo de agente lê,
 * já no caminho certo, mais um LEIA-ME que diz o que vai onde. `arquivosDoPacoteDeSkill` é pura; `pacoteDeSkillZip`
 * fecha o ZIP (jszip, carregado só na hora). Os arquivos que são únicos por projeto (AGENTS.md, GEMINI.md) saem como
 * trecho para colar, nunca como arquivo que sobrescreve o da pessoa.
 * Só o formato do Claude Code é conferido pelo validador da casa; os outros seguem a convenção pública de cada
 * aplicativo e não foram testados dentro deles. Não instala nada: a pessoa extrai o ZIP na raiz do projeto.
 */
import { validateSkill } from "./skills";

export type ArquivoDoPacote = { caminho: string; conteudo: string; para: string; colar: boolean };
export type PacoteDeSkill = { nome: string; arquivos: ArquivoDoPacote[] };

const corpoDe = (md: string) => md.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---\r?\n?/, "").trim();
export function arquivosDoPacoteDeSkill(md: string): PacoteDeSkill | null {
  const v = validateSkill(md, { mode: "strict" }); if (!v.ok || !v.skill) return null;
  const nome = v.skill.name, desc = v.skill.description.replace(/\s+/g, " ").trim(), corpo = corpoDe(md), trecho = `## ${nome}\n\n${desc}\n\n${corpo}\n`;
  const arquivos: ArquivoDoPacote[] = [
    { caminho: `.claude/skills/${nome}/SKILL.md`, conteudo: md.endsWith("\n") ? md : md + "\n", para: "Claude Code", colar: false },
    { caminho: `.cursor/rules/${nome}.mdc`, conteudo: `---\ndescription: ${JSON.stringify(desc)}\nalwaysApply: false\n---\n\n${corpo}\n`, para: "Cursor", colar: false },
    { caminho: `.github/instructions/${nome}.instructions.md`, conteudo: `---\ndescription: ${JSON.stringify(desc)}\napplyTo: "**"\n---\n\n${corpo}\n`, para: "GitHub Copilot", colar: false },
    { caminho: `para-colar/AGENTS-${nome}.md`, conteudo: trecho, para: "Codex e outros que leem AGENTS.md", colar: true },
    { caminho: `para-colar/GEMINI-${nome}.md`, conteudo: trecho, para: "Gemini CLI (GEMINI.md)", colar: true },
  ];
  const leia = [`# Habilidade ${nome}`, "", desc, "", "Extraia este pacote na raiz do projeto. O que vai onde:", "", ...arquivos.map((a) => (a.colar ? `- ${a.para}: copie o conteúdo de \`${a.caminho}\` para dentro do arquivo do projeto (não substitua o arquivo inteiro).` : `- ${a.para}: \`${a.caminho}\` já está no lugar.`)), "", "Para tirar a habilidade, apague esses arquivos e o trecho colado.", "", "O arquivo do Claude Code foi conferido pelo validador da Zaeon. Os demais seguem a convenção pública de cada aplicativo e não foram testados dentro deles.", ""].join("\n");
  return { nome, arquivos: [...arquivos, { caminho: `LEIA-ME-${nome}.md`, conteudo: leia, para: "Você", colar: false }] };
}
export async function pacoteDeSkillZip(md: string, agora: Date = new Date()): Promise<Blob | null> {
  const p = arquivosDoPacoteDeSkill(md); if (!p) return null;
  const JSZip = (await import("jszip")).default, zip = new JSZip(); for (const a of p.arquivos) zip.file(a.caminho, a.conteudo, { date: agora });
  return zip.generateAsync({ type: "blob", compression: "DEFLATE" });
}
