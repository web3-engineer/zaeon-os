import { describe, expect, it } from "vitest";
import { ESTUDO_EXEMPLO } from "./exemplo";
import { acharNo, adicionarNo, ErroArvore, idsDosNos, moverNo, novoIdNo, primeiraLicao, removerNo, renomearNo, validarArvore } from "./arvore";
import type { NoEstudo } from "./tipos";

const base = (): NoEstudo[] => [{ id: "m1", tipo: "modulo", titulo: "M", filhos: [{ id: "l1", tipo: "licao", titulo: "L", filhos: [{ id: "p1", tipo: "pasta", titulo: "P", filhos: [] }] }] }, { id: "m2", tipo: "modulo", titulo: "M2", filhos: [] }];
const motivo = (f: () => unknown) => { try { f(); } catch (e) { return e instanceof ErroArvore ? e.motivo : "outro"; } return null; };

describe("arvore", () => {
  it("novoIdNo: 12 chars base36", () => { expect(novoIdNo()).toMatch(/^[0-9a-z]{12}$/); });
  it("adicionarNo respeita o lugar de cada tipo", () => {
    const a = adicionarNo(base(), "m2", { tipo: "licao", titulo: "nova" });
    expect(acharNo(a.arvore, a.id)?.tipo).toBe("licao");
    const b = adicionarNo(base(), "l1", { tipo: "pasta", titulo: "x" });
    expect(acharNo(b.arvore, b.id)?.tipo).toBe("pasta");
    expect(motivo(() => adicionarNo(base(), null, { tipo: "licao", titulo: "x" }))).toBe("lugar");
    expect(motivo(() => adicionarNo(base(), "m1", { tipo: "pasta", titulo: "x" }))).toBe("lugar");
    expect(motivo(() => adicionarNo(base(), "l1", { tipo: "modulo", titulo: "x" }))).toBe("lugar");
  });
  it("renomearNo devolve cópia", () => {
    const o = base(); const r = renomearNo(o, "l1", "novo");
    expect(acharNo(r, "l1")?.titulo).toBe("novo"); expect(acharNo(o, "l1")?.titulo).toBe("L");
  });
  it("removerNo lista os removidos e não muta", () => {
    const o = base(); const r = removerNo(o, "l1");
    expect(r.removidos.sort()).toEqual(["l1", "p1"]);
    expect(acharNo(r.arvore, "l1")).toBeNull(); expect(acharNo(o, "l1")).not.toBeNull();
  });
  it("moverNo mantém id e filhos; módulo em lição lança", () => {
    const r = moverNo(base(), "l1", "m2", 0);
    expect(acharNo(r, "m2")?.filhos[0].id).toBe("l1");
    expect(acharNo(r, "p1")).not.toBeNull();
    expect(motivo(() => moverNo(base(), "m1", "l1", 0))).toBe("lugar");
  });
  it("validarArvore sanitiza", () => {
    const t = validarArvore([{ id: "m", tipo: "modulo", titulo: "a".repeat(300), filhos: [] }, { tipo: "x" }]);
    expect(t).toHaveLength(1); expect(t[0].titulo).toHaveLength(120);
    expect(motivo(() => validarArvore("x"))).toBe("invalida");
    const grande = [{ id: "m", tipo: "modulo", titulo: "m", filhos: Array.from({ length: 20 }, (_, i) => ({ id: `l${i}`, tipo: "licao", titulo: "l", filhos: Array.from({ length: 20 }, (_, j) => ({ id: `p${i}-${j}`, tipo: "pasta", titulo: "p", filhos: [] })) })) }];
    expect(idsDosNos(validarArvore(grande)).size).toBe(200);
    expect(validarArvore(ESTUDO_EXEMPLO.arvore)).toEqual(ESTUDO_EXEMPLO.arvore);
  });
  it("primeiraLicao", () => { expect(primeiraLicao(ESTUDO_EXEMPLO.arvore)).toBe("l11"); expect(primeiraLicao([])).toBeNull(); });
});
