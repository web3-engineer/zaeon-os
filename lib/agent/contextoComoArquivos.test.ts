import { describe, expect, it } from "vitest";
import { MAX_SAIDA, executar, montarContexto, resolver } from "./contextoComoArquivos";

const C = montarContexto([{ caminho: "memoria/projeto.md", conteudo: "O prazo é março.\nUsamos Postgres." }, { caminho: "./memoria/pessoas/ana.md", conteudo: "Ana cuida do banco.\nprefere postgres" }, { caminho: "/habilidades/resumir/SKILL.md", conteudo: "---\nname: resumir\n---\n1. Ler" }, { caminho: "LEIA.txt", conteudo: "raiz" }, { caminho: "LEIA.txt", conteudo: "repetido" }, { caminho: "../../fora.txt", conteudo: "x" }, { caminho: "", conteudo: "sem nome" }]);
const roda = (l: string, cwd = "") => executar(C, cwd, l);
describe("contexto como sistema de arquivos", () => {
  it("monta a árvore, ignora repetido e vazio, e nunca sai da raiz", () => {
    expect([...C.arquivos.keys()].sort()).toEqual(["LEIA.txt", "fora.txt", "habilidades/resumir/SKILL.md", "memoria/pessoas/ana.md", "memoria/projeto.md"]); expect(C.ignorados).toBe(2);
    expect(resolver("memoria/pessoas", "../../../..")).toBe(""); expect(resolver("memoria", "/habilidades/./resumir")).toBe("habilidades/resumir"); expect(resolver("a/b", "..\\c")).toBe("a/c");
  });
  it("pwd, cd, ls e tree", () => {
    expect(roda("pwd")).toEqual({ saida: "/", cwd: "", erro: false }); expect(roda("cd memoria/pessoas")).toEqual({ saida: "/memoria/pessoas", cwd: "memoria/pessoas", erro: false }); expect(roda("cd ..", "memoria/pessoas").cwd).toBe("memoria"); expect(roda("cd LEIA.txt")).toMatchObject({ erro: true, cwd: "" });
    expect(roda("ls").saida).toBe("habilidades/\nmemoria/\nLEIA.txt\nfora.txt"); expect(roda("ls pessoas", "memoria").saida).toBe("ana.md"); expect(roda("ls nada")).toMatchObject({ erro: true, saida: "ls: /nada não existe." });
    expect(roda("tree memoria").saida).toBe("/memoria\n  pessoas/\n    ana.md\n  projeto.md");
  });
  it("cat, grep literal (com e sem caixa) e find com curinga", () => {
    expect(roda("cat memoria/projeto.md").saida).toBe("O prazo é março.\nUsamos Postgres."); expect(roda("cat memoria")).toMatchObject({ erro: true });
    expect(roda("grep Postgres").saida).toBe("/memoria/projeto.md:2: Usamos Postgres."); expect(roda("grep -i postgres memoria").saida).toBe("/memoria/pessoas/ana.md:2: prefere postgres\n/memoria/projeto.md:2: Usamos Postgres."); expect(roda('grep "cuida do" .', "memoria/pessoas").saida).toBe("/memoria/pessoas/ana.md:1: Ana cuida do banco.");
    expect(roda("grep .*").saida).toBe("Nada encontrado."); expect(roda("grep")).toMatchObject({ erro: true });
    expect(roda("find *.md").saida).toBe("/habilidades/resumir/SKILL.md\n/memoria/pessoas/ana.md\n/memoria/projeto.md"); expect(roda("find skill.md habilidades").saida).toBe("/habilidades/resumir/SKILL.md"); expect(roda("find a(b+").saida).toBe("Nada encontrado.");
  });
  it("comando desconhecido explica, ajuda lista, e a saída tem teto", () => {
    expect(roda("rm -rf /")).toMatchObject({ erro: true }); expect(roda("rm").saida).toContain("Comandos: pwd"); expect(roda("")).toMatchObject({ erro: false }); expect(roda("ajuda").saida).toMatch(/^Comandos:/);
    const g = montarContexto([{ caminho: "g.txt", conteudo: Array.from({ length: MAX_SAIDA + 50 }, (_, i) => `linha ${i}`).join("\n") }]), s = executar(g, "", "cat g.txt").saida.split("\n");
    expect(s).toHaveLength(MAX_SAIDA + 1); expect(s[MAX_SAIDA]).toBe("… mais 50 linhas; refine o caminho ou o termo.");
    expect(montarContexto([{ caminho: "a", conteudo: "1" }, { caminho: "a/b", conteudo: "2" }])).toMatchObject({ ignorados: 1 });
  });
});
