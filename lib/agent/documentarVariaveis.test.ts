import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { lerModeloParaDoc, variaveisEmMarkdown } from "./documentarVariaveis";

const MODELO = `# ──────────────
# Título do arquivo
# ──────────────

# ── Banco (MongoDB) ───────────────
# O endereço do banco. OBRIGATÓRIO.
# Aponte os dois para o mesmo lugar.
DATABASE_URL="mongodb+srv://USER:PASS@x/y"
MONGODB_URI=""

# ── Recursos ──
# Liga o vídeo | em teste.
VIDEO_DOC=1
# Quantas tentativas.
# TENTATIVAS=3
# NOTA=isto é prosa e não variável
SEM_NOTA=
API_KEY=abc
`;
describe("documento das variáveis de ambiente", () => {
  it("lê seção, comentário inteiro, herança no grupo, obrigatória, comentada e só mostra valor inofensivo", () => {
    const v = lerModeloParaDoc(MODELO);
    expect(v.map((x) => `${x.secao}/${x.nome}`)).toEqual(["Banco (MongoDB)/DATABASE_URL", "Banco (MongoDB)/MONGODB_URI", "Recursos/VIDEO_DOC", "Recursos/TENTATIVAS", "Recursos/SEM_NOTA", "Recursos/API_KEY"]);
    expect(v[0]).toMatchObject({ obrigatoria: true, padrao: null, temValor: true, nota: "O endereço do banco. OBRIGATÓRIO. Aponte os dois para o mesmo lugar." });
    expect(v[1]).toMatchObject({ obrigatoria: true, temValor: false, nota: "", grupoDe: "DATABASE_URL" });   // sem comentário próprio: aponta para a primeira do grupo
    expect(v[2]).toMatchObject({ padrao: "1", obrigatoria: false }); expect(v[3]).toMatchObject({ comentada: true, padrao: "3", nota: "Quantas tentativas." });
    expect(v[4]).toMatchObject({ nota: "NOTA=isto é prosa e não variável", grupoDe: null }); expect(v[5]).toMatchObject({ padrao: null, temValor: true });
    expect(lerModeloParaDoc("# ── Gateway — OBRIGATÓRIO: tudo sai por ele ──\nGATEWAY_URL=\nGATEWAY_KEY=\n").map((x) => x.obrigatoria)).toEqual([true, false]);   // nome de segredo: o valor não aparece nem sendo curto
  });
  it("monta o Markdown por seção, escapa a barra e nunca escreve o valor de exemplo do banco", () => {
    const md = variaveisEmMarkdown(lerModeloParaDoc(MODELO));
    expect(md).toContain("São 6 variáveis em 2 seções."); expect(md).toContain("Marcadas como obrigatórias no modelo: `DATABASE_URL`, `MONGODB_URI`.");
    expect(md).toContain("| `VIDEO_DOC` | padrão `1` | Liga o vídeo \\| em teste. |"); expect(md).toContain("| `TENTATIVAS` | opcional (vem comentada) | Quantas tentativas. |"); expect(md).toContain("| `API_KEY` | tem exemplo no modelo | Mesmo grupo de `SEM_NOTA`. |"); expect(md).toContain("| `MONGODB_URI` | **obrigatória** | Mesmo grupo de `DATABASE_URL`. |");
    expect(md).not.toContain("mongodb+srv"); expect(md).not.toContain("abc");
  });
  it("o documento gravado está em dia com o .env.example de verdade", () => {
    const raiz = process.cwd(), vars = lerModeloParaDoc(readFileSync(join(raiz, ".env.example"), "utf8")), doc = join(raiz, "docs", "VARIAVEIS_DE_AMBIENTE.md");
    expect(vars.length).toBeGreaterThan(150); expect(existsSync(doc)).toBe(true);
    expect(readFileSync(doc, "utf8")).toBe(variaveisEmMarkdown(vars));
  });
});
