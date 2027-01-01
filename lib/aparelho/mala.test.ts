import { describe, expect, it } from "vitest";
import { MAX_ITEM, desfazerAMala, fazerAMala, lerAMala, nomeDaMala, podeIr } from "./mala";

function guarda(ini: Record<string, string> = {}) {
  const m = new Map(Object.entries(ini));
  return { get length() { return m.size; }, key: (i: number) => [...m.keys()][i] ?? null, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { if (k === "zaeon.cheio") throw new Error("cota"); m.set(k, v); }, m };
}
const agora = new Date("2026-12-31T12:00:00Z");
describe("levar os dados do aparelho", () => {
  it("vai o que é da casa; credencial, carteira, pendências e coisa de fora ficam", () => {
    const g = guarda({ "zaeon:chat:ajustes": '{"esforco":"profundo"}', "zaeon.lab.skin": "aurora", "octa.modelo": "x", "forum-visao:b1": "lista", "zaeon:app-login": "1", "zaeon:carteira-conectada": "abc", "zaeon.presence": "on", "zaeon.estudo.pendente": "{}", "zaeon.nota": "minha chave sk-ant-abcdefghijklmnopqrstuv", "zaeon.jwt": "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcdefghij", i18nextLng: "pt", "nextauth.message": "x" });
    const { mala, levados, deixados } = fazerAMala(g, agora);
    expect(Object.keys(mala.itens)).toEqual(["forum-visao:b1", "octa.modelo", "zaeon.lab.skin", "zaeon:chat:ajustes"]);
    expect(levados).toBe(4); expect(deixados).toBe(6); expect(mala.tipo).toBe("zaeon-aparelho"); expect(mala.feitoEm).toBe("2026-12-31T12:00:00.000Z");
    expect(JSON.stringify(mala)).not.toMatch(/sk-ant|eyJhbGci|abc"/); expect(nomeDaMala(agora)).toBe("zaeon-dados-do-aparelho-2026-12-31.json");
  });
  it("podeIr diz o motivo", () => {
    expect(podeIr("zaeon.x", "v")).toBeNull(); expect(podeIr("outro", "v")).toBe("nao-e-da-casa"); expect(podeIr("__proto__", "v")).toBe("nao-e-da-casa");
    expect(podeIr("zaeon.x", 3)).toBe("nao-e-texto"); expect(podeIr("zaeon.apiKey", "v")).toBe("credencial"); expect(podeIr("zaeon.x", "ghp_abcdefghijklmnopqrstuvwx")).toBe("credencial");
    expect(podeIr("zaeon.x", "a".repeat(MAX_ITEM + 1))).toBe("grande");
  });
  it("ida e volta: o arquivo é lido e, por padrão, só entra o que falta no aparelho novo", () => {
    const { mala } = fazerAMala(guarda({ "zaeon.lab.skin": "aurora", "zaeon:chat:ajustes": "A" }), agora);
    const l = lerAMala(JSON.stringify(mala)); if (!l.ok) throw new Error(l.erro);
    expect(l.itens.length).toBe(2); expect(l.recusados).toBe(0);
    const novo = guarda({ "zaeon.lab.skin": "noite" });
    expect(desfazerAMala(novo, l.itens)).toEqual({ postos: 1, mantidos: 1, falharam: 0 }); expect(novo.m.get("zaeon.lab.skin")).toBe("noite"); expect(novo.m.get("zaeon:chat:ajustes")).toBe("A");
    expect(desfazerAMala(novo, l.itens, true)).toEqual({ postos: 2, mantidos: 0, falharam: 0 }); expect(novo.m.get("zaeon.lab.skin")).toBe("aurora");
  });
  it("arquivo de fora não é confiado: tipo errado, JSON ruim, chave estranha e credencial são recusados", () => {
    expect(lerAMala("não é json")).toMatchObject({ ok: false }); expect(lerAMala("[]")).toMatchObject({ ok: false }); expect(lerAMala('{"tipo":"outro","versao":1,"itens":{}}')).toMatchObject({ ok: false });
    expect(lerAMala('{"tipo":"zaeon-aparelho","versao":2,"itens":{}}')).toMatchObject({ ok: false }); expect(lerAMala('{"tipo":"zaeon-aparelho","versao":1,"itens":[]}')).toMatchObject({ ok: false });
    const l = lerAMala('{"tipo":"zaeon-aparelho","versao":1,"feitoEm":"x","itens":{"zaeon.ok":"1","nextauth.session":"s","__proto__":"p","zaeon:app-login":"1","zaeon.obj":{"a":1},"zaeon.t":"sk-proj-abcdefghijklmnopqrstu"}}');
    if (!l.ok) throw new Error(l.erro); expect(l.itens).toEqual([["zaeon.ok", "1"]]); expect(l.recusados).toBeGreaterThanOrEqual(4); expect(l.feitoEm).toBe("");
    const g = guarda(); expect(desfazerAMala(g, [["evil", "1"], ["zaeon.cheio", "1"], ["zaeon.bom", "1"]])).toEqual({ postos: 1, mantidos: 0, falharam: 2 });
  });
});
