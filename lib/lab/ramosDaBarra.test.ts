/**
 * #938 · As listas da barra lateral do Laboratório: uma por vez, e com altura de verdade.
 */
import { describe, expect, it } from "vitest";
import { RAMO_MINIMO, RAMO_TETO, alturaDoRamo, podeTerEstudos, ramosAbertos, type EstadoDosRamos } from "./ramosDaBarra";

const base: EstadoDosRamos = {
  celular: false, sidebarAberta: true, activeTab: "sala-de-estudos", abaEstudos: "meus-estudos",
  telaChat: true, estudoArtefato: true, emFoco: null,
};

describe("#938 · computador: o mouse escolhe a lista", () => {
  it("mouse na Aura: só as conversas", () => {
    expect(ramosAbertos({ ...base, emFoco: "aura" })).toEqual({ aura: true, sala: false, pesquisa: false });
  });
  it("mouse na Sala de Estudos: só os estudos", () => {
    expect(ramosAbertos({ ...base, emFoco: "sala" })).toEqual({ aura: false, sala: true, pesquisa: false });
  });
  it("mouse fora: nenhuma", () => {
    expect(ramosAbertos(base)).toEqual({ aura: false, sala: false, pesquisa: false });
  });
  it("barra fechada: nenhuma, mesmo com o mouse num grupo", () => {
    expect(ramosAbertos({ ...base, sidebarAberta: false, emFoco: "sala" }).sala).toBe(false);
  });
  it("as conversas da Aura só existem com a Sala e o chat na tela", () => {
    expect(ramosAbertos({ ...base, activeTab: "escritorio", emFoco: "aura" }).aura).toBe(false);
    expect(ramosAbertos({ ...base, telaChat: false, emFoco: "aura" }).aura).toBe(false);
  });
});

describe("#938 · celular: a aba escolhe a lista — nunca as duas", () => {
  const cel = { ...base, celular: true };
  it("aba Aura: só as conversas da Aura (os estudos fechados)", () => {
    expect(ramosAbertos({ ...cel, abaEstudos: "meus-estudos" })).toEqual({ aura: true, sala: false, pesquisa: false });
  });
  it("aba Estudos: só os estudos (a Aura fechada)", () => {
    expect(ramosAbertos({ ...cel, abaEstudos: "feed" })).toEqual({ aura: false, sala: true, pesquisa: false });
  });
  it("#1026: Marketplace, Escritório, Perfil, Mensagens: nenhuma abre sozinha; a setinha abre os estudos", () => {
    for (const tela of [{ abaEstudos: "community" }, { activeTab: "escritorio" }, { activeTab: "profile" }, { activeTab: "mensagens" }]) {
      expect(ramosAbertos({ ...cel, ...tela })).toEqual({ aura: false, sala: false, pesquisa: false });
      expect(ramosAbertos({ ...cel, ...tela, estudosNaSetinha: true })).toEqual({ aura: false, sala: true, pesquisa: false });
      expect(podeTerEstudos({ ...cel, ...tela })).toBe(true);
    }
  });
  it("#1026: nos Estudos a setinha fecha; na Aura ela troca as conversas pelos estudos; sem a lista, não faz nada", () => {
    expect(ramosAbertos({ ...cel, abaEstudos: "feed", estudosNaSetinha: false }).sala).toBe(false);
    expect(ramosAbertos({ ...cel, abaEstudos: "meus-estudos", estudosNaSetinha: true })).toEqual({ aura: false, sala: true, pesquisa: false });
    expect(ramosAbertos({ ...cel, activeTab: "profile", estudoArtefato: false, estudosNaSetinha: true }).sala).toBe(false);
    expect(podeTerEstudos({ ...cel, activeTab: "profile", estudoArtefato: false })).toBe(false);
  });
  it("#1026: no computador a setinha não muda nada", () => {
    expect(ramosAbertos({ ...base, estudosNaSetinha: true }).sala).toBe(false);
  });
  it("aba Pesquisa: só a lista da Pesquisa, mesmo com a flag dos estudos ligada", () => {
    expect(ramosAbertos({ ...cel, activeTab: "pesquisa", estudoArtefato: true })).toEqual({ aura: false, sala: false, pesquisa: true });
  });
  it("em nenhuma combinação duas abrem juntas", () => {
    for (const activeTab of ["sala-de-estudos", "escritorio", "profile", "pesquisa"])
      for (const abaEstudos of ["meus-estudos", "feed", "community", "outra"])
        for (const telaChat of [true, false]) for (const estudosNaSetinha of [null, true, false]) {
          const r = ramosAbertos({ ...cel, activeTab, abaEstudos, telaChat, estudosNaSetinha });
          expect([r.aura, r.sala, r.pesquisa].filter(Boolean).length).toBeLessThanOrEqual(1);
        }
  });
});

describe("#938 · altura da lista aberta", () => {
  it("usa o espaço que sobra", () => {
    expect(alturaDoRamo(283, false)).toBe(283);
  });
  it("nunca menos que o mínimo (no 1366×657 sobravam ~40 px → 2 linhas, ou nenhuma conversa)", () => {
    expect(alturaDoRamo(38, false)).toBe(RAMO_MINIMO.computador);
    expect(alturaDoRamo(-50, false)).toBe(RAMO_MINIMO.computador);
  });
  it("os mínimos combinados no card: 160 px no computador, 300 px no celular", () => {
    expect(RAMO_MINIMO).toEqual({ computador: 160, celular: 300 });
    expect(alturaDoRamo(0, false)).toBe(160);
    expect(alturaDoRamo(0, true)).toBe(300);
  });
  it("no celular o mínimo é maior (a lista é o motivo de abrir o Menu)", () => {
    expect(alturaDoRamo(153, true)).toBe(RAMO_MINIMO.celular);
    expect(RAMO_MINIMO.celular).toBeGreaterThan(RAMO_MINIMO.computador);
  });
  it("nem mais que o teto", () => {
    expect(alturaDoRamo(900, false)).toBe(RAMO_TETO);
  });
  it("valor estranho não quebra", () => {
    expect(alturaDoRamo(Number.NaN, false)).toBe(RAMO_MINIMO.computador);
  });
});
