import { describe, expect, it } from "vitest";
import { fichasDasFerramentas, fichasDasSkills, resumoDoInventario } from "./componentes";
import { inventarioDoServidor } from "./doServidor";
import { listTools, permit, type ToolContext } from "@/lib/agent/runtime";
import { CAPACIDADES, toolsPermitidas } from "@/lib/agents/capacidades";

const entrada = {
  registradas: [{ nome: "buscar", risco: "read", origem: "ts", descricao: "busca" }, { nome: "gerar", risco: "write", origem: "ts" }, { nome: "orfa", risco: "read", origem: "ts" }, { nome: "so_medica", risco: "read", origem: "ts" }],
  base: ["buscar", "gerar", "abrir"], porHabilidade: { med: ["so_medica", "mcp:x:y"] }, agentes: { aura: { habilidades: [] }, zenita: { habilidades: ["med"] } }, deInternet: ["buscar"], frases: new Map([["buscar", "buscar na internet"]]),
};

it("o peso do cardápio soma só as ferramentas no ar e lista as mais pesadas", () => {
  const f = fichasDasFerramentas({ registradas: [{ nome: "a", risco: "read", origem: "ts", pesoNoCardapio: 300 }, { nome: "b", risco: "read", origem: "ts", pesoNoCardapio: 120 }, { nome: "fora", risco: "read", origem: "ts", pesoNoCardapio: 0 }, { nome: "orfa", risco: "read", origem: "ts", pesoNoCardapio: 900 }], base: ["a", "b", "fora"], porHabilidade: {}, agentes: { aura: { habilidades: [] } }, deInternet: [] });
  expect(f.find((x) => x.nome === "a")!.pesoNoCardapio).toBe(300);
  expect(resumoDoInventario(f).cardapio).toEqual({ letras: 420, maisPesadas: [{ nome: "a", letras: 300 }, { nome: "b", letras: 120 }] });
});

/**
 * TETO DO CARDÁPIO. O texto das ferramentas vai inteiro no prompt de ação, até duas vezes por turno, para TODA agente.
 * Ferramenta nova na base precisa caber aqui; se não couber, encurte a descrição (o "quando usar" em uma frase) ou
 * ponha a ferramenta numa habilidade em vez da base. Subir o teto é decisão, não conserto de teste.
 */
const TETO_DO_CARDAPIO_BASE = 10_000, TETO_POR_FERRAMENTA = 850;
it("NO SERVIDOR DE VERDADE: o cardápio da base cabe no teto, e nenhuma ferramenta passa do teto individual", () => {
  const base = toolsPermitidas([]), fichas = inventarioDoServidor().fichas.filter((f) => f.tipo === "ferramenta" && base.has(f.nome));
  const pesos = fichas.map((f) => [f.nome, f.tipo === "ferramenta" ? f.pesoNoCardapio : 0] as const), total = pesos.reduce((n, [, p]) => n + p, 0);
  expect(total).toBeGreaterThan(3000); // se vier zero, a medida quebrou e o teto não está conferindo nada
  expect(total, `cardápio da base com ${total} letras`).toBeLessThanOrEqual(TETO_DO_CARDAPIO_BASE);
  expect(pesos.filter(([, p]) => p > TETO_POR_FERRAMENTA).map(([n, p]) => `${n} (${p})`)).toEqual([]);
});

describe("inventário do que o agente pode chamar", () => {
  it("separa o que está no ar, o que depende do servidor e o que ficou sem permissão", () => {
    const f = Object.fromEntries(fichasDasFerramentas(entrada).map((x) => [x.nome, x]));
    expect(f.buscar).toMatchObject({ estado: "chamavel", agentes: ["aura", "zenita"], faz: "buscar na internet", saiSemInternet: true, saiSoConsulta: false });
    expect(f.gerar).toMatchObject({ estado: "chamavel", saiSoConsulta: true, faz: "Sem descrição." });
    expect(f.so_medica).toMatchObject({ estado: "chamavel", agentes: ["zenita"] }); expect(f.so_medica.porque).toContain("zenita");
    expect(f.abrir).toMatchObject({ estado: "depende_do_servidor", registrada: false, origem: "casa" });
    expect(f["mcp:x:y"]).toMatchObject({ estado: "depende_do_servidor", origem: "conector" }); expect(f["mcp:x:y"].porque).toContain("conector");
    expect(f.orfa).toMatchObject({ estado: "sem_permissao", agentes: [] }); expect(f.orfa.porque).toContain("o portão nega");
  });

  it("skill segue o ativador: sem ele ninguém abre, e a recusada aparece com o motivo", () => {
    const skills = [{ nome: "carta", descricao: "escreve cartas", letras: 900, tags: ["redacao"], naLoja: true }];
    const com = fichasDasSkills({ skills, recusadas: [{ nome: "torta", motivo: "corpo vazio" }], ativadorChamavel: true });
    expect(com.map((s) => [s.nome, s.estado])).toEqual([["carta", "chamavel"], ["torta", "recusada"]]); expect(com[1].porque).toContain("corpo vazio");
    expect(fichasDasSkills({ skills, recusadas: [], ativadorChamavel: false })[0]).toMatchObject({ estado: "sem_permissao", familia: "procedimento", agente: null });
    expect(resumoDoInventario([...fichasDasFerramentas(entrada), ...com])).toMatchObject({ total: 8, ferramentas: 6, skills: 2, porEstado: { chamavel: 4, depende_do_servidor: 2, sem_permissao: 1, recusada: 1 }, precisamDeAtencao: ["orfa", "torta"] });
  });

  it("NO SERVIDOR DE VERDADE: nada registrado fica sem permissão, e nenhuma skill da casa é recusada", () => {
    const { fichas, resumo } = inventarioDoServidor();
    expect(resumo.precisamDeAtencao).toEqual([]);
    expect(resumo.skills).toBeGreaterThanOrEqual(50); expect(fichas.find((f) => f.nome === "activate_skill")).toMatchObject({ estado: "chamavel" });
    expect(fichas.filter((f) => f.tipo === "skill").every((f) => f.estado === "chamavel")).toBe(true);
  });

  it("o portão de verdade deixa toda agente ativar skill e consultar vídeo (era o defeito)", () => {
    inventarioDoServidor();
    for (const [id, c] of Object.entries(CAPACIDADES)) {
      const ctx = { userId: "u", plan: "free", toolsDoAgente: toolsPermitidas(c.habilidades) } as unknown as ToolContext;
      for (const nome of ["activate_skill", "descrever_video"]) expect(permit(listTools().find((t) => t.name === nome)!, ctx), `${id}:${nome}`).toBe("ALLOW");
    }
  });
});
