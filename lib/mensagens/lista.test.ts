import { describe, it, expect } from "vitest";
import { montarLista, type CanalLinha } from "./lista";

const EU = "a".repeat(24), GI = "b".repeat(24), ANA = "c".repeat(24);
const d = (iso: string) => new Date(iso);
const canal = (p: Partial<CanalLinha> & { id: string }): CanalLinha => ({
  ownerId: EU, titulo: "t", dmCom: null, dmAgente: null, createdAt: d("2026-11-01T00:00:00Z"), updatedAt: d("2026-11-01T00:00:00Z"), ...p,
});
const agentes = [
  { agentKey: "aura", nome: "Aura", avatarUrl: "/a.png" },
  { agentKey: "examiner", nome: "Examiner", avatarUrl: null },
  { agentKey: "nina", nome: "Nina", avatarUrl: null },
];
const pessoas = new Map([[GI, { nome: "Giulia", avatar: "/g.png" }], [ANA, { nome: "Ana", avatar: null }]]);

describe("montarLista", () => {
  it("agente sem conversa aparece com id null; a Aura vem primeiro", () => {
    const r = montarLista({ eu: EU, canais: [], ultimas: new Map(), naoLidas: new Map(), agentes, pessoas });
    expect(r.agentes.map((a) => [a.chave, a.id])).toEqual([["aura", null], ["examiner", null], ["nina", null]]);
    expect(r.conversas).toEqual([]);
  });

  it("duas conversas da Aura (corrida entre abas) → uma linha só, a mais antiga", () => {
    const canais = [
      canal({ id: "novo", dmAgente: "aura", createdAt: d("2026-11-02T00:00:00Z") }),
      canal({ id: "velho", dmAgente: "aura", createdAt: d("2026-11-01T00:00:00Z") }),
    ];
    const r = montarLista({ eu: EU, canais, ultimas: new Map(), naoLidas: new Map(), agentes, pessoas });
    expect(r.agentes.filter((a) => a.chave === "aura").map((a) => a.id)).toEqual(["velho"]);
  });

  it("conversa privada leva o nome do OUTRO lado, seja eu o dono ou o convidado", () => {
    const canais = [canal({ id: "c1", ownerId: EU, dmCom: GI }), canal({ id: "c2", ownerId: ANA, dmCom: EU })];
    const r = montarLista({ eu: EU, canais, ultimas: new Map(), naoLidas: new Map(), agentes, pessoas });
    expect(r.conversas.map((c) => [c.id, c.tipo, c.titulo, c.chave])).toEqual(expect.arrayContaining([["c1", "pessoa", "Giulia", GI], ["c2", "pessoa", "Ana", ANA]]));
  });

  it("conversas em ordem da última mensagem; grupo usa o título; não lidas e prévia com 'Você'", () => {
    const canais = [canal({ id: "g", titulo: "TCC" }), canal({ id: "p", dmCom: GI })];
    const ultimas = new Map([
      ["g", { autorTipo: "humano", autorId: EU, texto: "  oi\n\n  gente ", createdAt: d("2026-11-28T10:00:00Z") }],
      ["p", { autorTipo: "humano", autorId: GI, texto: "e aí", createdAt: d("2026-11-28T11:00:00Z") }],
    ]);
    const r = montarLista({ eu: EU, canais, ultimas, naoLidas: new Map([["p", 2]]), agentes, pessoas });
    expect(r.conversas.map((c) => c.id)).toEqual(["p", "g"]);
    expect(r.conversas[0]).toMatchObject({ tipo: "pessoa", naoLidas: 2, ultima: { texto: "e aí", autorNome: "Giulia", em: "2026-11-28T11:00:00.000Z" } });
    expect(r.conversas[1]).toMatchObject({ tipo: "grupo", titulo: "TCC", naoLidas: 0, ultima: { texto: "oi gente", autorNome: "Você" } });
  });

  it("agentes: Aura primeiro, depois os que têm conversa pela última mensagem, depois os sem conversa", () => {
    const canais = [canal({ id: "n", dmAgente: "nina" }), canal({ id: "e", dmAgente: "examiner" })];
    const ultimas = new Map([
      ["n", { autorTipo: "agente", autorId: "nina", texto: "oi", createdAt: d("2026-11-28T09:00:00Z") }],
      ["e", { autorTipo: "agente", autorId: "examiner", texto: "pergunta 1", createdAt: d("2026-11-28T12:00:00Z") }],
    ]);
    const r = montarLista({ eu: EU, canais, ultimas, naoLidas: new Map([["e", 1]]), agentes, pessoas });
    expect(r.agentes.map((a) => a.chave)).toEqual(["aura", "examiner", "nina"]);
    expect(r.agentes[1]).toMatchObject({ id: "e", tipo: "agente", titulo: "Examiner", naoLidas: 1, ultima: { autorNome: "Examiner" } });
  });

  it("conversa com agente que saiu do roster não some da lista (vira linha de agente com o agentKey)", () => {
    const r = montarLista({ eu: EU, canais: [canal({ id: "x", dmAgente: "medicina", titulo: "Osler" })], ultimas: new Map(), naoLidas: new Map(), agentes, pessoas });
    expect(r.agentes.find((a) => a.chave === "medicina")).toMatchObject({ id: "x", titulo: "Osler" });
  });
});

describe("semDuplicadas", () => {
  it("fica só a conversa mais antiga de cada agente; as outras conversas passam intactas", async () => {
    const { semDuplicadas } = await import("./lista");
    const r = semDuplicadas([
      canal({ id: "nova", dmAgente: "aura", createdAt: d("2026-11-02T00:00:00Z") }),
      canal({ id: "g" }),
      canal({ id: "velha", dmAgente: "aura", createdAt: d("2026-11-01T00:00:00Z") }),
      canal({ id: "ex", dmAgente: "examiner" }),
    ]);
    expect(r.map((c) => c.id)).toEqual(["g", "velha", "ex"]);
  });
});
