/**
 * devnetTx · a instrução GENÉRICA (chamar um programa, como o zaeon_mercado) e o PDA, sem SDK.
 * A ordem das contas e o cabeçalho seguem a Solana: assinam+escrevem, assinam, escrevem, só leitura (programas no fim).
 */
import { describe, it, expect } from "vitest";
import { montarMensagem, acharPda, naCurva, base58, deBase58, compactU16, novaChave, PROGRAMA_MEMO, PROGRAMA_SISTEMA, type Instrucao } from "./devnetTx";

/** a montagem ANTIGA (só transferir + memo), copiada como referência: o caminho de hoje não pode mudar um byte */
function montarAntiga(pagador: string, blockhash: string, ins: readonly ({ memo: string } | { transferir: { para: string; lamports: bigint } })[]): Uint8Array {
  const destinos = [...new Set(ins.flatMap((i) => ("transferir" in i ? [i.transferir.para] : [])))].filter((d) => d !== pagador);
  const programas = [...new Set(ins.map((i) => ("memo" in i ? PROGRAMA_MEMO : PROGRAMA_SISTEMA)))];
  const contas = [pagador, ...destinos, ...programas], idx = (k: string) => contas.indexOf(k);
  const bytes: number[] = [1, 0, programas.length, ...compactU16(contas.length)];
  for (const c of contas) bytes.push(...deBase58(c));
  bytes.push(...deBase58(blockhash), ...compactU16(ins.length));
  for (const i of ins) {
    if ("memo" in i) { const d = Buffer.from(i.memo, "utf8"); bytes.push(idx(PROGRAMA_MEMO), ...compactU16(0), ...compactU16(d.length), ...d); }
    else { const d = Buffer.alloc(12); d.writeUInt32LE(2, 0); d.writeBigUInt64LE(i.transferir.lamports, 4); bytes.push(idx(PROGRAMA_SISTEMA), ...compactU16(2), idx(pagador), idx(i.transferir.para), ...compactU16(12), ...d); }
  }
  return Uint8Array.from(bytes);
}

const BH = base58(new Uint8Array(32).fill(7));
const P = novaChave().endereco, A = novaChave().endereco, T = novaChave().endereco, PROG = "9kNZtQXrRFap2qQa7Y4Ra2ML8tagkjG1yUTM9M1AFg2V";

describe("montarMensagem", () => {
  it("transferir + memo: byte a byte igual à montagem de antes (o caminho de hoje não muda)", () => {
    const ins: Instrucao[] = [{ transferir: { para: A, lamports: 112_500_000n } }, { transferir: { para: T, lamports: 12_500_000n } }, { memo: "zaeon:compra:abc" }];
    expect([...montarMensagem(P, BH, ins)]).toEqual([...montarAntiga(P, BH, ins as any)]);
    const so: Instrucao[] = [{ transferir: { para: T, lamports: 5n } }, { memo: "x" }];
    expect([...montarMensagem(P, BH, so)]).toEqual([...montarAntiga(P, BH, so as any)]);
  });
  it("instrução genérica: pagador 1º, depois quem escreve, depois só leitura e o programa; cabeçalho [1,0,2]", () => {
    const REC = novaChave().endereco;
    const dados = Uint8Array.from([1, 2, 3]);
    const msg = montarMensagem(P, BH, [{
      programa: PROG,
      contas: [
        { chave: P, assina: true, escreve: true }, { chave: A, assina: false, escreve: true }, { chave: T, assina: false, escreve: true },
        { chave: REC, assina: false, escreve: true }, { chave: PROGRAMA_SISTEMA, assina: false, escreve: false },
      ],
      dados,
    }]);
    expect([...msg.slice(0, 3)]).toEqual([1, 0, 2]);
    expect(msg[3]).toBe(6);   // 6 contas, sem repetir o pagador
    const contas = Array.from({ length: 6 }, (_, i) => base58(msg.slice(4 + 32 * i, 4 + 32 * (i + 1))));
    expect(contas).toEqual([P, A, T, REC, PROGRAMA_SISTEMA, PROG]);
    const resto = [...msg.slice(4 + 32 * 6 + 32)];   // depois do blockhash
    expect(resto).toEqual([1, /* programa */ 5, /* 5 contas */ 5, 0, 1, 2, 3, 4, /* dados */ 3, 1, 2, 3]);
  });
  it("uma conta que aparece como leitura e como escrita vira escrita (o papel mais forte vence)", () => {
    const msg = montarMensagem(P, BH, [
      { programa: PROG, contas: [{ chave: A, assina: false, escreve: false }], dados: new Uint8Array() },
      { programa: PROG, contas: [{ chave: A, assina: false, escreve: true }], dados: new Uint8Array() },
    ]);
    expect([...msg.slice(0, 3)]).toEqual([1, 0, 1]);   // só o programa é leitura
    expect(base58(msg.slice(4 + 32, 4 + 64))).toBe(A);
  });
  it("uma conta inválida é recusada", () => {
    expect(() => montarMensagem(P, BH, [{ programa: PROG, contas: [{ chave: "lixo", assina: false, escreve: true }], dados: new Uint8Array() }])).toThrow();
  });
});

describe("acharPda (igual ao `solana find-program-derived-address`)", () => {
  it("o recibo da compra 654f1a2b3c4d5e6f708192a3", () => {
    const id = Uint8Array.from(Buffer.from("654f1a2b3c4d5e6f708192a3", "hex"));
    expect(acharPda([Buffer.from("recibo"), id], PROG)).toEqual({ endereco: "HEGXp2yfQ2oBXs2FuEooALYQovSxJhUC146sKfA4ix9h", bump: 254 });
  });
  it("o recibo da compra 0909…09", () => {
    expect(acharPda([Buffer.from("recibo"), new Uint8Array(12).fill(9)], PROG).endereco).toBe("122NPqZEHzYf9Fe3cgPufy5azw63yVNaWS8xGX2HgXwe");
  });
  it("uma chave pública de verdade está NA curva; o PDA achado não", () => {
    for (let i = 0; i < 5; i++) expect(naCurva(deBase58(novaChave().endereco))).toBe(true);
    expect(naCurva(deBase58("HEGXp2yfQ2oBXs2FuEooALYQovSxJhUC146sKfA4ix9h"))).toBe(false);
  });
});
