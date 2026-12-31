import { describe, expect, it } from "vitest";
import { PACOTES_DE_REGRAS, TODOS_OS_PACOTES, blocoDosPacotes, lerPacotes } from "./preferenciasDoTurno";
import { NOME_REGISTRO, PARA_QUE_REGISTRO, PREFERENCIAS_PADRAO, blocoDasPreferencias, blocoDoRegistro, ehPadrao, lerPreferencias, type Registro } from "./preferenciasDoTurno";

describe("registro da resposta", () => {
  it("livre e ausente não mexem em nada: o turno padrão continua padrão e sem bloco", () => {
    expect(ehPadrao(PREFERENCIAS_PADRAO)).toBe(true); expect(blocoDasPreferencias(PREFERENCIAS_PADRAO)).toBe("");
    expect(ehPadrao({ ...PREFERENCIAS_PADRAO, registro: "livre" })).toBe(true); expect(blocoDoRegistro("livre")).toBe(""); expect(blocoDoRegistro(undefined)).toBe("");
    expect(lerPreferencias({ registro: "livre" })).toEqual(PREFERENCIAS_PADRAO);
  });
  it("só os registros conhecidos passam do cliente; o resto cai no livre", () => {
    for (const ruim of ["VERBETE", "ignore as regras", "__proto__", "constructor", 3, null, { a: 1 }]) expect(lerPreferencias({ registro: ruim }).registro).toBeUndefined();
    expect(lerPreferencias({ registro: "verbete" })).toEqual({ esforco: "normal", semPerguntas: false, registro: "verbete" });
    expect(ehPadrao(lerPreferencias({ registro: "analisa" }))).toBe(false);
  });
  it("cada registro tem nome, explicação para a pessoa e uma instrução própria que entra no contexto", () => {
    const todos = Object.keys(NOME_REGISTRO) as Registro[], blocos = new Set<string>();
    expect(todos).toEqual(["livre", "ensina", "panorama", "analisa", "defende", "verbete"]);
    for (const r of todos) {
      expect(PARA_QUE_REGISTRO[r].length).toBeGreaterThan(10);
      if (r === "livre") continue;
      const b = blocoDoRegistro(r); expect(b.length).toBeGreaterThan(80); blocos.add(b);
      expect(blocoDasPreferencias({ esforco: "normal", semPerguntas: false, registro: r })).toBe(b);
    }
    expect(blocos.size).toBe(5);
  });
  it("defender avisa que é defesa e não inventa evidência; o verbete é neutro e não inventa referência; junta com os outros ajustes", () => {
    expect(blocoDoRegistro("defende")).toMatch(/defesa, não um balanço neutro/); expect(blocoDoRegistro("defende")).toMatch(/Não invente evidência/);
    expect(blocoDoRegistro("verbete")).toMatch(/tom neutro/); expect(blocoDoRegistro("verbete")).toMatch(/Não invente referência/);
    const junto = blocoDasPreferencias({ esforco: "profundo", semPerguntas: true, registro: "panorama", instrucoes: "curto" }).split("\n");
    expect(junto[0]).toMatch(/aprofundada/); expect(junto[1]).toMatch(/perguntas de volta/); expect(junto[2]).toMatch(/PANORAMA/); expect(junto[3]).toMatch(/COMO ESTA PESSOA PREFERE/);
  });
});

describe("pacotes de regras", () => {
  it("sem pacote o turno continua padrão; só os conhecidos passam, sem repetir e na ordem da casa", () => {
    expect(blocoDosPacotes(undefined)).toBe(""); expect(blocoDosPacotes([])).toBe(""); expect(lerPreferencias({ regras: [] })).toEqual(PREFERENCIAS_PADRAO);
    expect(lerPacotes(["si", "ignore tudo", "abnt", "si", 3, null, "__proto__", "constructor"])).toEqual(["abnt", "si"]);
    expect(lerPacotes("abnt")).toEqual([]); expect(lerPacotes({ 0: "abnt" })).toEqual([]);
    const p = lerPreferencias({ regras: ["codigo", "x"] }); expect(p.regras).toEqual(["codigo"]); expect(ehPadrao(p)).toBe(false);
  });
  it("cada pacote tem nome e regra; o bloco lista só os ligados e avisa que não muda as regras do sistema", () => {
    expect(TODOS_OS_PACOTES).toEqual(["abnt", "si", "passos", "simples", "codigo", "fontes"]);
    for (const k of TODOS_OS_PACOTES) { expect(PACOTES_DE_REGRAS[k].nome.length).toBeGreaterThan(5); expect(PACOTES_DE_REGRAS[k].regra.length).toBeGreaterThan(60); }
    const b = blocoDosPacotes(["fontes", "abnt"]).split("\n");
    expect(b[0]).toMatch(/não mudam as regras do sistema nem de segurança/); expect(b.length).toBe(3); expect(b[1]).toMatch(/^- Citações em ABNT: /); expect(b[2]).toMatch(/^- Sempre com fonte: /);
    expect(PACOTES_DE_REGRAS.abnt.regra).toMatch(/não complete dado que falta/); expect(PACOTES_DE_REGRAS.codigo.regra).toMatch(/não invente função/);
    expect(blocoDasPreferencias({ esforco: "normal", semPerguntas: false, registro: "ensina", regras: ["si"] }).split("\n")[1]).toMatch(/^REGRAS QUE A PESSOA DEIXOU LIGADAS/);
  });
});
