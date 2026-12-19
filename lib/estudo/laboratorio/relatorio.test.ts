import { describe, expect, it } from "vitest";
import { metricas } from "./metricas";
import { relatorioHtml, totais, type ResultadoLab } from "./relatorio";

const texto = "## A ideia\nTexto com <script>alert(1)</script> e citação [1].\n\n```mermaid\ngraph TD; A-->B\n```\n";
const lado = (rotulo: string, extra: Partial<ResultadoLab> = {}): ResultadoLab => ({
  rotulo, commit: "abc", tema: "Deep Learning", dominio: "codigo", inicio: 0, fim: 120_000, msEsqueleto: 9000, chaves: ["Intro"],
  licoes: [
    { n: 1, noId: "a", fase: "Fundamento", titulo: "Intro", chave: true, ms: 60_000, ok: true, metricas: metricas(texto), quiz: 5, arquivos: [{ nome: "Intro", tipo: "texto", chave: "ia:a:texto", conteudo: texto }] },
    { n: 2, noId: "b", fase: "Fundamento", titulo: "Backprop", chave: false, ms: 1000, ok: false, erro: "gerador: modelo", metricas: metricas(""), quiz: 0, arquivos: [] },
  ],
  avisos: [{ texto: "[estudo-gerar] modelo falhou: claude-opus x" }], videos: {}, curadoria: {}, ...extra,
});

describe("relatorioHtml", () => {
  it("tabela lado a lado, mermaid vira <pre class=mermaid>, HTML do modelo não roda", () => {
    const h = relatorioHtml([lado("main"), lado("novo", {
      videos: { a: { titulo: "x", slides: [{ titulo: "Abertura", topicos: [{ texto: "t" }], frases: [{ legenda: "Olá" }] }] } },
      curadoria: { a: { videos: [{ id: "aaaaaaaaaaa", titulo: "Aula", canal: "C", duracaoS: 600, nota: 9.5, porque: "3 de 10 comentários elogiam a explicação", trechos: ["finalmente entendi"] }] } },
    })]);
    expect(h).toContain("<th>main <small>@abc</small></th>");
    expect(h).toContain('<pre class="mermaid">');
    expect(h).not.toContain("<script>alert(1)</script>");
    expect(h).toContain("Vídeo da Zaeon");
    expect(h).toContain("youtube.com/watch?v=aaaaaaaaaaa");
    expect(h).toContain("falhou: gerador: modelo");
    expect(h).toContain("cada lição ganha o 1º vídeo da busca");
  });
  it("totais contam só as lições prontas e as falhas de modelo", () => {
    const t = totais(lado("novo"));
    expect(t).toMatchObject({ ok: 1, total: 2, quiz: 5, modeloFalhou: 1 });
    expect(t.m.esquemas).toBe(1);
  });
});
