import { describe, expect, it } from "vitest";
import { codigoDaLicenca, licencaDaObra } from "./licenca";
import { parseOpenAlex } from "./sources/openalex";
import { licencaDoCrossref, parseCrossref } from "./sources/crossref";
import { dedupePapers } from "./dedup";
import { fichasDasFontes } from "./rigor-indice";

describe("licença de uma obra", () => {
  it("normaliza o código do OpenAlex e o endereço do Crossref; o que não reconhece fica de fora", () => {
    expect(codigoDaLicenca("cc-by")).toBe("cc-by"); expect(codigoDaLicenca("CC-BY-NC-ND")).toBe("cc-by-nc-nd"); expect(codigoDaLicenca("cc-by-4.0")).toBe("cc-by");
    expect(codigoDaLicenca("https://creativecommons.org/licenses/by-sa/4.0/")).toBe("cc-by-sa"); expect(codigoDaLicenca("http://creativecommons.org/publicdomain/zero/1.0/")).toBe("cc0");
    expect(codigoDaLicenca("https://creativecommons.org/publicdomain/mark/1.0/")).toBe("public-domain");
    for (const x of ["https://www.elsevier.com/tdm/userlicense/1.0/", "publisher-specific-oa", "other-oa", "", null, 7, "https://creativecommons.org/licenses/inventada/4.0/"]) expect(codigoDaLicenca(x), String(x)).toBeNull();
  });
  it("diz o nome curto e o que a licença permite", () => {
    expect(licencaDaObra("cc-by")).toEqual({ codigo: "cc-by", nome: "CC BY", permite: "pode copiar e adaptar, citando a autoria" });
    expect(licencaDaObra("cc-by-nc-nd")!.permite).toBe("pode copiar sem alterar e sem fim comercial, citando a autoria");
    expect(licencaDaObra("cc0")!.nome).toBe("CC0"); expect(licencaDaObra("public-domain")!.nome).toBe("Domínio público");
    expect(licencaDaObra(undefined)).toBeNull(); expect(licencaDaObra("mit")).toBeNull();
  });
  it("vem do OpenAlex (melhor cópia aberta primeiro) e do Crossref (versão publicada primeiro), e sobrevive à união", () => {
    const oa = parseOpenAlex({ results: [
      { id: "W1", title: "Um", doi: "https://doi.org/10.1/a", best_oa_location: { license: "cc-by" }, primary_location: { license: "cc-by-nc" }, open_access: { is_oa: true } },
      { id: "W2", title: "Dois", primary_location: { license: "publisher-specific-oa" } },
    ] });
    expect(oa.map((p) => p.license)).toEqual(["cc-by", undefined]);
    expect(licencaDoCrossref([{ URL: "https://creativecommons.org/licenses/by-nc/4.0/", "content-version": "am" }, { URL: "https://creativecommons.org/licenses/by/4.0/", "content-version": "vor" }])).toBe("cc-by");
    expect(licencaDoCrossref([{ URL: "https://www.elsevier.com/tdm/userlicense/1.0/" }])).toBeUndefined(); expect(licencaDoCrossref("x")).toBeUndefined();
    const cr = parseCrossref({ message: { items: [{ DOI: "10.1/a", title: ["Um"], license: [{ URL: "https://creativecommons.org/licenses/by-sa/4.0/" }] }, { DOI: "10.1/b", title: ["Outro título bem diferente"], license: [{ URL: "https://creativecommons.org/licenses/by-nd/4.0/" }] }] } });
    const unidos = dedupePapers([{ ...oa[0]!, license: undefined }, ...cr]);
    expect(unidos.map((p) => p.license)).toEqual(["cc-by-sa", "cc-by-nd"]);
  });
  it("a ficha da fonte traz a licença só quando há uma reconhecida", () => {
    const base = { authors: [], openAccess: true, sources: ["openalex"] };
    const f = fichasDasFontes([{ ...base, id: "a", title: "A", license: "cc-by" }, { ...base, id: "b", title: "B" }], []);
    expect(f.find((x) => x.id === "a")!.licenca!.nome).toBe("CC BY"); expect(f.find((x) => x.id === "b")!.licenca).toBeUndefined();
  });
});
