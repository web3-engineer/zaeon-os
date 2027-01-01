import { describe, expect, it } from "vitest";
import { arquivosDoPacoteDeSkill, pacoteDeSkillZip } from "./empacotarSkill";
import { montarSkillMd } from "./editorDeSkill";
import { parseFrontmatter, validateSkill } from "./skills";

const MD = montarSkillMd({ nome: "Revisão de PR", descricao: 'Revisa um pull request: lê o diff e aponta "riscos" antes de aprovar', quando: "quando pedirem revisão de código", passos: "Ler o diff inteiro\nRodar os testes\nListar os riscos", cuidados: "Não aprovar sem ler" });
describe("pacote de habilidade para vários aplicativos", () => {
  it("gera um arquivo por aplicativo, no caminho de cada um, e o do Claude Code continua válido", () => {
    const p = arquivosDoPacoteDeSkill(MD)!; expect(p.nome).toBe("revisao-de-pr");
    expect(p.arquivos.map((a) => [a.caminho, a.para, a.colar])).toEqual([[".claude/skills/revisao-de-pr/SKILL.md", "Claude Code", false], [".cursor/rules/revisao-de-pr.mdc", "Cursor", false], [".github/instructions/revisao-de-pr.instructions.md", "GitHub Copilot", false], ["para-colar/AGENTS-revisao-de-pr.md", "Codex e outros que leem AGENTS.md", true], ["para-colar/GEMINI-revisao-de-pr.md", "Gemini CLI (GEMINI.md)", true], ["LEIA-ME-revisao-de-pr.md", "Você", false]]);
    expect(validateSkill(p.arquivos[0].conteudo, { mode: "strict" }).ok).toBe(true); expect(p.arquivos[0].conteudo).toBe(MD.endsWith("\n") ? MD : MD + "\n");
  });
  it("a descrição com aspas e dois-pontos entra escapada, e o corpo vai inteiro sem o cabeçalho original", () => {
    const p = arquivosDoPacoteDeSkill(MD)!, cursor = p.arquivos[1].conteudo, fm = parseFrontmatter(cursor)!;
    expect(cursor.startsWith('---\ndescription: "Revisa um pull request: lê o diff e aponta \\"riscos\\"')).toBe(true); expect(cursor).toContain("alwaysApply: false"); expect(fm.body).toContain("Rodar os testes"); expect(fm.body).not.toContain("name:");
    expect(p.arquivos[2].conteudo).toContain('applyTo: "**"'); expect(p.arquivos[3].conteudo.startsWith("## revisao-de-pr\n\nRevisa um pull request")).toBe(true); expect(p.arquivos[3].conteudo).toContain("Não aprovar sem ler");
    const leia = p.arquivos[5].conteudo; expect(leia).toContain("- Cursor: `.cursor/rules/revisao-de-pr.mdc` já está no lugar."); expect(leia).toContain("- Gemini CLI (GEMINI.md): copie o conteúdo de `para-colar/GEMINI-revisao-de-pr.md` para dentro do arquivo do projeto (não substitua o arquivo inteiro)."); expect(leia).toContain("não foram testados dentro deles");
  });
  it("SKILL.md inválido não vira pacote", async () => {
    expect(arquivosDoPacoteDeSkill("sem cabeçalho")).toBeNull(); expect(arquivosDoPacoteDeSkill("---\nname: Nome Ruim\ndescription: x\n---\ncorpo")).toBeNull(); expect(await pacoteDeSkillZip("")).toBeNull();
  });
  it("o ZIP reabre com os mesmos arquivos", async () => {
    const blob = (await pacoteDeSkillZip(MD, new Date("2026-12-31T12:00:00Z")))!, JSZip = (await import("jszip")).default, zip = await JSZip.loadAsync(await blob.arrayBuffer()), p = arquivosDoPacoteDeSkill(MD)!;
    expect(Object.keys(zip.files).filter((k) => !zip.files[k].dir).sort()).toEqual(p.arquivos.map((a) => a.caminho).sort()); expect(await zip.file(".cursor/rules/revisao-de-pr.mdc")!.async("string")).toBe(p.arquivos[1].conteudo);
  });
});
