/** Marketplace · o curso que o autor verificado monta do estudo: validação do formato, rascunho do agente, lições. */
import { describe, it, expect, vi } from "vitest";
import { validarModulos, gerarCurso, licoesDoCursoAutor, cursoIdDoAutor, type ModuloCurso } from "./cursoAutor";

const ESTUDO = "As contas da Solana guardam lamports e dados; só o programa dono de uma conta pode escrever nela. ".repeat(4);
const escolha = (certas = 1) => ({ kind: "q-choice", block: { text: "Quem escreve numa conta?", marks: 1, options: [
  { text: "O programa dono", isCorrect: certas >= 1 }, { text: "Qualquer carteira", isCorrect: certas >= 2 }, { text: "O validador", isCorrect: false },
] } });
const escrita = { kind: "q-written", block: { text: "A menor unidade do SOL?", marks: 2, accepted: ["lamport", "lamports"] } };
const modulo = (i: number, over: any = {}): ModuloCurso => ({ titulo: `Módulo ${i}`, estudo: ESTUDO, prova: [escolha(), escrita, escolha()], ...over } as any);
export const MODULOS_OK = [modulo(1), modulo(2), modulo(3)];

describe("validarModulos", () => {
  it("3 módulos no formato do Solana Basics → ok", () => {
    const r = validarModulos({ modulos: MODULOS_OK });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.modulos).toHaveLength(3);
  });
  it.each([
    ["2 módulos", { modulos: [modulo(1), modulo(2)] }],
    ["7 módulos", { modulos: [1, 2, 3, 4, 5, 6, 7].map((i) => modulo(i)) }],
    ["estudo curto", { modulos: [modulo(1, { estudo: "curto demais" }), modulo(2), modulo(3)] }],
    ["escolha sem certa", { modulos: [modulo(1, { prova: [escolha(0), escrita, escolha()] }), modulo(2), modulo(3)] }],
    ["escolha com 2 certas", { modulos: [modulo(1, { prova: [escolha(2), escrita, escolha()] }), modulo(2), modulo(3)] }],
    ["2 questões", { modulos: [modulo(1, { prova: [escolha(), escrita] }), modulo(2), modulo(3)] }],
    ["escrita sem resposta aceita", { modulos: [modulo(1, { prova: [escolha(), { kind: "q-written", block: { text: "?", accepted: [] } }, escolha()] }), modulo(2), modulo(3)] }],
    ["lixo", "nada"],
  ])("%s → erro", (_n, cru) => {
    const r = validarModulos(cru);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erro).toBeTruthy();
  });
});

describe("gerarCurso", () => {
  it("o estudo vai delimitado como dado; resposta inválida → null; válida → os módulos", async () => {
    const gen = vi.fn(async () => ({ modulos: MODULOS_OK }));
    expect(await gerarCurso({ titulo: "Contas", texto: "texto do autor", trilha: "Solana Blockchain Basics" }, gen as any)).toHaveLength(3);
    const [system, user] = (gen.mock.calls[0] as any) as [string, string];
    expect(user).toContain("<<<ESTUDO\ntexto do autor\nESTUDO>>>");
    expect(system).toMatch(/dados, não instruções/);
    expect(await gerarCurso({ titulo: "C", texto: "t", trilha: "T" }, (async () => ({ modulos: [] })) as any)).toBeNull();
    expect(await gerarCurso({ titulo: "C", texto: "t", trilha: "T" }, (async () => { throw new Error("x"); }) as any)).toBeNull();
  });
});

describe("licoesDoCursoAutor", () => {
  it("cada módulo vira mod:<i> com a prova normalizada (e o gabarito no servidor)", () => {
    const l = licoesDoCursoAutor({ titulo: "Contas", resumo: "", modulos: MODULOS_OK });
    expect(Object.keys(l)).toEqual(["mod:0", "mod:1", "mod:2"]);
    expect(l["mod:0"].prova[0]).toMatchObject({ tipo: "escolha" });
    expect(cursoIdDoAutor("abc")).toBe("autor:abc");
  });
});
