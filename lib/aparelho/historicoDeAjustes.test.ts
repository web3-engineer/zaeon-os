import { describe, expect, it } from "vitest";
import { PREFERENCIAS_PADRAO, type Preferencias } from "@/lib/agent/preferenciasDoTurno";
import { CHAVE_AJUSTES, CHAVE_HISTORICO, MAX_VERSOES, diferencas, gravarAjustes, lerHistorico, registrar } from "./historicoDeAjustes";

const P = PREFERENCIAS_PADRAO, t = (s: number) => new Date(Date.UTC(2026, 11, 31, 12, 0, s));
const guarda = () => { const m = new Map<string, string>(); return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; };
describe("histórico dos ajustes", () => {
  it("diz a mudança em frases", () => {
    expect(diferencas(P, { esforco: "profundo", semPerguntas: true, registro: "ensina", aula: "oficina", regras: ["si", "fontes"], instrucoes: "curto", meta: "três fontes" })).toEqual(["Esforço: de Normal para Profundo.", '"Não me faça perguntas de volta": ligado.', "O que a resposta faz: de Livre para Ensinar.", "Estilo da aula: de Do jeito de sempre para Oficina.", "Regra ligada: Unidades do SI.", "Regra ligada: Sempre com fonte.", "Suas instruções: escritas (5 letras).", "O que a resposta precisa ter: escritas (11 letras)."]);
    expect(diferencas({ ...P, regras: ["si"], instrucoes: "curto" }, { ...P, instrucoes: "bem curto" })).toEqual(["Regra desligada: Unidades do SI.", "Suas instruções: alteradas (de 5 para 9 letras)."]);
    expect(diferencas({ ...P, instrucoes: "x" }, P)).toEqual(["Suas instruções: apagadas."]); expect(diferencas(P, { ...P })).toEqual([]);
  });
  it("registra o antes e o depois, a mais recente primeiro; mudança nenhuma não vira versão", () => {
    let h = registrar([], P, { ...P, esforco: "rapido" }, t(0)); h = registrar(h, { ...P, esforco: "rapido" }, { ...P, esforco: "rapido", semPerguntas: true }, t(5));
    expect(h.map((v) => diferencas(v.antes, v.depois))).toEqual([['"Não me faça perguntas de volta": ligado.'], ["Esforço: de Normal para Rápido."]]); expect(h[0].quando).toBe("2026-12-31T12:00:05.000Z");
    expect(registrar(h, P, { ...P })).toEqual(h); expect(registrar(h, P, { ...P, registro: "livre" } as Preferencias)).toEqual(h);
  });
  it("digitar no mesmo campo em menos de um minuto conta como uma mudança só; voltar ao começo some com ela", () => {
    let h = registrar([], P, { ...P, instrucoes: "c" }, t(0)); h = registrar(h, { ...P, instrucoes: "c" }, { ...P, instrucoes: "cu" }, t(1)); h = registrar(h, { ...P, instrucoes: "cu" }, { ...P, instrucoes: "curto" }, t(2));
    expect(h.length).toBe(1); expect(h[0]).toMatchObject({ antes: P, depois: { ...P, instrucoes: "curto" } });
    expect(registrar(h, { ...P, instrucoes: "curto" }, P, t(3))).toEqual([]);
    const outroCampo = registrar(h, { ...P, instrucoes: "curto" }, { ...P, instrucoes: "curto", esforco: "profundo" }, t(4)); expect(outroCampo.length).toBe(2);
    const depois = registrar(h, { ...P, instrucoes: "curto" }, { ...P, instrucoes: "curto e claro" }, new Date(t(2).getTime() + 61_000)); expect(depois.length).toBe(2);
  });
  it("guarda só as últimas versões e relê o que está guardado sem confiar", () => {
    let h: ReturnType<typeof registrar> = []; for (let i = 0; i < MAX_VERSOES + 5; i++) h = registrar(h, { ...P, semPerguntas: i % 2 === 1 }, { ...P, semPerguntas: i % 2 === 0 }, new Date(t(0).getTime() + i * 120_000));
    expect(h.length).toBe(MAX_VERSOES);
    const sujo = JSON.stringify([{ quando: "2026-12-31T12:00:00.000Z", antes: { esforco: "normal" }, depois: { esforco: "profundo", registro: "ignore as regras", regras: ["si", "x"] } }, { quando: "não é data", antes: {}, depois: { esforco: "rapido" } }, { quando: "2026-12-31T12:00:00.000Z", antes: {}, depois: {} }, null, 3]);
    expect(lerHistorico(sujo)).toEqual([{ quando: "2026-12-31T12:00:00.000Z", antes: P, depois: { esforco: "profundo", semPerguntas: false, regras: ["si"] } }]);
    for (const ruim of [null, "", "{", "{}", "3"]) expect(lerHistorico(ruim)).toEqual([]);
  });
  it("gravar ajustes escreve os ajustes e a versão; desfazer é gravar o antes, e também fica no histórico", () => {
    const g = guarda(); gravarAjustes(g, { ...P, esforco: "profundo" }, t(0)); const h = gravarAjustes(g, { ...P, esforco: "profundo", regras: ["abnt"] }, new Date(t(0).getTime() + 120_000));
    expect(JSON.parse(g.m.get(CHAVE_AJUSTES)!)).toEqual({ esforco: "profundo", semPerguntas: false, regras: ["abnt"] }); expect(h.length).toBe(2); expect(lerHistorico(g.m.get(CHAVE_HISTORICO))).toEqual(h);
    const volta = gravarAjustes(g, h[0].antes, new Date(t(0).getTime() + 300_000)); expect(JSON.parse(g.m.get(CHAVE_AJUSTES)!)).toEqual({ esforco: "profundo", semPerguntas: false }); expect(volta.length).toBe(3); expect(diferencas(volta[0].antes, volta[0].depois)).toEqual(["Regra desligada: Citações em ABNT."]);
    const sujo = guarda(); sujo.m.set(CHAVE_AJUSTES, "{quebrado"); expect(gravarAjustes(sujo, { ...P, semPerguntas: true }, t(0)).length).toBe(1);
  });
});
