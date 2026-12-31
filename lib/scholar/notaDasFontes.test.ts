import { describe, expect, it } from "vitest";
import { contarChamadas, fontesEmMarkdown, lerLista, notaDasFontes, resumoDasFontes, tipoDaFonte } from "./notaDasFontes";

const LISTA = `[1] SILVA, A. Sono e memória. Revista Brasileira de Neurologia, v. 12, n. 3, p. 45-60, 2021. DOI 10.1234/rbn.2021.45
[2] Sono. Wikipédia. https://pt.wikipedia.org/wiki/Sono
[3] WALKER, M. Por que nós dormimos. Rio de Janeiro: Editora Intrínseca, 2018.
   ISBN 978-85-510-0000-0
[4] Chen, L. Sleep spindles. arXiv:2301.00001, 2023.
[5] Ministério da Saúde. Portaria nº 1.234, 2020. https://www.gov.br/saude
[6] Dormir bem. https://exemplo.com/dormir`;
const TEXTO = "O sono consolida a memória [1]. Adultos dormem de 7 a 9 horas [2]. Isso é consenso [2, 3]. Fusos ajudam [2-4]. Há quem discorde [9].";
describe("nota das fontes", () => {
  it("reconhece o tipo pelo formato", () => {
    expect(lerLista(LISTA).map((f) => tipoDaFonte(f.texto))).toEqual(["artigo", "enciclopedia", "livro", "preprint", "oficial", "site"]);
    expect([tipoDaFonte("Fulano. Tese (Doutorado), USP, 2019."), tipoDaFonte("Canal X. YouTube, 2022."), tipoDaFonte("Fulano. Coisas."), tipoDaFonte("Doe J. Title. 10.5555/abc.1")]).toEqual(["tese", "informal", "indefinido", "artigo"]);
  });
  it("lê a lista com número, sem número e com linha de continuação; conta chamadas simples, em lista e em faixa", () => {
    expect(lerLista(LISTA)[2]).toEqual({ n: 3, texto: "WALKER, M. Por que nós dormimos. Rio de Janeiro: Editora Intrínseca, 2018. ISBN 978-85-510-0000-0" });
    expect(lerLista("Fonte A\n\nFonte B\n7. Fonte G\nFonte H").map((f) => f.n)).toEqual([1, 2, 7, 8]);
    expect([...contarChamadas(TEXTO)].sort((a, b) => a[0] - b[0])).toEqual([[1, 1], [2, 3], [3, 2], [4, 1], [9, 1]]); expect(contarChamadas("[2020] e [5-1] e [a]").size).toBe(0);
  });
  it("soma tipo, autoridade e centralidade; aponta a fraca muito usada, a nunca citada e a chamada sem fonte", () => {
    const r = notaDasFontes(TEXTO, LISTA);
    expect(r.fontes.map((f) => [f.n, f.nota, f.citacoes])).toEqual([[1, 8, 1], [2, 3, 3], [3, 7, 2], [4, 5, 1], [5, 6, 0], [6, 2, 0]]);
    expect(r.fontes[0]).toMatchObject({ partes: { tipo: 5, autoridade: 2, centralidade: 1 }, sinais: ["tem DOI", "tem ano"] }); expect(r.fontes[4].sinais).toEqual(["tem ano", "instituição ou editora conhecida"]);
    expect(r).toMatchObject({ media: 5.2, fracasMuitoUsadas: [2], nuncaCitadas: [5, 6], semFonte: [9] });
    expect(resumoDasFontes(r)).toBe("6 fontes, nota média 5,2 de 10; 1 fonte fraca sustenta muito do texto; 2 nunca são citadas; 1 chamada aponta para número que não está na lista.");
    const md = fontesEmMarkdown(r); expect(md.split("\n")[6]).toMatch(/^\| 6 \| 2 \| página da web \| 0× \| nenhum \| Dormir bem/); expect(md).toContain("Chamadas sem fonte na lista: [9].");
  });
  it("sem texto, não acusa fonte nunca citada; lista vazia não quebra", () => {
    expect(notaDasFontes("", LISTA)).toMatchObject({ nuncaCitadas: [], semFonte: [] }); expect(notaDasFontes("x [1]", "")).toMatchObject({ fontes: [], media: 0, semFonte: [1] }); expect(resumoDasFontes(notaDasFontes("", "Fonte A"))).toBe("1 fonte, nota média 2 de 10.");
  });
});
