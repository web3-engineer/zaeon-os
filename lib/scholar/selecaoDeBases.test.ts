import { beforeEach, describe, expect, it } from "vitest";
import { JANELA_MS, MIN_TENTATIVAS, _zerarDesempenho, basesDaPrimeiraLeva, emMaFase, inferirDominio, registrarDesempenho, resumoDoDesempenho } from "./selecaoDeBases";
import { retrievePapers } from "./retrieve";
import { basesForDomain, type SourceName, type SourceResult } from "./sources";

beforeEach(() => _zerarDesempenho());
const falhar = (base: string, n: number, agora = 1_000_000) => { for (let i = 0; i < n; i++) registrarDesempenho(base, false, agora); };
const paper = (id: string) => ({ id, title: `t ${id}`, authors: [], sources: ["openalex"] }) as unknown as SourceResult["papers"][number];

describe("escolha adaptativa das bases acadêmicas", () => {
  it("lê a área da consulta, em português e inglês; empate ou nada reconhecido não decide", () => {
    expect(inferirDominio("efeito da semaglutida em pacientes com diabetes")).toBe("med"); expect(inferirDominio("clinical outcomes of cancer therapy")).toBe("med");
    expect(inferirDominio("transformers for machine learning")).toBe("cs"); expect(inferirDominio("aprendizado de máquina com redes neurais")).toBe("cs");
    expect(inferirDominio("quantum thermodynamics of black holes")).toBe("phys");
    expect(inferirDominio("história da imprensa no Brasil")).toBeUndefined(); expect(inferirDominio("machine learning for cancer")).toBeUndefined(); expect(inferirDominio("")).toBeUndefined();
  });

  it("base que só falhou nas últimas tentativas entra em má fase; um acerto tira, e o tempo também", () => {
    falhar("arxiv", MIN_TENTATIVAS - 1); expect(emMaFase("arxiv", 1_000_000)).toBe(false);
    falhar("arxiv", 1); expect(emMaFase("arxiv", 1_000_000)).toBe(true);
    expect(emMaFase("arxiv", 1_000_000 + JANELA_MS)).toBe(false); // depois da janela, volta a ser tentada
    registrarDesempenho("arxiv", true, 1_000_000); expect(emMaFase("arxiv", 1_000_000)).toBe(false);
    expect(resumoDoDesempenho(1_000_000).arxiv).toEqual({ tentativas: MIN_TENTATIVAS + 1, trouxeram: 1, emMaFase: false });
  });

  it("a primeira leva perde as bases em má fase, mantém a ordem e nunca fica com menos de duas", () => {
    const bases = ["a", "b", "c", "d"];
    falhar("b", MIN_TENTATIVAS);
    expect(basesDaPrimeiraLeva(bases, 1_000_000)).toEqual({ primeira: ["a", "c", "d"], adiadas: ["b"] });
    falhar("a", MIN_TENTATIVAS); falhar("c", MIN_TENTATIVAS);
    expect(basesDaPrimeiraLeva(bases, 1_000_000)).toEqual({ primeira: ["d", "a"], adiadas: ["b", "c"] });
    expect(basesDaPrimeiraLeva(["a"], 1_000_000)).toEqual({ primeira: ["a"], adiadas: [] });
  });

  it("na busca de verdade: sem área declarada a consulta de saúde começa pelas bases de saúde, e a área declarada continua mandando", async () => {
    const pedidas: SourceName[][] = [];
    const search = async (_q: string, fontes: SourceName[]): Promise<SourceResult[]> => { pedidas.push(fontes); return fontes.map((s, i) => ({ source: s, status: "ok" as const, papers: [paper(`${s}-${i}`), paper(`${s}-b${i}`)] })); };
    await retrievePapers("tratamento de pacientes com diabetes", { search, minResults: 2 });
    expect(pedidas[0]).toEqual(basesForDomain("med")); expect(pedidas[0][0]).toBe("pubmed");
    await retrievePapers("tratamento de pacientes com diabetes", { search, minResults: 2, domain: "cs" });
    expect(pedidas[1]).toEqual(basesForDomain("cs"));
  });

  it("na busca de verdade: a base que vem falhando sai da primeira leva e só volta no reforço, quando falta resultado", async () => {
    const pedidas: SourceName[][] = [];
    const vazio = async (_q: string, fontes: SourceName[]): Promise<SourceResult[]> => { pedidas.push(fontes); return fontes.map((s) => ({ source: s, status: "error" as const, papers: [] })); };
    const geral = basesForDomain();
    // seis buscas em que só a primeira base da lista falha
    const soUmaFalha = async (_q: string, fontes: SourceName[]): Promise<SourceResult[]> => fontes.map((s) => s === geral[0] ? { source: s, status: "rate_limited" as const, papers: [] } : { source: s, status: "ok" as const, papers: [paper(`${s}-1`), paper(`${s}-2`)] });
    for (let i = 0; i < MIN_TENTATIVAS; i++) await retrievePapers("história da imprensa", { search: soUmaFalha, minResults: 2 });
    await retrievePapers("história da imprensa", { search: vazio, minResults: 2 });
    expect(pedidas[0]).toEqual(geral.slice(1)); // a que falhava ficou de fora da primeira leva
    expect(pedidas[1]).toContain(geral[0]); // e voltou no reforço, porque nada veio
  });
});
