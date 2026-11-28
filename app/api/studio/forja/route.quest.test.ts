/** P3 · /api/studio/forja: o curso-TRILHA sai SEM gabarito (o navegador nunca vê a resposta certa). */
import { describe, it, expect, vi, afterEach } from "vitest";

vi.mock("@/lib/studio/auth", () => ({ studioUid: async () => "a".repeat(24) }));
vi.mock("@/src/lib/ratelimit", () => ({ guard: async () => ({ ok: true }) }));
vi.mock("@/lib/forja/cardsLocal", () => ({ cardsCacheados: async () => [] }));
vi.mock("@/src/lib/prisma", () => ({
  prisma: { studioArtifact: { findFirst: async () => null, create: async ({ data }: any) => ({ id: "art1", ...data }) } },
}));

import { POST } from "./route";

const abrir = (cursoId: string) => POST(new Request("http://x/api/studio/forja", { method: "POST", body: JSON.stringify({ cursoId }), headers: { "content-type": "application/json" } }));
afterEach(() => vi.unstubAllEnvs());

describe("POST /api/studio/forja · curso-trilha", () => {
  it("com QUEST_PROVA: nada de gabarito no JSON, e meta.quest = true", async () => {
    vi.stubEnv("QUEST_PROVA", "1");
    const r = await abrir("solana-basico");
    expect(r.status).toBe(200);
    const texto = await r.text();
    for (const k of ['"correta"', '"explicacao"', '"aceitas"', '"desafio"', '"sandbox"']) expect(texto).not.toContain(k);
    const j = JSON.parse(texto);
    expect(j.meta.quest).toBe(true);
    expect(Object.keys(j.meta.licoesPorNo)).toHaveLength(10);
    expect(j.meta.licoesPorNo["mod:0"].prova[0]).toMatchObject({ tipo: "escolha", opcoes: expect.any(Array) });
  });
  it("sem QUEST_PROVA: o curso-trilha não existe (404)", async () => {
    vi.stubEnv("QUEST_PROVA", "0");
    expect((await abrir("solana-basico")).status).toBe(404);
  });
  it("curso normal não muda (ainda leva o gabarito pro quiz do cliente)", async () => {
    const texto = await (await abrir("quiz")).text();
    expect(texto).toContain('"correta"');
    expect(JSON.parse(texto).meta.quest).toBeUndefined();
  });
});
