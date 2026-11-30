/** Marketplace · a chamada ao programa zaeon_mercado (Anchor) montada sem SDK: discriminador, dados e contas. */
import { describe, it, expect } from "vitest";
import { createHash } from "node:crypto";
import { programaId, TESOURO_DO_PROGRAMA, discriminador, reciboDa, instrucaoComprarCurso, instrucaoComprarItem } from "./programa";
import { PROGRAMA_SISTEMA, novaChave } from "@/lib/solana/devnetTx";

const PROG = "9kNZtQXrRFap2qQa7Y4Ra2ML8tagkjG1yUTM9M1AFg2V";
const ID = "654f1a2b3c4d5e6f708192a3";
const C = novaChave().endereco, A = novaChave().endereco;

describe("programa", () => {
  it("programaId: do env MERCADO_PROGRAMA_ID; vazio ou inválido → null", () => {
    expect(programaId({ MERCADO_PROGRAMA_ID: PROG })).toBe(PROG);
    expect(programaId({})).toBeNull();
    expect(programaId({ MERCADO_PROGRAMA_ID: "lixo" })).toBeNull();
    expect(TESOURO_DO_PROGRAMA).toBe("88cajtC8Chh1tbR8aMnnkqXz9sQ73kqKmypkPakRHy59");
  });
  it("discriminador = sha256('global:<nome>')[0..8]", () => {
    expect([...discriminador("comprar_curso")]).toEqual([...createHash("sha256").update("global:comprar_curso").digest().subarray(0, 8)]);
  });
  it("reciboDa: o PDA [\"recibo\", comprador, id] — o mesmo que a CLI dá; outro comprador → outro recibo", () => {
    expect(reciboDa(TESOURO_DO_PROGRAMA, ID, PROG)).toBe("8UDgT7oTAhCcTDzCdR1vaDDG4KjMgRypkLTg7k8QQciM");
    expect(reciboDa(C, ID, PROG)).not.toBe(reciboDa(A, ID, PROG));
  });
  it("comprar_curso: dados = disc ‖ id (12) ‖ total u64 LE; contas comprador, autor, tesouro, recibo, sistema", () => {
    const i: any = instrucaoComprarCurso({ programa: PROG, comprador: C, autor: A, tesouro: TESOURO_DO_PROGRAMA, compraId: ID, total: 125_000_000n });
    expect(i.programa).toBe(PROG);
    expect([...i.dados]).toEqual([...discriminador("comprar_curso"), ...Buffer.from(ID, "hex"), ...Buffer.from([0x40, 0x59, 0x73, 0x07, 0, 0, 0, 0])]);
    expect(i.contas).toEqual([
      { chave: C, assina: true, escreve: true }, { chave: A, assina: false, escreve: true }, { chave: TESOURO_DO_PROGRAMA, assina: false, escreve: true },
      { chave: reciboDa(C, ID, PROG), assina: false, escreve: true }, { chave: PROGRAMA_SISTEMA, assina: false, escreve: false },
    ]);
  });
  it("comprar_item: sem autor", () => {
    const i: any = instrucaoComprarItem({ programa: PROG, comprador: C, tesouro: TESOURO_DO_PROGRAMA, compraId: ID, total: 1n });
    expect([...i.dados.subarray(0, 8)]).toEqual([...discriminador("comprar_item")]);
    expect(i.contas.map((c: any) => c.chave)).toEqual([C, TESOURO_DO_PROGRAMA, reciboDa(C, ID, PROG), PROGRAMA_SISTEMA]);
  });
  it("id que não é ObjectId → erro (o recibo é dos 12 bytes do id)", () => {
    expect(() => instrucaoComprarItem({ programa: PROG, comprador: C, tesouro: TESOURO_DO_PROGRAMA, compraId: "k1", total: 1n })).toThrow();
  });
});
