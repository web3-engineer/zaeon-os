import { describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ session: null as { user: { email: string } } | null }));
vi.mock("next-auth", () => ({ getServerSession: async () => state.session }));
vi.mock("@/src/lib/auth", () => ({ authOptions: {} }));
vi.mock("next/navigation", () => ({ redirect: (url: string) => { throw new Error(`REDIRECT:${url}`); } }));

import ResearchLabLayout from "./layout";

describe("ResearchLabLayout", () => {
  it("redireciona visitantes ao login", async () => {
    state.session = null;
    await expect(ResearchLabLayout({ children: "conteúdo" })).rejects.toThrow("REDIRECT:/login?callbackUrl=%2Fresearch-lab");
  });
  it("permite acesso com sessão", async () => {
    state.session = { user: { email: "aluno@example.com" } };
    await expect(ResearchLabLayout({ children: "conteúdo" })).resolves.toBe("conteúdo");
  });
});
