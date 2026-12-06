import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("@/lib/mercado/flags", () => ({ mercadoCompleto: () => true }));
import { GET } from "./route";

afterEach(() => { delete process.env.ESTUDO_ARTEFATO; delete process.env.ESTUDO_CURSO; });
describe("GET /api/estudo/flag", () => {
  it("sem sessão, diz se está ligado (e se o curso do estudo está)", async () => {
    expect(await (await GET()).json()).toEqual({ ligado: false, curso: false });
    process.env.ESTUDO_ARTEFATO = "1";
    expect(await (await GET()).json()).toEqual({ ligado: true, curso: false });
    process.env.ESTUDO_CURSO = "1";
    expect(await (await GET()).json()).toEqual({ ligado: true, curso: true });
  });
});
