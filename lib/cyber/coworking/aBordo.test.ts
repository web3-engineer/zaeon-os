import { describe, expect, it } from "vitest";
import { LIMITE_BORDO, PAINEL_A_BORDO, assinaturaABordo, avisoDeChegada, conteudoABordo } from "./aBordo";
import { MESA_CONSELHO, pontosDaNave } from "./pontosDaNave";
import { FATIAS_COWORKING } from "./flags";
import { SKINS_MINI, noCascoMini } from "@/lib/cyber/naveMini";

describe("painel A BORDO", () => {
  it("você primeiro, depois os colegas; quem fala fica marcado", () => {
    const c = conteudoABordo({ eu: "Don", colegas: [{ nome: "Marina", falando: true }, { nome: "Téo" }], estudos: [] });
    expect(c.pessoas).toEqual([{ nome: "Don", falando: false, eu: true }, { nome: "Marina", falando: true, eu: false }, { nome: "Téo", falando: false, eu: false }]);
    expect(c.maisPessoas).toBe(0); expect(c.rodape).toBe("");
  });
  it("só os estudos em andamento, com teto e porcentagem", () => {
    const c = conteudoABordo({ eu: "Don", colegas: [], estudos: [
      { titulo: "Redes neurais", licoes: 12, feitas: 5 }, { titulo: "Feito", licoes: 4, feitas: 4 }, { titulo: "Nem começou", licoes: 4, feitas: 0 }, { titulo: "Vazio", licoes: 0, feitas: 0 },
      { titulo: "B", licoes: 3, feitas: 1 }, { titulo: "C", licoes: 3, feitas: 2 }, { titulo: "D", licoes: 3, feitas: 2 },
    ] });
    expect(c.estudos).toEqual([{ titulo: "Redes neurais", pct: 42 }, { titulo: "B", pct: 33 }, { titulo: "C", pct: 67 }]);
    expect(c.estudos.length).toBeLessThanOrEqual(LIMITE_BORDO.estudos);
  });
  it("corta nomes e títulos longos e conta quem ficou de fora", () => {
    const c = conteudoABordo({ eu: "x".repeat(80), colegas: Array.from({ length: 9 }, (_, i) => ({ nome: `Colega ${i}` })), estudos: [{ titulo: "T".repeat(200), licoes: 2, feitas: 1 }], mesa: "Em debate (1 de 3)." });
    expect(c.pessoas).toHaveLength(LIMITE_BORDO.pessoas); expect(c.maisPessoas).toBe(5);
    expect(c.pessoas[0]!.nome.length).toBeLessThanOrEqual(LIMITE_BORDO.nome); expect(c.estudos[0]!.titulo.length).toBeLessThanOrEqual(LIMITE_BORDO.titulo);
    expect(c.rodape).toBe("Conselho: Em debate (1 de 3).");
  });
  it("a assinatura muda só quando o que se vê muda", () => {
    const base = { eu: "Don", colegas: [{ nome: "Marina", falando: false }], estudos: [{ titulo: "A", licoes: 4, feitas: 1 }] };
    const a = assinaturaABordo(conteudoABordo(base));
    expect(assinaturaABordo(conteudoABordo({ ...base, estudos: [{ titulo: "A", licoes: 400, feitas: 100 }] }))).toBe(a);   // mesma porcentagem
    expect(assinaturaABordo(conteudoABordo({ ...base, colegas: [{ nome: "Marina", falando: true }] }))).not.toBe(a);
    expect(assinaturaABordo(conteudoABordo({ ...base, colegas: [] }))).not.toBe(a);
    expect(assinaturaABordo(conteudoABordo({ ...base, mesa: "Em debate." }))).not.toBe(a);
  });
  it("o aviso de chegada", () => {
    expect(avisoDeChegada("Marina")).toBe("Marina chegou a bordo");
    expect(avisoDeChegada("")).toBe("Alguém chegou a bordo");
  });
  it("o quadro fica dentro do casco e longe dos pontos da nave e da mesa do Conselho", () => {
    expect(noCascoMini(PAINEL_A_BORDO.x, PAINEL_A_BORDO.z, 0.2)).toBe(true);
    for (const skin of SKINS_MINI) for (const p of pontosDaNave(skin, FATIAS_COWORKING)) expect(Math.hypot(p.x - PAINEL_A_BORDO.x, p.z - PAINEL_A_BORDO.z), `${skin}/${p.id}`).toBeGreaterThan(p.r + 1);
    expect(Math.hypot(MESA_CONSELHO.x - PAINEL_A_BORDO.x, MESA_CONSELHO.z - PAINEL_A_BORDO.z)).toBeGreaterThan(6);
  });
});
