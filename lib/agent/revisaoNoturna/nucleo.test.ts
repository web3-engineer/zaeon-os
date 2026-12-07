import { describe, it, expect } from "vitest";
import {
  amostrar, lerEscolha, lerProposta, lerReflexao, podeSondar, propostasDaNoite, resumir, vereditoDasOrdens, conversaEmTexto,
  type Caso, type TurnoAmostravel,
} from "./nucleo";
import { comAprendidos, EXEMPLOS } from "@/lib/agent/roteadorKnn";
// @ts-expect-error — script .mjs sem tipos (roda no workflow, fora do build)
import { aplicar } from "../../../scripts/revisao-roteamento/aplicar-propostas.mjs";

const turno = (id: string, userId: string, intent: any, extra: Partial<TurnoAmostravel> = {}): TurnoAmostravel => ({
  id, userId, prompt: `p ${id}`, rota: { intent, via: "knn" }, status: "done", createdAt: new Date(), ...extra,
});

describe("amostra", () => {
  const turnos = [
    ...Array.from({ length: 10 }, (_, i) => turno(`e${i}`, `u${i}`, "explicar_conceito")),
    turno("f1", "ua", "pesquisar_fontes"), turno("c1", "ub", "conversa"),
    turno("x1", "uc", "explicar_conceito", { status: "error" }),
    turno("x2", "ud", "explicar_conceito", { rota: null }),
    turno("x3", "ue", "explicar_conceito", { rota: { intent: "explicar_conceito", via: "cache" } }),
  ];

  it("variada por intenção: as raras entram mesmo com 10 explicar_conceito na fila", () => {
    const a = amostrar(turnos, { n: 4, semente: "2026-12-07" });
    expect(a).toHaveLength(4);
    expect(new Set(a.map((t) => t.rota!.intent))).toEqual(new Set(["explicar_conceito", "pesquisar_fontes", "conversa"]));
  });

  it("só turno pronto, com rota gravada e fora do cache", () => {
    const ids = amostrar(turnos, { n: 50, semente: "s" }).map((t) => t.id);
    expect(ids).not.toContain("x1"); expect(ids).not.toContain("x2"); expect(ids).not.toContain("x3");
  });

  it("no máximo 2 por pessoa, e a mesma semente reamostra igual", () => {
    const mesma = Array.from({ length: 6 }, (_, i) => turno(`m${i}`, "uX", "duvida_rapida"));
    expect(amostrar(mesma, { n: 6, semente: "s" })).toHaveLength(2);
    expect(amostrar(turnos, { n: 5, semente: "d" }).map((t) => t.id)).toEqual(amostrar(turnos, { n: 5, semente: "d" }).map((t) => t.id));
  });
});

describe("propositor", () => {
  it("concordar ou inventar intenção = manter a base", () => {
    expect(lerProposta({ intent: "pesquisar_fontes" }, "pesquisar_fontes").intent).toBeNull();
    expect(lerProposta({ intent: "inventada" }, "conversa").intent).toBeNull();
    expect(lerProposta(null, "conversa").intent).toBeNull();
    expect(lerProposta({ intent: "sobre_a_aura", motivo: "pergunta sobre ela" }, "pesquisar_fontes")).toEqual({ intent: "sobre_a_aura", motivo: "pergunta sobre ela" });
  });

  it("intenção com efeito colateral não é sondada", () => {
    expect(podeSondar("pesquisar_fontes", "sobre_a_aura")).toBeNull();
    expect(podeSondar("gerar_artefato", "explicar_conceito")).toMatch(/efeito colateral/);
    expect(podeSondar("explicar_conceito", "criar_trabalho")).toMatch(/efeito colateral/);
  });

  it("a conversa entra com a mensagem atual marcada", () => {
    const t = conversaEmTexto([{ role: "user", text: "voce consegue ler documentos" }, { role: "model", text: "Sim." }], "e buscar na internet?");
    expect(t).toBe("PESSOA: voce consegue ler documentos\nAURA: Sim.\nPESSOA (mensagem atual): e buscar na internet?");
  });
});

describe("juiz cego nas duas ordens", () => {
  it("lê a escolha", () => {
    expect(lerEscolha({ escolha: "a" })).toBe("A");
    expect(lerEscolha({ escolha: "Empate" })).toBe("empate");
    expect(lerEscolha({ escolha: "C" })).toBeNull();
  });

  it("só conta quando as duas ordens concordam (ordem 1: prod=A; ordem 2: prod=B)", () => {
    expect(vereditoDasOrdens("B", "A")).toBe("rota_errada");   // a proposta venceu nas duas
    expect(vereditoDasOrdens("A", "B")).toBe("rota_certa");    // prod venceu nas duas
    expect(vereditoDasOrdens("empate", "empate")).toBe("sem_efeito");
    expect(vereditoDasOrdens("A", "A")).toBe("confundido");    // sempre a 1ª posição = viés, não lição
    expect(vereditoDasOrdens("B", "empate")).toBe("confundido");
    expect(vereditoDasOrdens(null, "A")).toBe("confundido");
  });
});

describe("reflexão → exemplo pro kNN", () => {
  const ctx = { intent: "sobre_a_aura" as const, turnoId: "t1", existentes: ["você busca na internet?"] };

  it("exemplo curto e limpo vira proposta", () => {
    expect(lerReflexao({ exemplo: "você consegue abrir planilhas?", cue: "pergunta sobre capacidade", confianca: "alta" }, ctx))
      .toEqual({ intent: "sobre_a_aura", exemplo: "você consegue abrir planilhas?", cue: "pergunta sobre capacidade", confianca: "alta", turnoId: "t1" });
  });

  it("sem exemplo, longo, com cara de dado pessoal, ou repetido: fora", () => {
    expect(lerReflexao({ exemplo: null }, ctx)).toBeNull();
    expect(lerReflexao({ exemplo: Array(20).fill("palavra").join(" ") }, ctx)).toBeNull();
    for (const ruim of ["manda pra joao@x.com", "meu cpf 123.456.789-00", "lê https://x.com", "liga 11987654321"]) {
      expect(lerReflexao({ exemplo: ruim }, ctx), ruim).toBeNull();
    }
    expect(lerReflexao({ exemplo: "Você busca na internet" }, ctx)).toBeNull();
  });
});

describe("relatório", () => {
  const casos: Caso[] = [
    { turnoId: "1", intentProd: "pesquisar_fontes", via: "knn", intentProposta: "sobre_a_aura", sondado: true, veredito: "rota_errada",
      proposta: { intent: "sobre_a_aura", exemplo: "você tem acesso à web?", cue: "c", confianca: "alta", turnoId: "1" } },
    { turnoId: "2", intentProd: "pesquisar_fontes", via: "knn", intentProposta: "sobre_a_aura", sondado: true, veredito: "rota_errada",
      proposta: { intent: "sobre_a_aura", exemplo: "Você tem acesso à web?", cue: "c", confianca: "media", turnoId: "2" } },
    { turnoId: "3", intentProd: "explicar_conceito", via: "modelo", intentProposta: null, sondado: false },
    { turnoId: "4", intentProd: "explicar_conceito", via: "modelo", intentProposta: "gerar_artefato", sondado: false, motivoNaoSondado: "x" },
    { turnoId: "5", intentProd: "duvida_rapida", via: "knn", intentProposta: "explicar_conceito", sondado: true, veredito: "confundido" },
  ];

  it("conta por veredito, por intenção, por via e as trocas confirmadas", () => {
    const r = resumir(casos);
    expect(r).toMatchObject({ amostrados: 5, mantidos: 1, sondados: 3, naoSondados: 1 });
    expect(r.vereditos).toEqual({ rota_certa: 0, rota_errada: 2, sem_efeito: 0, confundido: 1 });
    expect(r.porVia.knn).toEqual({ turnos: 3, erradas: 2 });
    expect(r.trocasConfirmadas).toEqual({ "pesquisar_fontes→sobre_a_aura": 2 });
  });

  it("propostas: só de rota_errada, sem repetir frase", () => {
    expect(propostasDaNoite(casos).map((p) => p.exemplo)).toEqual(["você tem acesso à web?"]);
  });
});

describe("exemplos aprendidos (o que o PR aprovado muda)", () => {
  it("entram na intenção certa; desconhecida, vazia ou repetida é ignorada", () => {
    const r = comAprendidos({ ...EXEMPLOS, sobre_a_aura: ["você busca na internet?"] }, [
      { intent: "sobre_a_aura", exemplo: "você lê slides?" },
      { intent: "sobre_a_aura", exemplo: "Você busca na internet?" },
      { intent: "nao_existe", exemplo: "x" },
      { intent: "conversa", exemplo: "  " },
    ]);
    expect(r.sobre_a_aura).toEqual(["você busca na internet?", "você lê slides?"]);
    expect(r.conversa).toEqual(EXEMPLOS.conversa);
  });

  it("o script do workflow junta as propostas sem repetir e marca a origem", () => {
    const base = { _leia: "x", exemplos: [{ intent: "sobre_a_aura", exemplo: "você lê slides?" }] };
    const { json, entraram } = aplicar(base, [
      { intent: "sobre_a_aura", exemplo: "você lê slides?", cue: "c", confianca: "alta" },
      { intent: "sobre_a_aura", exemplo: "você abre planilha?", cue: "c", confianca: "alta" },
    ], "2026-12-08");
    expect(entraram).toBe(1);
    expect(json._leia).toBe("x");
    expect(json.exemplos.at(-1)).toEqual({ intent: "sobre_a_aura", exemplo: "você abre planilha?", cue: "c", confianca: "alta", origem: "revisao-noturna 2026-12-08" });
  });
});
