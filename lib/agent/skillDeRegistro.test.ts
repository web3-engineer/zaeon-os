import { describe, expect, it } from "vitest";
import { MAX_PASSOS, rascunhoDeSkill } from "./skillDeRegistro";
import { conferirSkill, montarSkillMd } from "./editorDeSkill";

const REG = ["$ cd ~/projetos/loja", "$ git status", "$ npm ci", "  501  npm run build", "user@mac loja % npm test -- --run", "$ npm ci", "# só olhando", "nota: rodar os testes antes de publicar", "Cuidado - nunca publicar na sexta", "$ git checkout 9f3c2ab1", "$ cp /Users/ana/projetos/loja/dist/app.js /var/www/loja", "❯ ls -la"].join("\n");
describe("rascunho de habilidade a partir de um registro", () => {
  it("comandos viram passos sem ruído nem repetição; notas viram cuidados", () => {
    const r = rascunhoDeSkill(REG);
    expect(r.passos.split("\n")).toEqual(["Rodar `npm ci`", "Rodar `npm run build`", "Rodar `npm test -- --run`", "Rodar `git checkout <commit>`", "Rodar `cp <arquivo> <pasta>`"]);
    expect(r.cuidados.split("\n")).toEqual(["rodar os testes antes de publicar", "nunca publicar na sexta"]); expect(r).toMatchObject({ quantos: 5, descartadas: 5, cortado: false });
  });
  it("o rascunho entra no editor e passa na conferência (sem caminho absoluto nem dado pessoal)", () => {
    const r = rascunhoDeSkill(REG + "\n$ curl -H mail:ana@exemplo.com.br https://api.exemplo.com/v1"), md = montarSkillMd({ nome: "Publicar a loja", descricao: "Publica a loja depois de testar e construir o pacote.", quando: "pedirem para publicar a loja", passos: r.passos, cuidados: r.cuidados });
    expect(r.limpos).toBeGreaterThan(0); expect(md).not.toContain("ana"); expect(md).not.toContain("/Users/"); expect(conferirSkill(md)).toMatchObject({ erros: [], pronta: true });
  });
  it("registro vazio ou só de ruído não inventa passo; registro enorme é cortado", () => {
    expect(rascunhoDeSkill("")).toMatchObject({ passos: "", cuidados: "", quantos: 0 }); expect(rascunhoDeSkill("$ ls\n$ pwd\n$ git log --oneline")).toMatchObject({ quantos: 0, descartadas: 3 });
    const g = rascunhoDeSkill(Array.from({ length: MAX_PASSOS + 5 }, (_, i) => `$ make alvo${i}x`).join("\n")); expect(g).toMatchObject({ quantos: MAX_PASSOS, cortado: true });
    expect(rascunhoDeSkill("$ echo `date` | tee saida").passos).toBe(""); expect(rascunhoDeSkill("$ make `uname`").passos).toBe("Rodar `make 'uname'`"); expect(rascunhoDeSkill("make teste > saida.txt").passos).toBe("Rodar `make teste > saida.txt`"); expect(rascunhoDeSkill("$ python3 treino.py --lr 0.001 --seed 1234567").passos).toBe("Rodar `python3 treino.py --lr 0.001 --seed 1234567`");
  });
});
