/** O 3D do fim do módulo: o modelo escreve a descrição, o parser confere, e o registro guarda uma por módulo. */
import { describe, expect, it, vi } from "vitest";
import type { GenJson } from "@/lib/map/gatekeeper";
import {
  SYSTEM_DA_CENA, TEMPO_DA_CENA, TEMPO_DA_CENA_DA_LICAO, criarVisualDoModulo, enderecoDoVisualGerado, gerarCena3D, gerarCenaDaLicao, pedidoDaCenaDaLicao, lerEnderecoDoVisualGerado, pedidoDaCena, visual3dLigado,
  visualGeradoDoEndereco, visuaisDoEstudo, type Visual3DDb, type Visual3DRow,
} from "./visual3d";
import { TIPOS_DE_FORMA } from "@/lib/visual3d/cena";

const forma = { tipo: "esfera", em: [0, 0, 0], gira: [0, 0, 0], tam: [1, 1, 1], cor: "#c0392b" };
const BOA = { titulo: "Coração", resumo: "Gire e toque.", vistas: [{ id: "fora", nome: "Por fora" }], partes: ["a", "b", "c"].map((id) => ({ id, nome: id, texto: "O que faz.", vista: "fora", formas: [forma] })) };
const PEDIDO = { estudo: "Sistema cardiovascular", modulo: "Fundamento", licoes: [{ titulo: "As quatro câmaras", objetivo: "átrios e ventrículos" }, { titulo: "Válvulas" }] };
const ID = "a".repeat(24), CHAVE = "AbCdEfGh12345678";

function banco(inicio: Visual3DRow[] = []) {
  const linhas = [...inicio];
  const db: Visual3DDb = { estudoVisual3D: {
    findFirst: vi.fn(async ({ where }) => linhas.find((l) => l.estudoId === where.estudoId && l.noId === where.noId) ?? null),
    findUnique: vi.fn(async ({ where }) => linhas.find((l) => l.id === where.id) ?? null),
    findMany: vi.fn(async ({ where }) => linhas.filter((l) => l.estudoId === where.estudoId)),
    create: vi.fn(async ({ data }) => { const l = { id: ID, ...data }; linhas.push(l); return l; }),
  } };
  return { db, linhas };
}

describe("o pedido ao modelo", () => {
  it("o sistema ensina o formato, as vistas e todas as formas; o pedido leva o estudo, o módulo e as lições (nada da pessoa)", () => {
    for (const t of TIPOS_DE_FORMA) expect(SYSTEM_DA_CENA).toContain(t);
    expect(SYSTEM_DA_CENA).toContain("NÃO escreve código");
    expect(SYSTEM_DA_CENA).toContain(`"vistas"`);
    const u = pedidoDaCena(PEDIDO);
    expect(u).toContain("Estudo: Sistema cardiovascular");
    expect(u).toContain("Módulo que acabou: Fundamento");
    expect(u).toContain("- As quatro câmaras: átrios e ventrículos");
    expect(u).toContain("- Válvulas");
  });
  it("só com ESTUDO_VISUAL3D=1", () => {
    expect(visual3dLigado({ ESTUDO_VISUAL3D: "1" })).toBe(true);
    expect(visual3dLigado({ ESTUDO_VISUAL3D: "0" })).toBe(false);
    expect(visual3dLigado({})).toBe(false);
  });
});

describe("gerarCena3D", () => {
  it("descrição boa de primeira: uma chamada", async () => {
    const gen = vi.fn(async () => BOA) as unknown as GenJson;
    expect((await gerarCena3D(gen, PEDIDO))?.titulo).toBe("Coração");
    expect(gen).toHaveBeenCalledTimes(1);
  });
  it("recusada volta UMA vez com os motivos; consertada, passa", async () => {
    const ruim = { ...BOA, partes: BOA.partes.map((p, i) => (i ? p : { ...p, formas: [{ ...forma, tipo: "malha" }] })) };
    const gen = vi.fn().mockResolvedValueOnce(ruim).mockResolvedValueOnce(BOA);
    expect(await gerarCena3D(gen as unknown as GenJson, PEDIDO)).not.toBeNull();
    expect(gen).toHaveBeenCalledTimes(2);
    expect(String(gen.mock.calls[1]![1])).toContain("foi recusada");
    expect(String(gen.mock.calls[1]![1])).toContain("tipo de forma desconhecido");
    expect(String(gen.mock.calls[0]![1])).not.toContain("foi recusada");
  });
  it("duas recusas, ou o modelo caiu: fica sem 3D (null), sem lançar", async () => {
    const gen = vi.fn(async () => ({ titulo: "x" }));
    expect(await gerarCena3D(gen as unknown as GenJson, PEDIDO)).toBeNull();
    expect(gen).toHaveBeenCalledTimes(2);
    expect(await gerarCena3D((async () => { throw new Error("caiu"); }) as unknown as GenJson, PEDIDO)).toBeNull();
  });
});

describe("guardar e achar", () => {
  it("um por módulo: cria com chave ao acaso; pedir de novo devolve o que existe, sem chamar o modelo", async () => {
    const { db, linhas } = banco();
    const gen = vi.fn(async () => BOA) as unknown as GenJson;
    const v = await criarVisualDoModulo({ db, gen }, { ...PEDIDO, estudoId: "e1", noId: "m1" });
    expect(v?.titulo).toBe("Coração");
    expect(v?.chave).toMatch(/^[A-Za-z0-9_-]{16}$/);
    expect((linhas[0]!.cena as { partes: unknown[] }).partes).toHaveLength(3);
    const de_novo = await criarVisualDoModulo({ db, gen }, { ...PEDIDO, estudoId: "e1", noId: "m1" });
    expect(de_novo?.id).toBe(v?.id);
    expect(gen).toHaveBeenCalledTimes(1);
    expect(linhas).toHaveLength(1);
  });
  it("sem descrição válida não grava nada; se outro worker gravou junto (índice único), lê o que ficou", async () => {
    const a = banco();
    expect(await criarVisualDoModulo({ db: a.db, gen: (async () => ({})) as unknown as GenJson }, { ...PEDIDO, estudoId: "e1", noId: "m1" })).toBeNull();
    expect(a.db.estudoVisual3D.create).not.toHaveBeenCalled();
    const b = banco();
    const doOutro: Visual3DRow = { id: ID, estudoId: "e1", noId: "m1", chave: CHAVE, titulo: "Do outro", resumo: "r", cena: BOA };
    (b.db.estudoVisual3D.create as ReturnType<typeof vi.fn>).mockImplementationOnce(async () => { b.linhas.push(doOutro); throw new Error("E11000 duplicate key"); });
    expect((await criarVisualDoModulo({ db: b.db, gen: (async () => BOA) as unknown as GenJson }, { ...PEDIDO, estudoId: "e1", noId: "m1" }))?.titulo).toBe("Do outro");
  });
  it("o endereço público é id + chave; qualquer coisa fora do formato não vira consulta", () => {
    expect(enderecoDoVisualGerado({ id: ID, chave: CHAVE })).toBe(`/visual/e/${ID}-${CHAVE}`);
    expect(lerEnderecoDoVisualGerado(`${ID}-${CHAVE}`)).toEqual({ id: ID, chave: CHAVE });
    for (const x of [ID, `${ID}-`, `${ID}-curta`, `${"g".repeat(24)}-${CHAVE}`, `${ID}_${CHAVE}`, `${ID}-${CHAVE}x`, `../${ID}-${CHAVE}`, "", null, 12, { $ne: 1 }]) expect(lerEnderecoDoVisualGerado(x)).toBeNull();
  });
  it("a página pública só abre com a chave certa, e a descrição guardada passa pelo parser de novo", async () => {
    const { db } = banco([{ id: ID, estudoId: "e1", noId: "m1", chave: CHAVE, titulo: "Coração", resumo: "r", cena: { ...BOA, extra: "<script>" } }]);
    const v = await visualGeradoDoEndereco(db, `${ID}-${CHAVE}`);
    expect(v?.endereco).toBe(`/visual/e/${ID}-${CHAVE}`);
    expect(Object.keys(v!.cena).sort()).toEqual(["partes", "resumo", "titulo", "vistas"]);
    expect(await visualGeradoDoEndereco(db, `${ID}-${"x".repeat(16)}`)).toBeNull();
    expect(await visualGeradoDoEndereco(db, `${"b".repeat(24)}-${CHAVE}`)).toBeNull();
    expect(await visualGeradoDoEndereco(db, "peixe-osseo")).toBeNull();
    const estragado = banco([{ id: ID, estudoId: "e1", noId: "m1", chave: CHAVE, titulo: "x", resumo: "r", cena: { titulo: "x" } }]);
    expect(await visualGeradoDoEndereco(estragado.db, `${ID}-${CHAVE}`)).toBeNull();
  });
  it("a lista do estudo leva só o módulo, o título, o resumo e o endereço (nada da descrição nem do dono)", async () => {
    const { db } = banco([{ id: ID, estudoId: "e1", noId: "m1", chave: CHAVE, titulo: "Coração", resumo: "r", cena: BOA }, { id: "c".repeat(24), estudoId: "e2", noId: "m9", chave: CHAVE, titulo: "Outro", resumo: "r", cena: BOA }]);
    expect(await visuaisDoEstudo(db, "e1")).toEqual([{ noId: "m1", titulo: "Coração", resumo: "r", endereco: `/visual/e/${ID}-${CHAVE}` }]);
  });
});

describe("a cena de uma lição (o painel ao lado do texto)", () => {
  const LICAO = { estudo: "Botânica", licao: "A flor", oQue: "flor de angiosperma em corte", partes: ["pétala", "estame"], texto: "A pétala atrai o polinizador.\n\n\n\nO estame produz o pólen." };
  it("o pedido leva o que modelar, as partes citadas, a lição e o tamanho menor; nada da pessoa", () => {
    const p = pedidoDaCenaDaLicao(LICAO);
    expect(p).toContain("O que modelar: flor de angiosperma em corte");
    expect(p).toContain("pétala, estame");
    expect(p).toContain("de 5 a 10 partes e no máximo 70 formas");
    expect(p).toContain("A pétala atrai o polinizador.\n\nO estame produz o pólen.");
    expect(pedidoDaCenaDaLicao({ ...LICAO, oQue: "", partes: [] })).toContain("O que modelar: A flor");
  });
  it("usa o mesmo sistema e o mesmo parser do módulo, com o prazo menor; recusada volta uma vez com os motivos", async () => {
    const gen = vi.fn().mockResolvedValueOnce({ titulo: "Flor" }).mockResolvedValueOnce(BOA);
    const cena = await gerarCenaDaLicao(gen as unknown as GenJson, LICAO);
    expect(cena?.titulo).toBe("Coração");
    expect(gen).toHaveBeenCalledTimes(2);
    expect(gen.mock.calls[0]![0]).toBe(SYSTEM_DA_CENA);
    expect(gen.mock.calls[0]![2]).toMatchObject({ timeoutMs: TEMPO_DA_CENA_DA_LICAO });
    expect(TEMPO_DA_CENA_DA_LICAO).toBeLessThan(TEMPO_DA_CENA);
    expect(gen.mock.calls[1]![1]).toContain("foi recusada");
  });
  it("o modelo caiu ou errou duas vezes: null (a lição segue com os outros visuais)", async () => {
    expect(await gerarCenaDaLicao((async () => { throw new Error("caiu"); }) as unknown as GenJson, LICAO)).toBeNull();
    expect(await gerarCenaDaLicao((async () => ({})) as unknown as GenJson, LICAO)).toBeNull();
  });
});
