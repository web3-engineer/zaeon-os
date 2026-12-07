import { describe, it, expect, vi } from "vitest";

// O roteador real é a fronteira de rede (kNN/modelo). Aqui se mede o ADAPTADOR em cima dele: QUE TEXTO ele recebe.
const classifyMock = vi.fn(async (_t: string, _c?: unknown) => ({ intent: "sobre_a_aura", mode: "quick", academicMode: "flexible" }) as any);
vi.mock("@/lib/agent/router", () => ({ classify: (...a: any[]) => classifyMock(...(a as [string])) }));

import { buildHarnessDeps } from "@/lib/agent/aura-harness";
import { INTENTS } from "@/lib/agent/contracts";
import type { TrajectoryState } from "@/lib/agent/trajectory";
import type { ToolContext } from "@/lib/agent/runtime";

const ctx: ToolContext = { activeTab: "estudos", plan: "free", execMode: "auto" };
const gen = () => vi.fn(async (_s: string, _u?: string, _o?: any): Promise<any> => ({ nucleo: "N" }));
const st = (intent: "sobre_a_aura" | "explicar_conceito", objective: string): TrajectoryState =>
  ({ objective, intent, mode: INTENTS[intent].mode, academicMode: "flexible", spec: INTENTS[intent], iter: 1, evidence: [], artifacts: [], reasoning: "" }) as unknown as TrajectoryState;
const sysDoDraft = (g: ReturnType<typeof gen>) => String(g.mock.calls.find((c) => /Campos obrigat/i.test(String(c[0])))?.[0] ?? "");

// A conversa do dono (07/12/2026, ChatTurn 6b16fd98… em prod)
const HISTORICO = [
  { role: "user", text: "voce consegue ler documentos" },
  { role: "model", text: "Sim, consigo ler documentos fornecidos." },
];

describe("o roteador vê a frase inteira quando a mensagem é continuação", () => {
  it("'e buscar na internet?' é roteada junto com a pergunta anterior", async () => {
    classifyMock.mockClear();
    const deps = buildHarnessDeps(ctx, { genJson: gen(), history: HISTORICO });
    await deps.classify("e buscar na internet?", ctx);
    expect(classifyMock.mock.calls[0]![0]).toBe("voce consegue ler documentos e buscar na internet?");
    // e a rota fica registrada pro ChatTurn.rota (a revisão noturna lê dali)
    expect(deps.rotaDoTurno?.()).toEqual({ intent: "sobre_a_aura", mode: "quick", via: undefined, textoRoteado: "voce consegue ler documentos e buscar na internet?" });
  });

  it("mensagem que se sustenta sozinha vai como está", async () => {
    classifyMock.mockClear();
    const deps = buildHarnessDeps(ctx, { genJson: gen(), history: HISTORICO });
    await deps.classify("me explica a fotossíntese", ctx);
    expect(classifyMock.mock.calls[0]![0]).toBe("me explica a fotossíntese");
  });
});

describe("o rascunho de `sobre_a_aura` responde pelo cardápio, sem a regra que calava", () => {
  it("sobre_a_aura: diretiva de capacidade + cardápio, SEM 'NUNCA fale sobre você mesma'", async () => {
    const antes = process.env.HARNESS_CAPACIDADE;
    process.env.HARNESS_CAPACIDADE = "0";   // o cardápio entra mesmo com a flag desligada: aqui ele É a resposta
    try {
      const g = gen();
      await buildHarnessDeps(ctx, { genJson: g, retryDelayMs: 0 }).draft(st("sobre_a_aura", "e buscar na internet?"));
      const sys = sysDoDraft(g);
      expect(sys).toContain("ESTE TURNO É UMA PERGUNTA SOBRE O QUE VOCÊ CONSEGUE FAZER");
      expect(sys).toContain("O QUE VOCÊ EXECUTA");
      // sem anexo no turno, "ler documento" continua no cardápio (revisão do PR #932)
      expect(sys).toContain("ler um arquivo que a pessoa anexou");
      expect(sys).not.toContain("NUNCA fale sobre você mesma");
    } finally {
      if (antes === undefined) delete process.env.HARNESS_CAPACIDADE; else process.env.HARNESS_CAPACIDADE = antes;
    }
  });

  it("turno de TEMA continua com a regra (a resposta não vira cardápio de features)", async () => {
    const g = gen();
    await buildHarnessDeps(ctx, { genJson: g, retryDelayMs: 0 }).draft(st("explicar_conceito", "o que é mitose?"));
    const sys = sysDoDraft(g);
    expect(sys).toContain("NUNCA fale sobre você mesma");
    expect(sys).not.toContain("ESTE TURNO É UMA PERGUNTA SOBRE O QUE VOCÊ CONSEGUE FAZER");
  });
});
