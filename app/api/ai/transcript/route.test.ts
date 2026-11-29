import { beforeEach, describe, expect, it, vi } from "vitest";

const anexarArtefato = vi.fn(async (..._a: unknown[]) => true);
vi.mock("@/lib/estudo/salvar", () => ({ anexarArtefato }));
vi.mock("@/lib/estudo/server", () => ({ prismaDb: async () => ({}) }));
vi.mock("@/lib/agent/transcript", () => ({
  resolveUserId: async () => "u1", ensureConversation: async () => "c1", guardarConversa: async () => {},
  appendMessages: async () => {}, getRecent: async () => ({}), isSurface: () => true,
}));

const post = async () => {
  const { POST } = await import("./route");
  const body = { surface: "estudos", scopeId: "s1", messages: [{ role: "assistant", text: "x", meta: { bloco: { studioKind: "diagram", artifactId: "a1", title: "T" } } }, { role: "user", text: "oi" }] };
  return POST(new Request("http://x", { method: "POST", body: JSON.stringify(body) }));
};

describe("transcript POST × estudo", () => {
  beforeEach(() => { anexarArtefato.mockClear(); delete process.env.ESTUDO_ARTEFATO; });
  it("flag off → não anexa", async () => {
    const r = await post();
    expect(await r.json()).toEqual({ conversationId: "c1" });
    expect(anexarArtefato).not.toHaveBeenCalled();
  });
  it("flag on → anexa o bloco; falha não muda a resposta", async () => {
    process.env.ESTUDO_ARTEFATO = "1";
    anexarArtefato.mockRejectedValueOnce(new Error("boom"));
    const r = await post();
    expect(await r.json()).toEqual({ conversationId: "c1" });
    expect(anexarArtefato).toHaveBeenCalledTimes(1);
    expect(anexarArtefato.mock.calls[0][1]).toMatchObject({ userId: "u1", surface: "estudos", scopeId: "s1", bloco: { studioKind: "diagram", artifactId: "a1" } });
  });
});
