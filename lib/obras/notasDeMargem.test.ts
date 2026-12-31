import { describe, expect, it } from "vitest";
import { MAX_NOTAS, chaveDasNotas, lerNotas, naOrdem, notasEmMarkdown, porNota, resumoDasNotas, tirarNota } from "./notasDeMargem";

const D = (m: number) => new Date(Date.UTC(2026, 11, 31, 12, m));
describe("notas de margem", () => {
  it("põe a nota na página, mantém a ordem do livro e tira pelo id", () => {
    let n = porNota([], "  A filtração depende da pressão.  ", 12, D(0), "a");
    n = porNota(n, "Rever o gráfico.", 3, D(1), "b"); n = porNota(n, "Ideia solta", null, D(2), "c"); n = porNota(n, "Segunda da 12", 12, D(3), "d");
    expect(n.map((x) => `${x.id}:${x.pagina}`)).toEqual(["b:3", "a:12", "d:12", "c:null"]); expect(n[1].texto).toBe("A filtração depende da pressão.");
    expect(resumoDasNotas(n)).toBe("4 notas em 2 páginas."); expect(resumoDasNotas([])).toBe("Nenhuma nota ainda."); expect(resumoDasNotas(porNota([], "x", null, D(0), "z"))).toBe("1 nota.");
    expect(tirarNota(n, "a").map((x) => x.id)).toEqual(["b", "d", "c"]);
  });
  it("recusa texto vazio, id repetido, página inválida e lista cheia", () => {
    const um = porNota([], "x", 2.5, D(0), "a"); expect(um[0].pagina).toBeNull(); expect(porNota(um, "   ", 1, D(1), "b")).toEqual(um); expect(porNota(um, "y", 1, D(1), "a")).toEqual(um);
    expect(porNota([], "p", -4, D(0), "k")[0].pagina).toBeNull();
    let cheia = um; for (let i = 0; i < MAX_NOTAS + 5; i++) cheia = porNota(cheia, `n${i}`, i + 1, D(i % 50), `i${i}`); expect(cheia).toHaveLength(MAX_NOTAS);
    expect(porNota([], "z".repeat(5000), 1, D(0), "g")[0].texto).toHaveLength(1200);
  });
  it("lê o guardado sem confiar: descarta o que não é nota e não quebra com lixo", () => {
    expect(lerNotas(null)).toEqual([]); expect(lerNotas("{{")).toEqual([]); expect(lerNotas('{"a":1}')).toEqual([]);
    const lidas = lerNotas(JSON.stringify([{ id: "a", pagina: 9, texto: "ok", em: "2026-12-31T12:00:00.000Z" }, { id: "a", pagina: 1, texto: "repetida", em: "x" }, { id: "b", pagina: "abc", texto: " sem página ", em: "ontem" }, { id: "c", texto: "" }, 7, null, { texto: "sem id" }]));
    expect(lidas).toEqual([{ id: "a", pagina: 9, texto: "ok", em: "2026-12-31T12:00:00.000Z" }, { id: "b", pagina: null, texto: "sem página", em: "1970-01-01T00:00:00.000Z" }]);
    expect(chaveDasNotas("o1")).toBe("zaeon:leitura:notas:o1"); expect(naOrdem([])).toEqual([]);
  });
  it("escreve em markdown por página", () => {
    const n = porNota(porNota(porNota([], "Rever.", 3, D(0), "a"), "Linha um\nlinha dois", 3, D(1), "b"), "Solta", null, D(2), "c");
    expect(notasEmMarkdown("Fisiologia renal", n)).toBe("# Notas de leitura: Fisiologia renal\n\n## Página 3\n\n- Rever.\n- Linha um\n  linha dois\n\n## Sem página\n\n- Solta\n");
    expect(notasEmMarkdown("", [])).toBe("# Notas de leitura: obra sem título\n\nNenhuma nota ainda.\n");
  });
});
