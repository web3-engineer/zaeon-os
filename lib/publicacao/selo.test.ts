import { describe, it, expect } from "vitest";
import { provaPublicaDoSelo, concluidaEm } from "./selo";

describe("provaPublicaDoSelo", () => {
  const e = {
    pesquisa: { id: "p", slug: "contas", titulo: "Contas na Solana", autor: "Ana", cursoId: "solana-basico" },
    exame: { notas: [2, 2, 2, 1], updatedAt: new Date("2026-11-28T15:00:00Z"), perguntas: ["segredo?"], respostas: ["resposta"], comentarios: ["coment"] },
    trilhaConcluidaEm: new Date("2026-11-27T10:00:00Z"),
    credencial: { status: "issued", assetId: "Abc123", network: "devnet" },
  };
  it("o que é público: título, autor, trilha, datas, nota e a credencial com link do explorer", () => {
    expect(provaPublicaDoSelo(e)).toEqual({
      titulo: "Contas na Solana", autor: "Ana", trilha: "Solana Blockchain Basics",
      trilhaConcluidaEm: "2026-11-27T10:00:00.000Z", exameAprovadoEm: "2026-11-28T15:00:00.000Z", nota: "7/8",
      credencial: { status: "issued", explorer: "https://explorer.solana.com/address/Abc123?cluster=devnet" },
    });
  });
  it("nunca as perguntas, respostas ou comentários do exame", () => {
    const s = JSON.stringify(provaPublicaDoSelo(e));
    for (const k of ["segredo", "resposta", "coment"]) expect(s).not.toContain(k);
  });
  it("credencial ainda sem assetId / sem credencial → explorer null", () => {
    expect(provaPublicaDoSelo({ ...e, credencial: { status: "pending", assetId: null, network: "devnet" } }).credencial).toEqual({ status: "pending", explorer: null });
    expect(provaPublicaDoSelo({ ...e, credencial: null }).credencial).toEqual({ status: "nenhuma", explorer: null });
  });
});

describe("concluidaEm", () => {
  it("o momento em que o ÚLTIMO módulo foi aprovado pela primeira vez", () => {
    const d = (s: string) => new Date(s);
    expect(concluidaEm([
      { noId: "mod:0", createdAt: d("2026-11-20T00:00:00Z") }, { noId: "mod:0", createdAt: d("2026-11-25T00:00:00Z") },
      { noId: "mod:1", createdAt: d("2026-11-22T00:00:00Z") },
    ], ["mod:0", "mod:1"])?.toISOString()).toBe("2026-11-22T00:00:00.000Z");
    expect(concluidaEm([{ noId: "mod:0", createdAt: new Date() }], ["mod:0", "mod:1"])).toBeNull();
  });
});
