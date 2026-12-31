import { describe, expect, it } from "vitest";
import { COMANDO, lerGitLog, memoriaDoProjeto, memoriaEmTexto } from "./memoriaDoProjeto";

const c = (id: string, dia: string, assunto: string, arquivos: string[], autor = "Ana") => [`@@${id}|${dia}|${autor}|${assunto}`, ...arquivos.map((a) => `3\t1\t${a}`), ""].join("\n");
const LOG = [
  c("a1", "2026-12-30", "feat(chat): adiciona pacotes de regras", ["lib/agent/pref.ts", "components/chat/Ajustes.tsx", "package-lock.json"]),
  c("a2", "2026-12-29", "fix(chat): corrige o rótulo | com barra", ["lib/agent/pref.ts", "components/chat/Ajustes.tsx"]),
  c("a3", "2026-12-28", "feat(engenharia): peça por fórmula", ["lib/cad/implicito.ts", "components/cad/Peca.tsx"], "Beto"),
  c("a4", "2026-12-01", "feat(chat): registro da resposta", ["lib/agent/pref.ts", "components/chat/Ajustes.tsx", "docs/PLANO.md"]),
  c("a5", "2026-11-20", "ajusta o texto da página", ["README.md"]),
  c("a6", "2026-11-10", "docs: atualiza o plano para a nova fase", ["docs/PLANO.md"]),
].join("\n");
describe("memória do projeto a partir do git", () => {
  it("lê commits, arquivos, renomeações e binários; ignora o que não é do formato", () => {
    const cs = lerGitLog("lixo antes\n@@abc|2026-01-02|Ana|feat: x | y\n10\t2\tsrc/{velho => novo}/a.ts\n-\t-\timg/logo.png\n1\t0\tantigo.ts => atual.ts\nlinha solta\n\n@@def|data ruim||sem arquivos");
    expect(cs).toEqual([{ id: "abc", dia: "2026-01-02", autor: "Ana", assunto: "feat: x | y", arquivos: [{ caminho: "src/novo/a.ts", mais: 10, menos: 2 }, { caminho: "img/logo.png", mais: 0, menos: 0 }, { caminho: "atual.ts", mais: 1, menos: 0 }] }, { id: "def", dia: "", autor: "", assunto: "sem arquivos", arquivos: [] }]);
    expect(lerGitLog("")).toEqual([]); expect(lerGitLog(undefined as never)).toEqual([]); expect(COMANDO).toContain("--numstat");
  });
  it("conta formato, tipos, escopos, pastas, arquivos, o que muda junto, o foco recente e o idioma", () => {
    const m = memoriaDoProjeto(lerGitLog(LOG));
    expect(m).toMatchObject({ commits: 6, periodo: ["2026-11-10", "2026-12-30"], autores: 2, convencionais: 5, idioma: "pt" });
    expect(m.tipos).toEqual([["feat", 3], ["docs", 1], ["fix", 1]]); expect(m.escopos).toEqual([["chat", 3], ["engenharia", 1]]);
    expect(m.pastas.slice(0, 3)).toEqual([["components/chat", 3], ["lib/agent", 3], ["docs", 2]]); expect(m.arquivos.slice(0, 2)).toEqual([["components/chat/Ajustes.tsx", 3], ["lib/agent/pref.ts", 3]]);
    expect(m.arquivos.some(([a]) => a === "package-lock.json")).toBe(false);
    expect(m.juntos).toEqual([{ a: "components/chat/Ajustes.tsx", b: "lib/agent/pref.ts", vezes: 3 }]);
    // um arquivo que muda em todo commit não fica "junto" de cada um dos outros
    const hub = memoriaDoProjeto(lerGitLog(Array.from({ length: 12 }, (_, i) => c(`h${i}`, "2026-01-01", "x", ["REGISTRO.md", `src/m${i % 3}.ts`, ...(i % 3 === 0 ? ["src/m0.test.ts"] : [])])).join("\n")));
    expect(hub.juntos).toEqual([{ a: "src/m0.test.ts", b: "src/m0.ts", vezes: 4 }]);
    expect(m.recente).toEqual({ desde: "2026-12-16", escopos: [["chat", 2], ["engenharia", 1]], pastas: [["components/chat", 2], ["lib/agent", 2], ["components/cad", 1], ["lib/cad", 1]] });
  });
  it("o texto sai pronto para colar, com caminhos como código e sem deixar assunto virar título", () => {
    const t = memoriaEmTexto(memoriaDoProjeto(lerGitLog(LOG)), { agora: new Date("2026-12-31T12:00:00Z") });
    expect(t.startsWith("## Memória do projeto (tirada do histórico do git)\n")).toBe(true); expect(t).toContain("Gerada em 2026-12-31 a partir de 6 commits, de 2026-11-10 a 2026-12-30, de 2 pessoas.");
    expect(t).toContain("- Siga o formato `tipo(escopo): assunto`; 83% dos commits usam."); expect(t).toContain("- Tipos em uso: `feat` (3), `docs` (1), `fix` (1)."); expect(t).toContain("- As mensagens são escritas em português.");
    expect(t).toContain("- `components/chat/Ajustes.tsx` e `lib/agent/pref.ts`: 3 vezes"); expect(t).toContain("### Em foco desde 2026-12-16"); expect(t).not.toMatch(/Ana|Beto/);
    const ruim = memoriaEmTexto(memoriaDoProjeto(lerGitLog("@@x|2026-01-01|A|feat(`# a`): b\n1\t1\tpasta/`# falso`.ts")));
    expect(ruim.split("\n").filter((l) => l.startsWith("#")).every((l) => /^#{2,3} (Memória|Como|Onde|Arquivos|Em foco)/.test(l))).toBe(true); expect(ruim).not.toContain("`# a`");
  });
  it("sem formato firme, em inglês e vazio", () => {
    const t = memoriaEmTexto(memoriaDoProjeto(lerGitLog([c("1", "2026-01-01", "Add the parser for the new format", ["src/a.py"]), c("2", "2026-01-02", "Fix crash when the file is empty", ["src/a.py"]), c("3", "2026-01-03", "feat: update the docs and remove old flag", ["README.md"])].join("\n"))));
    expect(t).toContain("- Só 33% dos commits usam `tipo(escopo): assunto`; não há um formato firme."); expect(t).toContain("escritas em inglês"); expect(t).not.toContain("### Arquivos que mudam juntos");
    expect(memoriaEmTexto(memoriaDoProjeto([]))).toBe(""); expect(memoriaDoProjeto([])).toMatchObject({ commits: 0, periodo: null, recente: null, idioma: null });
    expect(memoriaEmTexto(memoriaDoProjeto(lerGitLog("@@1|2026-01-01|A|primeiro")))).toContain("- Os commits não seguem um formato fixo de prefixo.");
  });
});
