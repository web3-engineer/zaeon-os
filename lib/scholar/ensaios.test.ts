import { describe, expect, it } from "vitest";
import { buscarEnsaios, ensaioEmFrase, lerEnsaios } from "./ensaios";
import { literatureSearchDef } from "@/lib/agent/runtime";

const estudo = (nct: string, extra: Record<string, unknown> = {}, temResultados = false) => ({ hasResults: temResultados, protocolSection: {
  identificationModule: { nctId: nct, briefTitle: "Semaglutide  in\n obesity" }, statusModule: { overallStatus: "COMPLETED", startDateStruct: { date: "2020-02-03" }, primaryCompletionDateStruct: { date: "2020-10-20" } },
  sponsorCollaboratorsModule: { leadSponsor: { name: "Patrocinador X" } }, descriptionModule: { briefSummary: "Resumo do protocolo." }, conditionsModule: { conditions: ["Obesity"] },
  designModule: { phases: ["PHASE2", "PHASE3"], enrollmentInfo: { count: 111 } }, armsInterventionsModule: { interventions: [{ name: "Semaglutide" }, { name: "Placebo" }] }, ...extra } });
const resp = (corpo: unknown, status = 200) => ({ ok: status < 400, status, json: async () => corpo }) as Response;
const com = (f: () => Response | never) => ({ fetchImpl: (async () => f()) as unknown as typeof fetch });

describe("registro de ensaios clínicos como fonte citável", () => {
  it("lê o registro, traduz fase e situação e recusa o que não tem número NCT válido", () => {
    const r = lerEnsaios({ studies: [estudo("NCT04238962"), estudo("XYZ"), estudo("NCT00000001", { statusModule: { overallStatus: "RECRUITING" }, designModule: {} }, true), { protocolSection: {} }] });
    expect(r.map((e) => e.nct)).toEqual(["NCT04238962", "NCT00000001"]);
    expect(r[0]).toMatchObject({ titulo: "Semaglutide in obesity", situacao: "concluído", fase: "fase 2 / fase 3", participantes: 111, inicio: "2020-02-03", condicoes: ["Obesity"], intervencoes: ["Semaglutide", "Placebo"], temResultados: false, url: "https://clinicaltrials.gov/study/NCT04238962" });
    expect(r[1]).toMatchObject({ situacao: "recrutando", fase: "fase não informada", temResultados: true }); expect(r[1].participantes).toBeUndefined();
    expect(lerEnsaios(null)).toEqual([]);
  });

  it("a frase deixa claro que é registro e, sem resultados, proíbe afirmar eficácia", () => {
    const [a, b] = lerEnsaios({ studies: [estudo("NCT04238962"), estudo("NCT00000001", {}, true)] });
    const fa = ensaioEmFrase(a);
    expect(fa).toContain("registro, não artigo revisado"); expect(fa).toContain("Fase 2 / fase 3, concluído, 111 participantes"); expect(fa).toContain("não afirme eficácia");
    expect(ensaioEmFrase(b)).toContain("Há resultados publicados no próprio registro."); expect(ensaioEmFrase(b)).not.toContain("não afirme eficácia");
  });

  it("nunca lança: HTTP ruim, rede caída, nada achado e consulta vazia viram motivo; achando, devolve o total", async () => {
    expect(await buscarEnsaios("x", com(() => resp({}, 500)))).toMatchObject({ status: "erro" });
    expect(await buscarEnsaios("x", com(() => { throw new Error("rede"); }))).toMatchObject({ status: "erro" });
    expect(await buscarEnsaios("x", com(() => resp({ studies: [] })))).toMatchObject({ status: "vazio" });
    expect(await buscarEnsaios("   ", com(() => resp({})))).toMatchObject({ status: "vazio" });
    const urls: string[] = [];
    const ok = await buscarEnsaios("semaglutide obesity", { max: 1, fetchImpl: (async (u: string) => { urls.push(u); return resp({ totalCount: 459, studies: [estudo("NCT04238962"), estudo("NCT00000002")] }); }) as unknown as typeof fetch });
    expect(ok).toMatchObject({ status: "ok", total: 459 }); expect(ok.status === "ok" && ok.ensaios).toHaveLength(1);
    expect(urls[0]).toContain("clinicaltrials.gov/api/v2/studies?"); expect(urls[0]).toContain("pageSize=1");
  });

  it("a busca de literatura do chat aceita tipo=ensaios no esquema", () => {
    expect(Object.keys((literatureSearchDef.schema.parameters as { properties: Record<string, unknown> }).properties)).toEqual(expect.arrayContaining(["query", "tipo"]));
  });
});
