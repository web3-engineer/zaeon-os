import { describe, it, expect, afterEach, vi } from "vitest";
import { questsAtivas, nomeDaQuest } from "./quests";
import { cursoDoTema } from "./pedidos";
import { AURA } from "@/lib/aura/rules";

afterEach(() => vi.unstubAllEnvs());

describe("trilhas ativas (P3)", () => {
  it("sem QUEST_PROVA → nenhuma trilha (o P2 segue igual)", () => {
    vi.stubEnv("QUEST_PROVA", "");
    expect(questsAtivas()).toEqual([]);
    expect(nomeDaQuest("solana-basico")).toBeNull();
  });
  it("com QUEST_PROVA → Solana Blockchain Basics, e 'Solana do zero' casa com ela", () => {
    vi.stubEnv("QUEST_PROVA", "1");
    expect(questsAtivas().map((q) => q.cursoId)).toEqual(["solana-basico"]);
    expect(cursoDoTema("Solana do zero", questsAtivas())).toBe("solana-basico");
    expect(nomeDaQuest("solana-basico")).toBe("Solana Blockchain Basics");
  });
  it("AURA da trilha: 15 por módulo aprovado, 100 ao concluir", () => {
    expect((AURA as any).quest_node).toBe(15);
    expect((AURA as any).quest_completed).toBe(100);
  });
});
