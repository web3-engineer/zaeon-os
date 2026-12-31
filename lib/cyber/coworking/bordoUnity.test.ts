import { describe, expect, it } from "vitest";
import { sanitizarPose } from "@/server/colyseus/src/regras";
import { poseMudou } from "@/lib/lounge3d/pose";
import type { Presenca } from "@/lib/lounge3d/tipos";
import { corDaArmadura } from "@/lib/cyber/cores";
import { TRAJE_FUNDADOR, alturaNaNave, genteABordo, lerRecadoDaNave, poseDaNave, vizinhosNaNave, volumeDaVoz, type LugarNave, type PoseNave } from "./bordoUnity";

const A = "a".repeat(24), B = "b".repeat(24), C = "c".repeat(24);
const pose: PoseNave = { evento: "pose", x: 4.95, z: -2, r: 90, andar: 2, sentado: false, anda: true };
const msg = (dados: unknown, type = "zaeon:nave") => ({ type, dados });

describe("a vida a bordo da nave em Unity", () => {
  it("lê a pose e os pedidos do jogo, e recusa o que não presta", () => {
    expect(lerRecadoDaNave(msg(pose))).toEqual(pose);
    expect(lerRecadoDaNave(msg({ evento: "abrir", o: "zaeon" }))).toEqual({ evento: "abrir", o: "zaeon" });
    for (const x of [null, "x", msg(pose, "outra"), msg({ ...pose, x: NaN }), msg({ ...pose, z: 900 }), msg({ ...pose, andar: 5 }), msg({ evento: "abrir", o: "cofre" }), msg({ evento: "portal" }), msg(null)]) expect(lerRecadoDaNave(x)).toBeNull();
  });
  it("a pose passa inteira pelas regras do servidor e chega igual no outro", () => {
    const s = sanitizarPose(poseDaNave(pose), false)!;
    expect(s.bordo).toEqual({ x: 4.95, z: -2, nivel: 0, esc: 1 }); expect(s.moving).toBe(true);
    const p: Presenca = { userId: B, name: "Bia", color: "#ffffff", x: s.x, z: s.z, facing: s.facing, moving: true, sit: false, bordo: { x: 4.95, z: -2, nivel: 0, esc: 1 } };
    expect(genteABordo([p], new Map(), A)).toEqual([{ id: B, nome: "Bia", cor: corDaArmadura(B), ela: false, x: 4.95, z: -2, r: 90, andar: 2, sentado: false, fala: false }]);
  });
  it("mudar de andar já vale um envio", () => { expect(poseMudou(poseDaNave(pose), poseDaNave({ ...pose, andar: 1 }))).toBe(true); });
  it("fica de fora quem sou eu e quem está na outra nave; o fundador vai de preto", () => {
    const p = (userId: string, bordo?: Presenca["bordo"]): Presenca => ({ userId, name: "x", color: "#ffffff", x: 0, z: 0, facing: 0, bordo });
    const g = genteABordo([p(C, { x: 0, z: 0, nivel: 1 }), p(A, { x: 0, z: 0, nivel: 0 }), p(B)], new Map([[C, { id: C, name: "Dono", fundador: true, personagem: { genero: "f" as const } }]]), A);
    expect(g.map((x) => [x.id, x.nome, x.cor, x.ela, x.andar])).toEqual([[C, "Dono", TRAJE_FUNDADOR, true, 1]]);
  });
  it("cada lugar só mostra quem está nele, com o andar certo, e em viagem não se vê ninguém", () => {
    const naRede = (userId: string, andar: 0 | 1 | 2 | 3 | 4, lugar: LugarNave): Presenca => ({ userId, name: "x", color: "#ffffff", ...poseDaNave({ ...pose, andar }, lugar) } as Presenca);
    const todos = [naRede(A, 2, "nave"), naRede(B, 3, "cosmica"), naRede(C, 0, "santuario")], ve = (l: LugarNave | null) => genteABordo(todos, new Map(), "eu", l).map((g) => [g.id, g.andar]);
    expect(ve("nave")).toEqual([[A, 2]]); expect(ve("cosmica")).toEqual([[B, 3]]); expect(ve("santuario")).toEqual([[C, 0]]); expect(ve(null)).toEqual([]);
    expect(lerRecadoDaNave({ type: "zaeon:nave", dados: { evento: "lugar", id: "maritima" } })).toEqual({ evento: "lugar", lugar: null });
    expect(alturaNaNave(3, 0, "cosmica")).toBe(11.2);
  });
  it("a voz conta a distância entre os andares e some longe", () => {
    expect(alturaNaNave(2, -1.9)).toBeCloseTo(2.65); expect(volumeDaVoz(1)).toBe(1); expect(volumeDaVoz(28)).toBe(0);
    const v = vizinhosNaNave({ ...pose, x: 0, z: 0, andar: 0 }, [{ id: B, nome: "Bia", cor: "", ela: false, x: 0, z: 0, r: 0, andar: 1, sentado: false, fala: true }]);
    expect(v.outros[0]).toMatchObject({ id: B, d: 5.3, falando: true });
  });
});
