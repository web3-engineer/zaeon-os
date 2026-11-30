import { describe, it, expect, afterEach, vi } from "vitest";
import { publicacaoOn, exigirPublicacao } from "./flags";
import { isCredentialType } from "@/lib/solana/credentials";
import { AURA } from "@/lib/aura/rules";

afterEach(() => vi.unstubAllEnvs());
const liga = (p: string, m: string, q: string) => { vi.stubEnv("PUBLICAR_VERIFICADO", p); vi.stubEnv("MENSAGENS", m); vi.stubEnv("QUEST_PROVA", q); };

describe("flag PUBLICAR_VERIFICADO (P4)", () => {
  it("desligada por padrão", () => {
    liga("", "", "");
    expect(publicacaoOn()).toBe(false);
    expect(exigirPublicacao()?.status).toBe(404);
  });
  it("só liga com as três: PUBLICAR_VERIFICADO + MENSAGENS + QUEST_PROVA", () => {
    liga("1", "1", "0");
    expect(publicacaoOn()).toBe(false);
    liga("1", "0", "1");
    expect(publicacaoOn()).toBe(false);
    liga("true", "1", "1");
    expect(publicacaoOn()).toBe(true);
    expect(exigirPublicacao()).toBeNull();
  });
  it("credencial study-published existe; AURA study_published = 50", () => {
    expect(isCredentialType("study-published")).toBe(true);
    expect((AURA as any).study_published).toBe(50);
  });
});
