import { describe, expect, it } from "vitest";
import type { SkillNodeState } from "@/lib/skilltree/types";
import { podeComecarTeste, temasNaSala, visiveis } from "./progresso";

const no = (id: string, prereqs: string[], mastery = 0, level = 1): SkillNodeState => ({
  id, title: id.toUpperCase(), branch: "teoria", level, prereqs, summary: `sobre ${id}`, mastery,
  status: mastery >= 0.8 ? "mastered" : "available",
});

describe("temasNaSala — a trava é o teste", () => {
  const arvore = [no("a", []), no("b", ["a"], 0, 2), no("c", ["b"], 0, 3)];

  it("raiz sem pré-requisito começa liberada", () => {
    const t = temasNaSala(arvore, new Set(), new Set());
    expect(t.find((x) => x.id === "a")!.status).toBe("liberado");
  });

  it("filho de tema DOMINADO mas sem teste aprovado continua escondido", () => {
    const t = temasNaSala([no("a", [], 0.95), no("b", ["a"])], new Set(), new Set());
    expect(t.find((x) => x.id === "a")!.status).toBe("pronto_pro_teste");
    expect(t.find((x) => x.id === "b")!.status).toBe("escondido");
  });

  it("pré-requisito aprovado + domínio ≥ 0,8 = pronto pro teste", () => {
    const t = temasNaSala([no("a", [], 1), no("b", ["a"], 0.85)], new Set(["a"]), new Set());
    expect(t.find((x) => x.id === "a")!.status).toBe("aprovado");
    expect(t.find((x) => x.id === "b")!.status).toBe("pronto_pro_teste");
  });

  it("aprovado e validado no coletivo = validado; revisar propaga", () => {
    const t = temasNaSala([no("a", [], 1)], new Set(["a"]), new Set(["a"]), new Set(["a"]));
    expect(t[0]).toMatchObject({ status: "validado", revisar: true });
  });

  it("validado sem aprovado não conta (só vale com o individual)", () => {
    const t = temasNaSala([no("a", [], 0.2)], new Set(), new Set(["a"]));
    expect(t[0].status).toBe("liberado");
  });
});

describe("visiveis", () => {
  it("tira os escondidos e conta quantos estão à frente", () => {
    const t = temasNaSala([no("a", []), no("b", ["a"]), no("c", ["b"])], new Set(), new Set());
    const v = visiveis(t);
    expect(v.temas.map((x) => x.id)).toEqual(["a"]);
    expect(v.aFrente).toBe(2);
  });
});

describe("podeComecarTeste", () => {
  it("só em pronto_pro_teste", () => {
    const [a, b] = temasNaSala([no("a", [], 0.9), no("b", [], 0.3)], new Set(), new Set());
    expect(podeComecarTeste(a)).toBe(true);
    expect(podeComecarTeste(b)).toBe(false);
  });
});
