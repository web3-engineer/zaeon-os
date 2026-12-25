import { describe, it, expect, vi } from "vitest";
const m = vi.hoisted(() => ({ papel: null as null | { estudo: { arvore: unknown }; papel: string } }));
vi.mock("./server", () => ({ papelNoEstudo: async () => m.papel }));
import { anotarResultado, feitasNoEstudo, lerMapa, marcarLicao } from "./progressoAlunoServer";

const ARVORE = [{ id: "m1", tipo: "modulo", titulo: "M", filhos: [{ id: "l1", tipo: "licao", titulo: "L1", filhos: [] }, { id: "l2", tipo: "licao", titulo: "L2", filhos: [] }] }];
/** o banco só tem a conta "u1": ler outra conta não acha nada (pega leitura com o id errado) */
function banco(inicial: unknown = null) {
  let guardado = inicial;
  const update = vi.fn(async (a: { where: { id: string }; data: { progressoEstudos: unknown } }) => { guardado = a.data.progressoEstudos; return {}; });
  return { db: { user: { findUnique: vi.fn(async (a: { where: { id: string } }) => (a.where.id === "u1" ? { progressoEstudos: guardado } : null)), update } } as any, update, guardado: () => guardado };
}

describe("#926 — progresso do aluno (servidor)", () => {
  it("lerMapa: sem usuário ou com o banco falhando = vazio (a sala abre do mesmo jeito)", async () => {
    expect(await lerMapa(banco().db, "")).toEqual({});
    expect(await lerMapa({ user: { findUnique: async () => { throw new Error("x"); } } } as any, "u1")).toEqual({});
  });

  it("feitasNoEstudo: só as lições que ainda existem", () => {
    expect(feitasNoEstudo({ e1: { feitas: ["l1", "sumiu"], em: 1 } }, "e1", ARVORE)).toEqual(["l1"]);
    expect(feitasNoEstudo({}, "e1", "lixo")).toEqual([]);
  });

  it("qualquer papel marca o SEU progresso; grava na conta e devolve as feitas", async () => {
    m.papel = { estudo: { arvore: ARVORE }, papel: "leitor" };
    const b = banco({ outro: { feitas: ["z"], em: 1 } });
    expect(await marcarLicao(b.db, "e1", "u1", "l2", true, 50)).toEqual({ ok: true, feitas: ["l2"] });
    expect(b.update.mock.calls[0][0].where).toEqual({ id: "u1" });
    expect(b.guardado()).toEqual({ outro: { feitas: ["z"], em: 1 }, e1: { feitas: ["l2"], em: 50 } });
    expect(await marcarLicao(b.db, "e1", "u1", "l2", false, 60)).toEqual({ ok: true, feitas: [] });
    expect(b.db.user.findUnique.mock.calls.every((c: any[]) => c[0].where.id === "u1")).toBe(true);
  });

  it("o resultado da lição junta com o guardado e não mexe nas feitas nem nos outros estudos; marcar não apaga o resultado", async () => {
    m.papel = { estudo: { arvore: ARVORE }, papel: "leitor" };
    const outro = { feitas: ["z"], em: 1 };
    const b = banco({ outro, e1: { feitas: ["l1"], em: 2, licoes: { l1: { vistos: 6, total: 8, seg: 50, resp: { ab: 1 } } } } });
    expect((await anotarResultado(b.db, "e1", "u1", "l1", { vistos: 2, total: 8, seg: 90, resp: { ab: 0, cd: -1 } }, 50)).ok).toBe(true);
    const l1 = { vistos: 6, total: 8, seg: 90, resp: { ab: 1, cd: -1 } };
    expect(b.guardado()).toEqual({ outro, e1: { feitas: ["l1"], em: 50, licoes: { l1 } } });
    await marcarLicao(b.db, "e1", "u1", "l2", true, 60);
    expect(b.guardado()).toEqual({ outro, e1: { feitas: ["l1", "l2"], em: 60, licoes: { l1 } } });
    expect(await anotarResultado(b.db, "e1", "u1", "sumiu", l1)).toEqual({ ok: false, motivo: "invalida" });
  });

  it("a leitura falhou na hora de gravar = não grava (nunca apaga o progresso dos outros estudos)", async () => {
    m.papel = { estudo: { arvore: ARVORE }, papel: "dono" };
    const update = vi.fn();
    const db = { user: { findUnique: async () => { throw new Error("banco caiu"); }, update } } as any;
    expect(await marcarLicao(db, "e1", "u1", "l1", true)).toEqual({ ok: false, motivo: "falha" });
    expect(update).not.toHaveBeenCalled();
  });

  it("sem papel = nao_existe; lição fora da árvore = invalida; nada é gravado", async () => {
    const b = banco();
    m.papel = null;
    expect(await marcarLicao(b.db, "e1", "u1", "l1", true)).toEqual({ ok: false, motivo: "nao_existe" });
    m.papel = { estudo: { arvore: ARVORE }, papel: "dono" };
    expect(await marcarLicao(b.db, "e1", "u1", "m1", true)).toEqual({ ok: false, motivo: "invalida" });
    expect(await marcarLicao(b.db, "e1", "u1", "nao-tem", true)).toEqual({ ok: false, motivo: "invalida" });
    expect(b.update).not.toHaveBeenCalled();
  });
});
