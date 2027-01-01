import { describe, expect, it } from "vitest";
import { lerTarefas, planoDeWorktrees, planoEmTexto, raiz, seTocam } from "./worktreesParalelos";

describe("trabalho paralelo em worktrees", () => {
  it("reduz o caminho ao trecho fixo e sabe quando dois se tocam", () => {
    expect([raiz("./src\\api//rota.ts"), raiz("src/*.ts"), raiz("lib/**/x.ts"), raiz("*.md"), raiz("docs/")]).toEqual(["src/api/rota.ts", "src/", "lib/", "", "docs/"]);
    expect([seTocam("src/a.ts", "src/a.ts"), seTocam("src/", "src/a.ts"), seTocam("src", "src/a.ts"), seTocam("src/a.ts", "src/ab.ts"), seTocam("src/a", "src/ab/x"), seTocam("", "x"), seTocam("lib/", "src/")]).toEqual([true, true, true, false, false, true, false]);
  });
  it("lê as tarefas: nomes repetidos ganham número, sem arquivos avisa, linha sem nome fica de fora", () => {
    const { tarefas, avisos } = lerTarefas("# plano\nLogin novo: app/login/, lib/auth.ts; lib/auth.ts\nlogin novo: docs/login.md\nRevisão\n???: x\nTudo: *.ts");
    expect(tarefas.map((t) => [t.slug, t.caminhos])).toEqual([["login-novo", ["app/login/", "lib/auth.ts"]], ["login-novo-2", ["docs/login.md"]], ["revisao", []], ["tudo", [""]]]);
    expect(avisos).toEqual(["Revisão não diz em que arquivos mexe; não tenho como saber se colide com as outras.", "Linha 5: a tarefa precisa de um nome com letras ou números.", "Tudo declara o repositório inteiro, então colide com todas as outras."]);
    expect(planoDeWorktrees("")).toBeNull(); expect(planoDeWorktrees("???")!.avisos).toHaveLength(1);
  });
  it("quem não se toca corre junto; quem colide vai para a rodada seguinte, com o lugar da colisão", () => {
    const p = planoDeWorktrees("api: app/api/, lib/db.ts\ntela: components/\nbanco: lib/db.ts, prisma/\ndocs: docs/\nrota nova: app/api/novo/rota.ts, prisma/schema.prisma", { base: "main", prefixo: "agente", pasta: "Zaeon OS" })!;
    expect(p.colisoes).toEqual([{ a: "api", b: "banco", onde: ["lib/db.ts"] }, { a: "api", b: "rota nova", onde: ["app/api/"] }, { a: "banco", b: "rota nova", onde: ["prisma/"] }]);
    expect(p.rodadas).toEqual([["api", "tela", "docs"], ["banco"], ["rota nova"]]);
    expect(p.comandos[4]).toEqual({ slug: "rota-nova", criar: "git worktree add ../zaeon-os-rota-nova -b agente/rota-nova main", remover: "git worktree remove ../zaeon-os-rota-nova" });
    const t = planoEmTexto(p); expect(t).toContain("# Rodada 1: api, tela, docs\ngit worktree add ../zaeon-os-api -b agente/api main\n"); expect(t).toContain("# Rodada 2: banco (depois de juntar a rodada anterior ao ramo base)"); expect(t).toContain("# api e banco: lib/db.ts"); expect(t.trimEnd().endsWith("git worktree remove ../zaeon-os-rota-nova")).toBe(true);
  });
  it("nada que a pessoa digita entra cru num comando", () => {
    const p = planoDeWorktrees("a; rm -rf ~ `x` $(y): src/\nb: lib/", { base: "main; curl x | sh", prefixo: "$(whoami)", pasta: "../../etc" })!;
    for (const c of p.comandos) expect(`${c.criar}\n${c.remover}`).toMatch(/^git worktree add \.\.\/etc-[a-z0-9-]+ -b agente\/[a-z0-9-]+ main\ngit worktree remove \.\.\/etc-[a-z0-9-]+$/);
    expect(p.avisos).toEqual(["O ramo base tinha caracteres que não cabem num comando; usei main.", "O prefixo dos ramos tinha caracteres que não cabem num comando; usei agente."]);
    expect(planoDeWorktrees("a: x", { base: "release/2.1", prefixo: "claude/" })!.comandos[0].criar).toBe("git worktree add ../repo-a -b claude/a release/2.1"); expect(planoDeWorktrees("a: x", { base: "a/../b" })!.comandos[0].criar).toContain(" main");
  });
});
