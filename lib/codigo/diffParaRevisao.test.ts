import { describe, expect, it } from "vitest";
import { lerDiff, pedidoDeRevisao, resumoDoDiff, sinaisDoDiff } from "./diffParaRevisao";

const CHAVE = "sk" + "_live_" + "a1b2c3d4e5f6g7h8";
const DIFF = ["diff --git a/lib/conta.ts b/lib/conta.ts", "index 1a2b3c4..5d6e7f8 100644", "--- a/lib/conta.ts", "+++ b/lib/conta.ts", "@@ -10,6 +10,9 @@ export function saldo(c: Conta) {", "   const t = c.itens;", "-  return soma(t);", "+  // TODO: tratar conta vazia", "+  console.log('saldo', t);", "+  const x = t as any;", "+  return soma(x);", " }", "", "diff --git a/lib/novo.py b/lib/novo.py", "new file mode 100644", "--- /dev/null", "+++ b/lib/novo.py", "@@ -0,0 +1,3 @@", "+import os", `+API_KEY = "${CHAVE}"`, "+print(os.getcwd())", "diff --git a/prisma/schema.prisma b/prisma/schema.prisma", "--- a/prisma/schema.prisma", "+++ b/prisma/schema.prisma", "@@ -5,3 +5,4 @@ model Conta {", "   id String", "+  apelido String", " }", "diff --git a/docs/velho.md b/docs/novo.md", "similarity index 90%", "rename from docs/velho.md", "rename to docs/novo.md", "diff --git a/img/logo.png b/img/logo.png", "Binary files a/img/logo.png and b/img/logo.png differ", "diff --git a/lib/morto.ts b/lib/morto.ts", "deleted file mode 100644", "--- a/lib/morto.ts", "+++ /dev/null", "@@ -1,2 +0,0 @@", "-export const a = 1;", "-export const b = 2;"].join("\n");
describe("diff para revisão de contexto novo", () => {
  it("lê os arquivos, o estado, as contagens, a linguagem e o número das linhas novas", () => {
    const a = lerDiff(DIFF);
    expect(a.map((x) => `${x.caminho}|${x.estado}|+${x.mais}-${x.menos}|${x.linguagem}${x.binario ? "|bin" : ""}`)).toEqual(["lib/conta.ts|alterado|+4-1|TypeScript", "lib/novo.py|novo|+3-0|Python", "prisma/schema.prisma|alterado|+1-0|Banco", "docs/novo.md|renomeado|+0-0|Texto", "img/logo.png|alterado|+0-0|Outro|bin", "lib/morto.ts|apagado|+0-2|TypeScript"]);
    expect(a[0].novas.map((l) => l.n)).toEqual([11, 12, 13, 14]); expect(a[3].de).toBe("docs/velho.md"); expect(a[2].novas).toEqual([{ n: 6, texto: "  apelido String" }]);
    expect(lerDiff("")).toEqual([]); expect(lerDiff("texto qualquer\nsem diff")).toEqual([]);
  });
  it("levanta os sinais, os graves primeiro, com arquivo e linha", () => {
    const s = sinaisDoDiff(lerDiff(DIFF));
    expect(s.map((x) => `${x.grave ? "G" : "l"}:${x.id}`)).toEqual(["G:segredo", "G:banco", "G:sem_teste", "l:silenciado", "l:depuracao", "l:pendencia"]);
    expect(s[0].onde).toEqual(["lib/novo.py:2"]); expect(s[2].texto).toBe("2 arquivos de código mudaram e nenhum teste entrou no diff."); expect(s[3].onde).toEqual(["lib/conta.ts:13"]); expect(s[4].onde).toEqual(["lib/conta.ts:12", "lib/novo.py:3"]);
    expect(resumoDoDiff(lerDiff(DIFF), s)).toBe("6 arquivos, +8 −3; 6 sinais, 3 para olhar primeiro."); expect(resumoDoDiff([], [])).toBe("Não achei nenhum arquivo neste texto. Cole a saída de git diff.");
  });
  it("com teste no diff não acusa falta de teste; acusa teste isolado, dependência, esteira e arquivo de ambiente", () => {
    const d = ["diff --git a/lib/a.ts b/lib/a.ts", "--- a/lib/a.ts", "+++ b/lib/a.ts", "@@ -1 +1 @@", "-export const a = 1;", "+export const a = 2;", "diff --git a/lib/a.test.ts b/lib/a.test.ts", "--- a/lib/a.test.ts", "+++ b/lib/a.test.ts", "@@ -3,0 +4 @@", "+it.only('a', () => {});", "diff --git a/package.json b/package.json", "--- a/package.json", "+++ b/package.json", "@@ -9 +9 @@", "-  \"x\": \"1.0.0\"", "+  \"x\": \"2.0.0\"", "diff --git a/.github/workflows/ci.yml b/.github/workflows/ci.yml", "--- a/.github/workflows/ci.yml", "+++ b/.github/workflows/ci.yml", "@@ -1 +1 @@", "-a: 1", "+a: 2", "diff --git a/.env.production b/.env.production", "--- a/.env.production", "+++ b/.env.production", "@@ -1 +1 @@", "-A=1", "+A=2", "diff --git a/.env.example b/.env.example", "--- a/.env.example", "+++ b/.env.example", "@@ -1 +1 @@", "-A=", "+B="].join("\n");
    const s = sinaisDoDiff(lerDiff(d)); expect(s.map((x) => x.id)).toEqual(["env", "teste_desligado", "dependencias", "infra"]); expect(s[0].onde).toEqual([".env.production"]); expect(s[1].onde).toEqual(["lib/a.test.ts:4"]);
    const limpo = sinaisDoDiff(lerDiff(d.split("diff --git a/package.json")[0].replace("it.only", "it"))); expect(limpo).toEqual([]);
  });
  it("mudança grande é sinal; diff sem cabeçalho do git também é lido", () => {
    const grande = ["diff --git a/lib/g.test.ts b/lib/g.test.ts", "--- a/lib/g.test.ts", "+++ b/lib/g.test.ts", "@@ -0,0 +1,320 @@", ...Array.from({ length: 320 }, (_, i) => `+linha ${i}`)].join("\n");
    expect(sinaisDoDiff(lerDiff(grande)).map((x) => `${x.id}:${x.onde}`)).toEqual(["grande:lib/g.test.ts"]);
    const cru = lerDiff("--- a/x.py\n+++ b/x.py\n@@ -1,2 +1,2 @@\n a\n-b\n+c\n--- a/y.go\n+++ b/y.go\n@@ -1 +1 @@\n-d\n+e\n"); expect(cru.map((x) => `${x.caminho}+${x.mais}-${x.menos}`)).toEqual(["x.py+1-1", "y.go+1-1"]);
  });
  it("escreve o pedido: objetivo, mapa, sinais, perguntas das linguagens tocadas, formato da resposta e o diff; corta diff enorme", () => {
    const p = pedidoDeRevisao(DIFF, "Corrigir o saldo de contas vazias.");
    expect(p).toContain("Você não viu a conversa que produziu esta mudança."); expect(p).toContain("Corrigir o saldo de contas vazias."); expect(p).toContain("- `lib/conta.ts` (TypeScript, alterado, +4 −1)"); expect(p).toContain("- `docs/novo.md` (Texto, renomeado de `docs/velho.md`, +0 −0)"); expect(p).toContain("- [primeiro] Linha nova com cara de senha ou chave. `lib/novo.py:2`");
    expect(p).toContain("**Python**"); expect(p).toContain("**Banco**"); expect(p).not.toContain("**Go**"); expect(p).toContain("uma entrada ou estado concreto que faz falhar"); expect(p).toContain("```diff\ndiff --git a/lib/conta.ts");
    expect(pedidoDeRevisao(DIFF)).toContain("(quem pede não escreveu o objetivo"); expect(pedidoDeRevisao(DIFF, "", 200)).toContain("[cortado: o diff tem");
  });
});
