import { describe, it, expect, afterEach, vi } from "vitest";
import { mensagensOn, exigirMensagens } from "./flags";

afterEach(() => vi.unstubAllEnvs());

describe("flag MENSAGENS (runtime, servidor)", () => {
  it("desligada sem a variável ou com 0", () => {
    vi.stubEnv("MENSAGENS", "");
    expect(mensagensOn()).toBe(false);
    vi.stubEnv("MENSAGENS", "0");
    expect(mensagensOn()).toBe(false);
  });

  it("ligada com 1 ou true", () => {
    vi.stubEnv("MENSAGENS", "1");
    expect(mensagensOn()).toBe(true);
    vi.stubEnv("MENSAGENS", "true");
    expect(mensagensOn()).toBe(true);
  });

  it("exigirMensagens: 404 desligada, null ligada", () => {
    vi.stubEnv("MENSAGENS", "0");
    expect(exigirMensagens()?.status).toBe(404);
    vi.stubEnv("MENSAGENS", "1");
    expect(exigirMensagens()).toBeNull();
  });
});
