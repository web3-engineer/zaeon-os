import { describe, expect, it } from "vitest";
import { contar, lerCaminho, montarCaminho } from "./caminho";
import { fluxoDaTriagem, motivosDe, palavrasDe, registroDaTriagem, triar } from "./triagem";
import type { Paper } from "./types";

const p = (id: string, extra: Partial<Paper> = {}): Paper => ({ id, title: `Estudo ${id} sobre café`, authors: ["Silva, A."], year: 2020, openAccess: true, sources: ["crossref"], doi: `10.1000/${id}`, venue: "Revista", citationCount: 10, ...extra });

describe("caminho da pesquisa", () => {
  const base = { pergunta: "O café faz mal?", buscas: ["coffee health"], area: "saúde", catalogos: [{ source: "openalex", count: 8, status: "ok" }, { source: "core", count: 0, status: "rate_limited" }, { source: "arxiv", count: 0, status: "ok" }], achados: 8, foraDoAssunto: ["Chá verde"], semLeitura: 3, limiteDeLeitura: 4, lidos: [{ titulo: "A", texto: "inteiro" as const }, { titulo: "B", texto: "resumo" as const }], citacoes: { tentadas: 5, confirmadas: 4, caidas: 1 } };
  it("monta a árvore com o que seguiu e os becos, e diz o motivo de cada um", () => {
    const c = montarCaminho(base);
    expect(c.estado).toBe("parcial");
    const [buscas, cat, fora, leitura, conf] = c.filhos!;
    expect(buscas.detalhe).toContain("“coffee health”");
    expect(cat.estado).toBe("parcial");
    expect(cat.filhos!.map((f) => f.estado)).toEqual(["seguiu", "beco", "beco"]);
    expect(cat.filhos![1].detalhe).toBe("Recusou por excesso de pedidos");
    expect(fora.filhos![0].titulo).toBe("Chá verde");
    expect(leitura.detalhe).toBe("1 lido inteiro de 2. 3 ficaram sem leitura: o limite desta pesquisa é 4");
    expect(conf.detalhe).toBe("4 trechos achados no texto de 5. 1 caiu: o trecho citado não estava na fonte");
    expect(contar(c)).toEqual({ seguiram: 5, becos: 3 });
    expect(c.detalhe).toBe("3 becos no caminho");
  });
  it("sem fontes vira beco, e o caminho limpo diz que não houve beco", () => {
    const s = montarCaminho({ ...base, catalogos: [], achados: 0, foraDoAssunto: [], lidos: [], semLeitura: 0, citacoes: undefined, semFontes: "web" });
    expect(s.filhos!.at(-1)).toMatchObject({ titulo: "Sem trabalhos para ler", estado: "beco" });
    const limpo = montarCaminho({ ...base, catalogos: [base.catalogos[0]], foraDoAssunto: [], semLeitura: 0, lidos: [base.lidos[0]], citacoes: { tentadas: 2, confirmadas: 2, caidas: 0 } });
    expect(limpo).toMatchObject({ estado: "seguiu", detalhe: "Nenhum beco no caminho" });
  });
  it("lê do banco só o que tem a forma certa", () => {
    expect(lerCaminho(JSON.parse(JSON.stringify(montarCaminho(base))))).toEqual(montarCaminho(base));
    expect(lerCaminho({ titulo: "x", estado: "outra" })).toBeNull();
    expect(lerCaminho(null)).toBeNull();
    expect(lerCaminho({ titulo: "x", estado: "seguiu", filhos: [{ nada: 1 }, { titulo: "y", estado: "beco", detalhe: 3 }] })).toEqual({ titulo: "x", estado: "seguiu", filhos: [{ titulo: "y", detalhe: undefined, estado: "beco" }] });
  });
});

describe("triagem dos achados", () => {
  const PS = [p("a"), p("b", { year: 2009 }), p("c", { openAccess: false, citationCount: 1 }), p("d", { title: "RETRACTED: café", year: undefined }), p("e", { venue: "bioRxiv", citationCount: undefined, abstract: "Estudo em ratos." })];
  it("cada critério dá o seu motivo; sem dado não passa calado", () => {
    expect(motivosDe(PS[0], { anoDe: 2015, anoAte: 2024, soAcessoAberto: true, semPreprint: true, semRetratadas: true, minCitacoes: 5, comPalavras: ["cafe"], semPalavras: ["ratos"] })).toEqual([]);
    expect(motivosDe(PS[1], { anoDe: 2015 })).toEqual(["antes_do_periodo"]);
    expect(motivosDe(PS[0], { anoAte: 2019 })).toEqual(["depois_do_periodo"]);
    expect(motivosDe(PS[2], { soAcessoAberto: true, minCitacoes: 5 })).toEqual(["acesso_fechado", "poucas_citacoes"]);
    expect(motivosDe(PS[3], { semRetratadas: true, anoDe: 2000 })).toEqual(["retratada", "sem_ano"]);
    expect(motivosDe(PS[4], { semPreprint: true, minCitacoes: 1, semPalavras: ["Ratos"], comPalavras: ["chá"] })).toEqual(["preprint", "citacoes_nao_informadas", "sem_as_palavras", "tem_palavra_vetada"]);
    expect(palavrasDe(" Café, ratos;  a\nCAFÉ ")).toEqual(["cafe", "ratos"]);
  });
  it("a pessoa vira a decisão à mão nos dois sentidos, e a conta acompanha", () => {
    const c = { anoDe: 2015, semRetratadas: true };
    const ds = triar(PS, c, { b: true, a: false, c: true });
    expect(ds.map((d) => [d.id, d.incluir, d.aMao])).toEqual([["a", false, true], ["b", true, true], ["c", true, false], ["d", false, false], ["e", true, false]]);
    const f = fluxoDaTriagem(ds);
    expect(f).toMatchObject({ achados: 5, incluidos: 3, excluidos: 2, viradosAMao: 2 });
    expect(f.porMotivo).toEqual([{ motivo: "retratada", quantos: 1 }, { motivo: "sem_ano", quantos: 1 }]);
    const r = registroDaTriagem(" café? ", PS, c, ds, "2026-12-31");
    expect(r.trabalhos[1]).toMatchObject({ id: "b", decisao: "incluido", motivos: ["Anterior ao período"], decididoAMao: true });
    expect(r.pergunta).toBe("café?");
  });
});
