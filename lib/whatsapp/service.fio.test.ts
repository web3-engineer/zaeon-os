/** C8 · o desvio do FIO no handleInbound: sem fio aberto, as chamadas são EXATAMENTE as de antes (T-FIO-2). */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const { m, anota } = vi.hoisted(() => {
  const m = { chamadas: [] as [string, unknown][], fio: null as any, fioChamado: 0 };
  const anota = (nome: string, r: unknown = null) => async (a?: unknown) => { m.chamadas.push([nome, a]); return r; };
  return { m, anota };
});
vi.mock("@/src/lib/prisma", () => ({ prisma: {
  whatsAppLink: {
    findFirst: anota("link.findFirst", { id: "l1", userId: "u1", phone: "+5585999990000", verified: true, optIn: true }),
    update: anota("link.update", {}), updateMany: anota("link.updateMany", { count: 1 }), findUnique: anota("link.findUnique", null),
  },
  whatsAppMessage: { create: anota("msg.create", {}) },
  user: { findUnique: anota("user.findUnique", null) },
} }));
vi.mock("./sender", () => ({ sendWhatsAppText: async (phone: string, text: string, _env: unknown, o: any) => { m.chamadas.push(["send", { phone, text, agentKey: o?.agentKey }]); return { ok: true }; } }));
vi.mock("./brain", () => ({ answerOnWhatsApp: async (a: unknown) => { m.chamadas.push(["brain", a]); return { text: "resposta do mentor", mentor: "aura" }; } }));
vi.mock("@/lib/conselho/deps.server", () => ({ responderNoFioReal: async (...a: unknown[]) => { m.fioChamado++; if (m.fio instanceof Error) throw m.fio; return typeof m.fio === "function" ? m.fio(...a) : m.fio; } }));
import { handleInbound } from "./service";

const AGORA = new Date("2026-12-12T15:00:00Z");
const msg = (text: string) => ({ phone: "+5585999990000", text, messageId: "w1", chipId: "c1" }) as never;
// o que muda de uma rodada para outra sem ser comportamento: o `new Date()` do `reply` (lastMsgAt) — mascarado; o idemKey do envio não entra no registro
const rodar = async (text: string) => {
  m.chamadas = []; m.fioChamado = 0;
  const r = await handleInbound(msg(text), AGORA);
  const chamadas = JSON.parse(JSON.stringify(m.chamadas));
  for (const c of chamadas) if (c[0] === "link.updateMany" && c[1]?.data?.lastMsgAt) c[1].data.lastMsgAt = "<agora>";
  return { r, chamadas };
};

beforeEach(() => { m.fio = null; delete process.env.ESTUDO_ACOMPANHAR_WHATSAPP; delete process.env.ZAEON_PROATIVA; });
afterEach(() => { delete process.env.ESTUDO_ACOMPANHAR_WHATSAPP; });

describe("handleInbound × fio do conselho", () => {
  it("T-FIO-2: flag ligada e SEM fio aberto → exatamente as mesmas chamadas de antes (snapshot), e o mentor responde", async () => {
    const antes = await rodar("travei no banco");
    expect(m.fioChamado).toBe(0); // flag desligada: nem pergunta
    expect(antes.chamadas.map((c: any) => c[0])).toEqual(["link.findFirst", "link.update", "msg.create", "user.findUnique", "brain", "send", "msg.create", "link.updateMany"]);
    process.env.ESTUDO_ACOMPANHAR_WHATSAPP = "1";
    const depois = await rodar("travei no banco");
    expect(m.fioChamado).toBe(1);
    expect(depois.chamadas).toEqual(antes.chamadas);
    expect(depois.r).toEqual(antes.r);
    expect(depois.r).toMatchObject({ action: "replied", reply: "resposta do mentor" });
  });
  it("T-FIO-1: com fio aberto quem responde é o padrinho (não o mentor) e o log de saída é conselho:fio", async () => {
    process.env.ESTUDO_ACOMPANHAR_WHATSAPP = "1";
    m.fio = vi.fn(async () => ({ texto: "Sem problema. Qual parte do banco travou?", agentKey: "nina", estudoId: "e", ferramenta: "explicar" }));
    const { r, chamadas } = await rodar("travei no banco");
    expect(m.fio).toHaveBeenCalledWith("u1", "travei no banco", AGORA);
    expect(r).toEqual({ action: "replied", userId: "u1", reply: "Sem problema. Qual parte do banco travou?", sent: true });
    expect(chamadas.some((c: any) => c[0] === "brain")).toBe(false);
    expect(chamadas.find((c: any) => c[0] === "send")[1]).toMatchObject({ text: "Sem problema. Qual parte do banco travou?", agentKey: "nina" });
    const logs = chamadas.filter((c: any) => c[0] === "msg.create").map((c: any) => [c[1].data.dir, c[1].data.kind]);
    expect(logs).toEqual([["in", "chat"], ["out", "conselho:fio"]]);
  });
  it("T-FIO-4: PARE continua desligando TUDO, mesmo com fio aberto (o fio nem é consultado)", async () => {
    process.env.ESTUDO_ACOMPANHAR_WHATSAPP = "1";
    m.fio = { texto: "x?", agentKey: "nina" };
    const { r, chamadas } = await rodar("PARE");
    expect(r.action).toBe("stopped"); expect(m.fioChamado).toBe(0);
    expect(chamadas.filter((c: any) => c[0] === "link.update").map((c: any) => c[1].data)).toContainEqual({ optIn: false });
  });
  it("o conselho quebrou (erro ao montar as dependências) → o mentor responde como sempre", async () => {
    process.env.ESTUDO_ACOMPANHAR_WHATSAPP = "1";
    m.fio = new Error("banco fora");
    const { r, chamadas } = await rodar("oi");
    expect(r).toMatchObject({ action: "replied", reply: "resposta do mentor" });
    expect(chamadas.some((c: any) => c[0] === "brain")).toBe(true);
  });
});
