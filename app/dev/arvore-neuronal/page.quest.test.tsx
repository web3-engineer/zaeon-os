/** P3: a prévia de dev da Árvore Neuronal nunca serve um curso-TRILHA (mandaria o gabarito pro navegador). */
import { describe, it, expect, vi, afterEach } from "vitest";

vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("NOT_FOUND"); } }));
vi.mock("./Previa", () => ({ default: () => null }));

import Page from "./page";

afterEach(() => vi.unstubAllEnvs());

describe("/dev/arvore-neuronal × curso-trilha", () => {
  it("?curso=solana-basico com QUEST_PROVA → 404", async () => {
    vi.stubEnv("ARVORE_NEURONAL_DEMO", "1");
    vi.stubEnv("QUEST_PROVA", "1");
    await expect(async () => Page({ searchParams: { curso: "solana-basico" } } as any)).rejects.toThrow("NOT_FOUND");
  });
});
