import { describe, it, expect, afterEach, vi } from "vitest";
import { questOn, exigirQuest } from "./flags";

afterEach(() => vi.unstubAllEnvs());

describe("flag QUEST_PROVA", () => {
  it("desligada por padrão; 1/true ligam; exigirQuest 404 desligada", () => {
    vi.stubEnv("QUEST_PROVA", "");
    expect(questOn()).toBe(false);
    expect(exigirQuest()?.status).toBe(404);
    vi.stubEnv("QUEST_PROVA", "1");
    expect(questOn()).toBe(true);
    expect(exigirQuest()).toBeNull();
  });
});
