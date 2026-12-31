import { describe, expect, it } from "vitest";
import { MAX_NOTAS, cadernoEmJson, cadernoEmMarkdown, lerCaderno } from "./cadernoDaPesquisa";

const NOTAS = `# Projeto catalisador
Pergunta: O catalisador X aumenta o rendimento?
- Leitura: Silva (2021) relata ganho de 12% a 60 °C.
  com outro solvente.
Decisão: Testar a 60 °C, por causa de L1.
Experimento: Três corridas a 60 °C, com e sem X.
Experimento: Repetir a 80 °C.
Achado: O rendimento subiu 9% (E1); responde P1.
Achado: A cor muda com o tempo.
Revisão: Falta controle de umidade em E1 e em E9.
Decisão: Comprar mais reagente.
uma linha solta depois de linha vazia não entra`;
describe("caderno da pesquisa", () => {
  it("dá código por tipo, junta a linha de continuação e liga pelas citações", () => {
    const c = lerCaderno(NOTAS.replace("Decisão: Comprar", "\nDecisão: Comprar").replace("uma linha solta", "\numa linha solta"));
    expect(c.notas.map((n) => n.id)).toEqual(["P1", "L1", "D1", "E1", "E2", "A1", "A2", "R1", "D2"]); expect(c.contagem).toEqual({ P: 1, L: 1, D: 2, E: 2, A: 2, R: 1 });
    expect(c.notas[1].texto).toBe("Silva (2021) relata ganho de 12% a 60 °C. com outro solvente."); expect(c.ignoradas).toBe(1);
    const por = Object.fromEntries(c.notas.map((n) => [n.id, n]));
    expect(por.A1.cita).toEqual(["E1", "P1"]); expect(por.E1.citadaPor).toEqual(["A1", "R1"]); expect(por.P1.citadaPor).toEqual(["A1"]); expect(por.D1.cita).toEqual(["L1"]); expect(por.L1.citadaPor).toEqual(["D1"]);
  });
  it("aponta o que ficou solto, na ordem das linhas", () => {
    const c = lerCaderno(NOTAS);
    expect(c.avisos.map((a) => a.texto)).toEqual(["E2 não tem resultado registrado: nenhum achado o cita.", "A2 é um achado sem evidência ligada: cite o experimento ou a leitura que o sustenta.", "R1 cita E9, que não existe no caderno.", "D2 é uma decisão sem motivo ligado: cite a leitura, o achado ou a pergunta que levou a ela."]);
    expect(lerCaderno("Pergunta: Por quê?\nAchado:").avisos.map((a) => a.texto)).toEqual(["P1 segue em aberto: nenhum achado a cita.", "A1 está vazia.", "A1 é um achado sem evidência ligada: cite o experimento ou a leitura que o sustenta."]);
    expect(lerCaderno("Pergunta: X?\nLeitura: Y.\nAchado: Sim, por L1; responde P1.").avisos).toEqual([]);
  });
  it("aceita rótulos em inglês e sinônimos; frase comum com dois-pontos não vira nota; não cita a si mesma", () => {
    const c = lerCaderno("Question: A?\nHipótese: B.\nFinding: yes, see A1 and P1 and P01.\nResultado: ok (E1).\nNota importante: isto não é rótulo.\nTeste de carga: também não.\nEnsaio: tração.");
    expect(c.notas.map((n) => `${n.id}`)).toEqual(["P1", "P2", "A1", "A2", "E1"]); expect(c.notas[2].cita).toEqual(["P1"]); expect(c.notas[1].texto).toBe("B."); expect(c.notas[3].texto).toContain("Teste de carga: também não.");
    expect(lerCaderno("").notas).toEqual([]); expect(lerCaderno(undefined as never)).toMatchObject({ notas: [], avisos: [], ignoradas: 0, cortado: false }); expect(lerCaderno("só texto\nsem rótulo").ignoradas).toBe(2);
    const muito = lerCaderno(Array.from({ length: MAX_NOTAS + 3 }, (_, i) => `Leitura: obra ${i}`).join("\n")); expect(muito.notas.length).toBe(MAX_NOTAS); expect(muito.cortado).toBe(true);
  });
  it("sai em Markdown por tipo, com as ligações nos dois sentidos, e em JSON", () => {
    const c = lerCaderno(NOTAS), t = cadernoEmMarkdown(c, { agora: new Date("2026-12-31T12:00:00Z"), titulo: "Catalisador\n# x" });
    expect(t.startsWith("# Caderno da pesquisa: Catalisador \\# x\n")).toBe(true); expect(t).toContain("Organizado em 2026-12-31, na Zaeon. 9 notas."); expect(t.match(/^## /gm)).toEqual(["## ", "## ", "## ", "## ", "## ", "## ", "## "]);
    expect(t).toContain("- **A1.** O rendimento subiu 9% (E1); responde P1.\n  - Liga a: E1, P1"); expect(t).toContain("- **E1.** Três corridas a 60 °C, com e sem X.\n  - Citada por: A1, R1"); expect(t).toContain("## O que ficou solto");
    expect(cadernoEmMarkdown(lerCaderno("Leitura: a `b` <script>"))).toContain("a \\`b\\` \\<script\\>"); expect(cadernoEmMarkdown(lerCaderno("Leitura: a"))).not.toContain("O que ficou solto");
    const j = JSON.parse(cadernoEmJson(c)); expect(j).toMatchObject({ tipo: "zaeon-caderno-da-pesquisa", versao: 1 }); expect(j.notas[5]).toEqual({ id: "A1", tipo: "Achado", texto: "O rendimento subiu 9% (E1); responde P1.", cita: ["E1", "P1"], citadaPor: [] }); expect(j.avisos.length).toBe(4);
  });
});
