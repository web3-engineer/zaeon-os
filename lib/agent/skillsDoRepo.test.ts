import { describe, expect, it } from "vitest";
import { join } from "node:path";
import { acharSkills, conferirFormato, lerPastaDaSkill } from "./skillPasta";
import { vistoriar } from "./skillVistoria";

const RAIZ = process.cwd();
const pastas = acharSkills(RAIZ);

describe("as skills do repositório passam pela vistoria", () => {
  it("o formato do cabeçalho é conferido", () => {
    expect(conferirFormato("# sem cabeçalho")).toEqual(["O SKILL.md não começa com o cabeçalho entre linhas de três traços."]);
    expect(conferirFormato("---\nname: x\n---\ncorpo")).toEqual(["Falta a descrição (description) no cabeçalho."]);
    expect(conferirFormato("---\ndescription: curta\n---")).toEqual(["Falta o nome (name) no cabeçalho.", "A descrição é curta demais para dizer quando usar a skill."]);
    expect(conferirFormato('---\nname: "mapas"\ndescription: >\n  Faz mapas web com camadas e marcadores,\n  quando a pessoa pede um mapa.\n---\n')).toEqual([]);
  });
  it("há skills no repositório e nenhuma pasta de fora entra na busca", () => {
    expect(pastas.length).toBeGreaterThanOrEqual(40);
    expect(pastas.some((p) => p.includes("node_modules") || p.includes(`${join(RAIZ, ".agents")}`))).toBe(false);
  });
  it("nenhuma é recusada e todas têm cabeçalho com nome e descrição", () => {
    const recusadas: string[] = [], malFormadas: string[] = [];
    for (const p of pastas) {
      const arquivos = lerPastaDaSkill(p), nome = p.slice(RAIZ.length + 1);
      const v = vistoriar(arquivos);
      if (v.veredito === "recusada") recusadas.push(`${nome}: ${v.achados.filter((a) => a.gravidade === "bloqueia").map((a) => `${a.arquivo}:${a.linha} ${a.regra}`).join("; ")}`);
      const f = conferirFormato(arquivos["SKILL.md"] ?? ""); if (f.length) malFormadas.push(`${nome}: ${f.join(" ")}`);
    }
    expect(recusadas).toEqual([]); expect(malFormadas).toEqual([]);
  }, 60_000);
});
