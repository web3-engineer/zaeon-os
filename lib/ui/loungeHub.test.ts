import { describe, expect, it } from "vitest";
import { LAB_ENTRADA, copyEntrada, ehMsgEntrarEstudo, ehRotaImersiva, pedeFoco } from "./loungeHub";

describe("loungeHub", () => {
  it("rota imersiva só no cyberespaço", () => {
    expect(ehRotaImersiva("/lounge-cosmico")).toBe(true);
    expect(ehRotaImersiva("/lounge-cosmico/x")).toBe(true);
    expect(ehRotaImersiva("/lounge-cosmicos")).toBe(false);
    // o Atlas do Corpo também é imersivo — e "/anatomias" NÃO é ele
    expect(ehRotaImersiva("/anatomia")).toBe(true);
    expect(ehRotaImersiva("/anatomia/osso")).toBe(true);
    expect(ehRotaImersiva("/anatomias")).toBe(false);
    expect(ehRotaImersiva("/anatomia-3d")).toBe(false);
    // a sala do estudo coletivo também (e "/coletivos" não)
    expect(ehRotaImersiva("/coletivo/abc")).toBe(true);
    expect(ehRotaImersiva("/coletivos")).toBe(false);
    expect(ehRotaImersiva("/")).toBe(false);
    expect(ehRotaImersiva(null)).toBe(false);
  });
  it("contrato zaeon:enter-study: tipo certo e mesma origem", () => {
    expect(ehMsgEntrarEstudo({ type: "zaeon:enter-study" }, "https://a.com", "https://a.com")).toBe(true);
    expect(ehMsgEntrarEstudo({ type: "zaeon:enter-study" }, "https://evil.com", "https://a.com")).toBe(false);
    expect(ehMsgEntrarEstudo({ type: "x" }, "https://a.com", "https://a.com")).toBe(false);
    expect(ehMsgEntrarEstudo("zaeon:enter-study", "https://a.com", "https://a.com")).toBe(false);
  });
  it("entrar no laboratório pelo cyberespaço cai direto na aba de pesquisa, já em modo foco", () => {
    expect(LAB_ENTRADA).toBe("/research-lab?tab=pesquisa&foco=1");
    expect(pedeFoco(LAB_ENTRADA.split("?")[1])).toBe(true);
    expect(pedeFoco("?tab=pesquisa")).toBe(false);
    expect(pedeFoco("foco=0")).toBe(false);
    expect(pedeFoco(null)).toBe(false);
  });
  it("copy por estado de login", () => {
    expect(copyEntrada(true).cta).toMatch(/Iniciar chat/); expect(copyEntrada(false).cta).toMatch(/Criar minha conta/);   // (o cyberespaço agora é o JOGO)
    expect(copyEntrada(true).cta).toMatch(/iniciar jogo/); expect(copyEntrada(false).cta).toMatch(/iniciar jogo/);
    expect(copyEntrada(false).badges.length).toBeGreaterThan(0);
  });
});

describe("coworking vivo: o cyberespaço pede um estudo ao laboratório do tablet", () => {
  const O = "https://zaeon.com.br", ID = "0123456789abcdef01234567";
  it("abrir estudo: só da mesma origem e com id de estudo", async () => {
    const { ehMsgAbrirEstudo, msgAbrirEstudo, MSG_ABRIR_ESTUDO } = await import("./loungeHub");
    expect(ehMsgAbrirEstudo(msgAbrirEstudo(ID), O, O)).toBe(true);
    expect(ehMsgAbrirEstudo(msgAbrirEstudo(ID), "https://outro.site", O)).toBe(false);
    expect(ehMsgAbrirEstudo({ type: MSG_ABRIR_ESTUDO, estudoId: "../../x" }, O, O)).toBe(false);
    expect(ehMsgAbrirEstudo({ type: MSG_ABRIR_ESTUDO }, O, O)).toBe(false);
    expect(ehMsgAbrirEstudo({ type: "outra", estudoId: ID }, O, O)).toBe(false);
    expect(ehMsgAbrirEstudo(null, O, O)).toBe(false);
  });
  it("laboratório pronto: só da mesma origem", async () => {
    const { ehMsgLabPronto, MSG_LAB_PRONTO } = await import("./loungeHub");
    expect(ehMsgLabPronto({ type: MSG_LAB_PRONTO }, O, O)).toBe(true);
    expect(ehMsgLabPronto({ type: MSG_LAB_PRONTO }, "https://outro.site", O)).toBe(false);
    expect(ehMsgLabPronto({ type: "zaeon:ia" }, O, O)).toBe(false);
  });
});
