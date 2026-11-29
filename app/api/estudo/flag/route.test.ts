import { afterEach, describe, expect, it } from "vitest";
import { GET } from "./route";

afterEach(() => { delete process.env.ESTUDO_ARTEFATO; });
describe("GET /api/estudo/flag", () => {
  it("sem sessão, diz se está ligado", async () => {
    expect(await (await GET()).json()).toEqual({ ligado: false });
    process.env.ESTUDO_ARTEFATO = "1";
    expect(await (await GET()).json()).toEqual({ ligado: true });
  });
});
