import { describe, it, expect, vi } from "vitest";
import { rodarRevisao, estadoDaRevisao, ABANDONO_MS } from "./rodar";

/** um prisma de mentira: ChatTurn de prod + a tabela da revisão */
function prismaFalso(turnos: any[]) {
  const revisoes = new Map<string, any>();
  return {
    revisoes,
    chatTurn: {
      findMany: vi.fn(async ({ where }: any) => {
        if (where.scopeId) return turnos.filter((t) => t.scopeId === where.scopeId && t.createdAt < where.createdAt.lt).sort((a, b) => b.createdAt - a.createdAt);
        return turnos.filter((t) => t.status === "done");
      }),
    },
    revisaoRoteamento: {
      update: vi.fn(async ({ where, data }: any) => { revisoes.set(where.id, { ...(revisoes.get(where.id) ?? {}), ...data }); }),
      findUnique: vi.fn(async ({ where }: any) => revisoes.get(where.id) ?? null),
    },
  };
}

const t0 = new Date("2026-12-07T18:39:00Z"), t1 = new Date("2026-12-07T18:40:00Z");
// a conversa do dono, como ficou gravada (com a rota que o kNN deu)
const TURNOS = [
  { id: "a1", userId: "u1", surface: "estudos", scopeId: "s1", status: "done", createdAt: t0, prompt: "voce consegue ler documentos",
    rota: { intent: "duvida_rapida", via: "knn" }, answer: { mode: "structured", answer: { nucleo: "Sim, consigo ler documentos fornecidos." } } },
  { id: "a2", userId: "u1", surface: "estudos", scopeId: "s1", status: "done", createdAt: t1, prompt: "e buscar na internet?",
    rota: { intent: "pesquisar_fontes", via: "knn", textoRoteado: "voce consegue ler documentos e buscar na internet?" },
    answer: { mode: "structured", answer: { nucleo: "A base de documentos fornecida não contém…" } } },
];

describe("rodarRevisao (ponta a ponta, sem rede)", () => {
  it("a noite que teria achado o defeito do dono: propõe, sonda, o juiz confirma nas 2 ordens e sai um exemplo", async () => {
    const prisma = prismaFalso(TURNOS);
    const sonda = vi.fn(async ({ intent }: any) => (intent === "sobre_a_aura" ? "Sim, busco na internet: peça 'busca sobre X'." : "Papers por ano — e buscar na internet"));
    const ia = vi.fn(async (system: string, user: string, phase: string): Promise<any> => {
      if (phase === "propor") return user.includes("e buscar na internet?") ? { intent: "sobre_a_aura", motivo: "pergunta sobre a Aura" } : { intent: "duvida_rapida" };
      if (phase === "juiz") { const a = user.split("=== RESPOSTA A ===")[1]!.split("=== RESPOSTA B ===")[0]!; return { escolha: a.includes("Sim, busco") ? "A" : "B" }; }
      if (phase === "refletir") return { exemplo: "você consegue pesquisar na web?", cue: "pergunta sobre capacidade, sem tema", confianca: "alta" };
      throw new Error(phase);
    });
    const replay = vi.fn(async () => ({ total: 16, passaram: 15, falhas: [{ id: "capacidade-geral", esperado: "sobre_a_aura" as const, obtido: "duvida_rapida" as const, via: "knn" }] }));
    await rodarRevisao("r1", { prisma, ia: ia as any, sonda, replay, env: { REVISAO_N: "10" }, agora: () => new Date("2026-12-08T06:30:00Z") });

    const r = prisma.revisoes.get("r1");
    expect(r.status).toBe("pronta");
    expect(r.resumo.vereditos.rota_errada).toBe(1);
    expect(r.resumo.trocasConfirmadas).toEqual({ "pesquisar_fontes→sobre_a_aura": 1 });
    expect(r.propostas).toEqual([{ intent: "sobre_a_aura", exemplo: "você consegue pesquisar na web?", cue: "pergunta sobre capacidade, sem tema", confianca: "alta", turnoId: "a2", intentAntes: "pesquisar_fontes" }]);
    // o replay ao vivo dos casos confirmados vai no resumo (só ids e intenções)
    expect(replay).toHaveBeenCalledOnce();
    expect(r.resumo.replay).toMatchObject({ total: 16, passaram: 15, falhas: [{ id: "capacidade-geral", obtido: "duvida_rapida" }] });
    // o propositor e o juiz viram a CONVERSA (a pergunta anterior), não só a última mensagem
    const userDoPropositor = ia.mock.calls.find((c) => c[2] === "propor" && String(c[1]).includes("buscar na internet"))![1];
    expect(userDoPropositor).toContain("PESSOA: voce consegue ler documentos");
    // sonda em condições iguais: as DUAS intenções rodaram, com o histórico
    expect(sonda.mock.calls.map((c) => c[0].intent).sort()).toEqual(["pesquisar_fontes", "sobre_a_aura"]);
    expect(sonda.mock.calls[0]![0].historico[0]).toEqual({ role: "user", text: "voce consegue ler documentos" });
    // concordou = manter a base: o 1º turno não foi sondado
    expect(r.casos.find((c: any) => c.turnoId === "a1")).toMatchObject({ intentProposta: null, sondado: false });
  });

  it("erro num caso fica no caso; a rodada termina", async () => {
    const prisma = prismaFalso(TURNOS);
    const ia = vi.fn(async () => { throw new Error("429"); });
    const replay = async () => { throw new Error("embedding fora"); };
    await rodarRevisao("r2", { prisma, ia: ia as any, sonda: vi.fn(), replay, env: {}, agora: () => new Date("2026-12-08T06:30:00Z") });
    const r = prisma.revisoes.get("r2");
    expect(r.status).toBe("pronta");
    expect(r.casos.every((c: any) => c.erro === "429")).toBe(true);
    expect(r.propostas).toEqual([]);
    expect(r.resumo.replay).toEqual({ erro: "embedding fora" }); // replay que caiu não derruba a revisão
  });

  it("o estado devolvido NUNCA traz os casos (texto dos turnos); rodada velha 'rodando' = abandonada", async () => {
    const prisma = prismaFalso([]);
    prisma.revisoes.set("r3", { status: "rodando", semente: "2026-12-08", createdAt: new Date(0), casos: [{ prompt: "segredo" }] });
    const e = await estadoDaRevisao(prisma, "r3", new Date(ABANDONO_MS + 1));
    expect(e).toMatchObject({ status: "abandonada" });
    expect(JSON.stringify(e)).not.toContain("segredo");
  });
});
