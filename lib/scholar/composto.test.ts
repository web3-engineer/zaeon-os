import { describe, expect, it } from "vitest";
import { buscarComposto, compostoEmFrase, lerComposto, limparNome } from "./composto";
import { getTool } from "@/lib/agent/runtime";
import { TOOLS_BASE } from "@/lib/agents/capacidades";
import { TOOLS_DE_INTERNET } from "@/lib/agent/preferenciasDoTurno";

const ficha = (extra: Record<string, unknown> = {}) => ({ PropertyTable: { Properties: [{ CID: 2519, MolecularFormula: "C8H10N4O2", MolecularWeight: "194.19", ConnectivitySMILES: "CN1C=NC2=C1C(=O)N(C(=O)N2C)C", InChIKey: "RYYVLZVUVIJVGH-UHFFFAOYSA-N", IUPACName: "1,3,7-trimethylpurine-2,6-dione", XLogP: -0.1, Title: "Caffeine", ...extra }] } });
const resp = (corpo: unknown, status = 200) => ({ ok: status < 400, status, json: async () => corpo }) as Response;
const com = (f: (u: string) => Response | never) => ({ fetchImpl: (async (u: string) => f(u)) as unknown as typeof fetch });

describe("ficha de composto químico (PubChem)", () => {
  it("lê a ficha e recusa o que não tem identificador ou fórmula", () => {
    expect(lerComposto(ficha())).toEqual({ cid: 2519, nome: "Caffeine", formula: "C8H10N4O2", massaMolar: 194.19, iupac: "1,3,7-trimethylpurine-2,6-dione", smiles: "CN1C=NC2=C1C(=O)N(C(=O)N2C)C", inchiKey: "RYYVLZVUVIJVGH-UHFFFAOYSA-N", logP: -0.1, url: "https://pubchem.ncbi.nlm.nih.gov/compound/2519" });
    const magra = lerComposto(ficha({ MolecularWeight: "x", IUPACName: "", ConnectivitySMILES: undefined, InChIKey: "errada", XLogP: undefined, Title: "" }))!;
    expect(magra).toEqual({ cid: 2519, nome: "C8H10N4O2", formula: "C8H10N4O2", massaMolar: null, url: "https://pubchem.ncbi.nlm.nih.gov/compound/2519" });
    expect(lerComposto(ficha({ CID: 0 }))).toBeNull(); expect(lerComposto(ficha({ MolecularFormula: "" }))).toBeNull(); expect(lerComposto({})).toBeNull();
  });

  it("a frase traz os dados e lembra que é registro, não parecer de segurança", () => {
    const f = compostoEmFrase(lerComposto(ficha())!);
    expect(f).toContain("Caffeine (PubChem CID 2519): fórmula C8H10N4O2, massa molar 194.19 g/mol."); expect(f).toContain("logP calculado (XLogP3): -0.1."); expect(f).toContain("consulte a ficha no link");
  });

  it("só aceita nome com cara de nome: nada de barra, interrogação ou caminho", () => {
    expect(limparNome("  sodium  chloride ")).toBe("sodium chloride"); expect(limparNome("2,4-dinitrophenol")).toBe("2,4-dinitrophenol"); expect(limparNome("ácido acético")).toBe("ácido acético");
    for (const ruim of ["a/b", "x?y=1", "../cid/1", "a#b", "", "a\u0000b"]) expect(limparNome(ruim)).toBe("");
  });

  it("nunca lança: não achado, HTTP ruim, rede caída e nome inválido viram motivo; o nome vai codificado no endereço", async () => {
    expect(await buscarComposto("xyzzy", com(() => resp({}, 404)))).toMatchObject({ status: "nao_achado" });
    expect(await buscarComposto("x", com(() => resp({}, 503)))).toMatchObject({ status: "erro" });
    expect(await buscarComposto("x", com(() => { throw new Error("rede"); }))).toMatchObject({ status: "erro" });
    let chamou = false;
    expect(await buscarComposto("a/b", com(() => { chamou = true; return resp({}); }))).toMatchObject({ status: "vazio" }); expect(chamou).toBe(false);
    const urls: string[] = [];
    expect(await buscarComposto("sodium chloride", com((u) => { urls.push(u); return resp(ficha()); }))).toMatchObject({ status: "ok", composto: { cid: 2519 } });
    expect(urls[0]).toContain("https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/sodium%20chloride/property/");
  });

  it("a ferramenta está registrada, é de leitura, toda agente tem e o ajuste sem internet a tira", () => {
    expect(getTool("consultar_composto")?.risk).toBe("read"); expect(TOOLS_BASE).toContain("consultar_composto"); expect(TOOLS_DE_INTERNET).toContain("consultar_composto");
  });
});
