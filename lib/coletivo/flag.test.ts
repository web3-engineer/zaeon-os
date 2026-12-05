import { afterEach, describe, expect, it, vi } from "vitest";

// em prod o canal do Escritório vem EMBUTIDO no build (escritorioCowork), não do env de runtime
const canal = vi.hoisted(() => ({ ligado: false }));
vi.mock("@/lib/canal/flags", () => ({ escritorioCowork: () => canal.ligado }));
vi.mock("@/lib/mensagens/flags", () => ({ mensagensOn: () => false }));

import { coletivoOn } from "./flag";

afterEach(() => { canal.ligado = false; delete process.env.ESTUDO_COLETIVO; });

describe("coletivoOn", () => {
  it("liga com ESTUDO_COLETIVO=1 e o canal do Escritório ligado", () => {
    expect(coletivoOn({ ESTUDO_COLETIVO: "1", NEXT_PUBLIC_ESCRITORIO_COWORK: "1" })).toBe(true);
    expect(coletivoOn({ ESTUDO_COLETIVO: "1", MENSAGENS: "1" })).toBe(true);
  });
  it("sem canal ligado, fica desligada (o coletivo mora num canal)", () => {
    expect(coletivoOn({ ESTUDO_COLETIVO: "1" })).toBe(false);
  });
  it("sem a variável ou com 0, desligada", () => {
    expect(coletivoOn({ NEXT_PUBLIC_ESCRITORIO_COWORK: "1" })).toBe(false);
    expect(coletivoOn({ ESTUDO_COLETIVO: "0", NEXT_PUBLIC_ESCRITORIO_COWORK: "1" })).toBe(false);
  });
  it("PROD: o canal só existe no build (não no env de runtime) — com o env do processo, liga mesmo assim", () => {
    process.env.ESTUDO_COLETIVO = "1";
    delete process.env.NEXT_PUBLIC_ESCRITORIO_COWORK;
    canal.ligado = true;
    expect(coletivoOn()).toBe(true);
    canal.ligado = false;
    expect(coletivoOn()).toBe(false);
  });
  it("com o env do processo, quem manda é o canal (build): runtime dizendo 1 com o canal desligado NÃO liga a sala", () => {
    process.env.ESTUDO_COLETIVO = "1";
    process.env.NEXT_PUBLIC_ESCRITORIO_COWORK = "1";
    canal.ligado = false;
    expect(coletivoOn()).toBe(false);
    delete process.env.NEXT_PUBLIC_ESCRITORIO_COWORK;
  });
});
