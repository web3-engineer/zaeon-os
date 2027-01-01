import { afterEach, describe, expect, it } from "vitest";
import { estaDesligada, ferramentasDesligadas, semAsDesligadas, skillsDesligadas } from "./desligadas";
import { TOOLS_BASE, toolsPermitidas } from "@/lib/agents/capacidades";
import { __resetSkillsParaTeste, cardapioDeSkills, catalogoDaCasa, skillsForaDoAr } from "./skills-boot";
import { fichasDasFerramentas, fichasDasSkills, resumoDoInventario } from "@/lib/inventario/componentes";

afterEach(() => { delete process.env.FERRAMENTAS_DESLIGADAS; delete process.env.SKILLS_DESLIGADAS; __resetSkillsParaTeste(); });

describe("chave de emergência de ferramentas e skills", () => {
  it("lê a lista do ambiente, sem repetição e sem nome torto; vazio = nada desligado", () => {
    expect(ferramentasDesligadas({})).toEqual([]);
    expect(ferramentasDesligadas({ FERRAMENTAS_DESLIGADAS: " web_search, web_search ,mcp:solidcraft:*, nome com espaço,;rm" })).toEqual(["web_search", "mcp:solidcraft:*"]);
    expect(skillsDesligadas({ SKILLS_DESLIGADAS: "carta-formal" })).toEqual(["carta-formal"]);
  });

  it("nome exato e curinga de conector", () => {
    const l = ["web_search", "mcp:solidcraft:*"];
    expect(estaDesligada("web_search", l)).toBe(true); expect(estaDesligada("web_search_2", l)).toBe(false);
    expect(estaDesligada("mcp:solidcraft:execute", l)).toBe(true); expect(estaDesligada("mcp:outro:execute", l)).toBe(false);
    expect([...semAsDesligadas(["a", "web_search", "mcp:solidcraft:save"], l)]).toEqual(["a"]);
  });

  it("o portão de verdade deixa de permitir a ferramenta desligada, já no turno seguinte", () => {
    expect(toolsPermitidas([]).has("web_search")).toBe(true);
    process.env.FERRAMENTAS_DESLIGADAS = "web_search";
    expect(toolsPermitidas([]).has("web_search")).toBe(false); expect(toolsPermitidas([]).size).toBe(TOOLS_BASE.length - 1);
    expect(toolsPermitidas(["cad"]).has("mcp:solidcraft:execute")).toBe(true);
    process.env.FERRAMENTAS_DESLIGADAS = "mcp:solidcraft:*";
    expect([...toolsPermitidas(["cad"])].some((n) => n.startsWith("mcp:solidcraft:"))).toBe(false);
  });

  it("a skill desligada sai do cardápio e fica guardada para o painel", () => {
    const todas = catalogoDaCasa().skills.length; expect(cardapioDeSkills()).toContain("carta-formal");
    __resetSkillsParaTeste(); process.env.SKILLS_DESLIGADAS = "carta-formal,nao-existe";
    expect(catalogoDaCasa().skills).toHaveLength(todas - 1); expect(cardapioDeSkills()).not.toContain("carta-formal");
    expect(skillsForaDoAr().map((s) => s.manifest.name)).toEqual(["carta-formal"]);
  });

  it("no inventário a desligada tem estado próprio e não conta como defeito", () => {
    const f = fichasDasFerramentas({ registradas: [{ nome: "buscar", risco: "read", origem: "ts" }, { nome: "calc", risco: "read", origem: "ts" }], base: ["buscar", "calc"], porHabilidade: {}, agentes: { aura: { habilidades: [] } }, deInternet: [], desligadas: ["buscar", "fantasma"] });
    expect(f.map((x) => [x.nome, x.estado])).toEqual([["buscar", "desligada"], ["calc", "chamavel"]]); expect(f[0].porque).toContain("FERRAMENTAS_DESLIGADAS");
    const s = fichasDasSkills({ skills: [{ nome: "carta", descricao: "d", letras: 10 }], recusadas: [], ativadorChamavel: true, desligadas: [{ nome: "resumo", descricao: "d", letras: 10 }] });
    expect(s.map((x) => [x.nome, x.estado])).toEqual([["carta", "chamavel"], ["resumo", "desligada"]]);
    const semAtivador = fichasDasSkills({ skills: [{ nome: "carta", descricao: "d", letras: 10 }], recusadas: [], ativadorChamavel: false, ativadorDesligado: true });
    expect(semAtivador[0]).toMatchObject({ estado: "desligada" }); expect(semAtivador[0].porque).toContain("activate_skill");
    expect(resumoDoInventario([...f, ...s])).toMatchObject({ porEstado: { desligada: 2, chamavel: 2 }, precisamDeAtencao: [] });
  });
});
