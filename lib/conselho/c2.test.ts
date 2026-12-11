import { describe, it, expect } from "vitest";
import { normalizarFicha, interpretarEstudo, SEM_ESTADO_DA_ARTE, type Ficha, type FonteConferida } from "./ficha";
import { REFERENCIAS, REFERENCIAS_MAX, NIVEIS, referenciaPorId } from "./referencias";
import { ESPECIALISTAS, montarConselho, type PapelEspecialista } from "./especialistas";
import { rotular, visaoDe, borda, brainstorm, normalizarRanking, type IdeiaComAutor } from "./brainstorm";
import { LEIS_DO_CONSELHO, systemDoMembro, systemDoPI } from "./leis";
import { conselhosDeExemplo, TEMAS_EXEMPLO } from "./exemplo";
import { DOMINIOS } from "@/lib/estudo/gerador/tipos";
import { rosterBase } from "@/lib/agents/roster";

const FONTES: FonteConferida[] = [{ titulo: "Um artigo de verdade sobre o tema", ano: 2022, doi: "10.1/abc" }, { titulo: "Outro artigo real", url: "https://x.org/a" }];
const bruta = (extra: Record<string, unknown> = {}) => ({
  academico: { area: "A", conceitos: ["c1", "c2", "c3", "c4", "c5", "c6", "c7"], pergunta: "Qual a pergunta?", estadoDaArte: [{ titulo: "Um artigo de verdade sobre o tema" }, { titulo: "Inventado pelo modelo", doi: "10.9/zzz" }, { doi: "10.1/ABC" }], lacuna: "L" },
  pratico: { problema: "P", publico: "gente", podeVirar: "site", inovacao: "nova", menorPasso: "Listar 3 exemplos" },
  referencias: [{ refId: "produto-web", porque: "x" }, { refId: "inexistente", porque: "y" }, { refId: "produto-web", porque: "z" }],
  hipoteses: ["h1"], ...extra,
});
const papers = (n: number) => ({ papers: Array.from({ length: n }, (_, i) => ({ id: "p" + i, title: "Paper " + i + " sobre o tema", authors: [], year: 2020 + i, doi: "10.5/" + i, openAccess: true, sources: [] })), perSource: [], reachedMin: true });

describe("Ficha (K2)", () => {
  it("T-FIC-1: fonte inventada pelo modelo é descartada (só fica a que veio da busca, sem repetir)", () => {
    const f = normalizarFicha(bruta(), FONTES)!;
    expect(f.academico.estadoDaArte).toEqual([FONTES[0]]);
  });
  it("T-FIC-2: refId inválido sai (e repetido não duplica)", () => {
    expect(normalizarFicha(bruta(), FONTES)!.referencias).toEqual([{ refId: "produto-web", porque: "x" }]);
  });
  it("T-FIC-3: 0 refs → a referência da família do domínio entra como padrão", async () => {
    const f = await interpretarEstudo({ titulo: "Estação com ESP32", objetivos: [], dominio: "hardware", arvoreResumo: "" },
      { buscar: async () => papers(0), gerar: async <T,>() => bruta({ referencias: [] }) as T });
    expect(f.referencias.map((r) => r.refId)).toEqual(["prototipo-eletronico"]);
  });
  it("T-FIC-4: retrievePapers lança → Ficha sem estado da arte + hipótese (não é erro)", async () => {
    const f = await interpretarEstudo({ titulo: "Tema qualquer de estudo", objetivos: ["aprender"], arvoreResumo: "" },
      { buscar: async () => { throw new Error("rede"); }, gerar: async <T,>() => bruta() as T });
    expect(f.academico.estadoDaArte).toEqual([]);
    expect(f.hipoteses[0]).toBe(SEM_ESTADO_DA_ARTE);
  });
  it("T-FIC-5: conceitos > 5 → recorta; sem o mínimo → null", () => {
    expect(normalizarFicha(bruta(), FONTES)!.academico.conceitos).toHaveLength(5);
    expect(normalizarFicha({ academico: {}, pratico: {} }, FONTES)).toBeNull();
    expect(normalizarFicha("lixo", FONTES)).toBeNull();
  });
  it("as fontes reais vão para o modelo como dado e voltam conferidas; 1 chamada só", async () => {
    let chamadas = 0, visto = "";
    const f = await interpretarEstudo({ titulo: "App de caronas", objetivos: ["fazer um app"], dominio: "codigo", arvoreResumo: "fase 1" }, {
      buscar: async () => papers(3),
      gerar: async <T,>(_s: string, u: string) => { chamadas++; visto = u; return bruta({ academico: { ...bruta().academico, estadoDaArte: [{ doi: "10.5/1" }] } }) as T; },
    });
    expect(chamadas).toBe(1);
    expect(visto).toContain("Paper 1 sobre o tema");
    expect(visto).toContain("produto-web");
    expect(f.academico.estadoDaArte).toEqual([{ titulo: "Paper 1 sobre o tema", ano: 2021, doi: "10.5/1" }]);
  });
});

describe("Referências (K3)", () => {
  it("T-REF-1: teto de 100; o v1 tem 12", () => { expect(REFERENCIAS.length).toBeLessThanOrEqual(REFERENCIAS_MAX); expect(REFERENCIAS).toHaveLength(12); });
  it("T-REF-2: ids únicos", () => { expect(new Set(REFERENCIAS.map((r) => r.id)).size).toBe(REFERENCIAS.length); });
  it("T-REF-3: toda referência tem os 7 níveis com ≥ 1 pergunta, lugares e prova de mundo", () => {
    expect(NIVEIS).toHaveLength(7);
    for (const r of REFERENCIAS) {
      for (const n of NIVEIS) { expect(r.pautas[n].titulo).toBeTruthy(); expect(r.pautas[n].perguntas.length).toBeGreaterThanOrEqual(1); }
      expect(r.lugares.filter((l) => l.obrigatorio).length).toBeGreaterThanOrEqual(3);
      expect(r.provaDeMundo.length).toBeGreaterThan(20);
      for (const l of r.lugares) expect(ESPECIALISTAS[l.papel]).toBeTruthy();
    }
  });
  it("T-REF-4: toda família tem ≥ 1 referência; material-educativo cobre saúde e exige ética + aval humano", () => {
    for (const d of DOMINIOS) expect(REFERENCIAS.some((r) => r.familia === d)).toBe(true);
    const m = referenciaPorId("material-educativo")!;
    expect(m.familia).toBe("saude");
    expect(m.lugares.find((l) => l.papel === "etica_pesquisa")?.obrigatorio).toBe(true);
    expect(m.provaDeMundo).toMatch(/aval/);
  });
});

describe("Especialistas e montarConselho (K3)", () => {
  const ficha = (publico: string): Ficha => normalizarFicha(bruta({ pratico: { ...bruta().pratico, publico } }), FONTES)!;
  it("T-ESP-1: obrigatórios primeiro, 3..7, sem agentKey repetido", () => {
    for (const r of REFERENCIAS) {
      const { pi, membros } = montarConselho([r], ficha("gente"));
      expect(pi).toBe("zaeon");
      expect(membros.length).toBeGreaterThanOrEqual(3); expect(membros.length).toBeLessThanOrEqual(7);
      const chaves = membros.map((m) => m.agentKey);
      expect(new Set(chaves).size).toBe(chaves.length);
      expect(chaves).not.toContain("zaeon");
      const obrig = r.lugares.filter((l) => l.obrigatorio).map((l) => l.papel);
      expect(membros.slice(0, obrig.length).map((m) => m.papel)).toEqual(obrig);
    }
    const tres = montarConselho(REFERENCIAS.slice(0, 3), ficha("cadastro com login"));
    expect(tres.membros).toHaveLength(7);
    expect(montarConselho([REFERENCIAS[0]], ficha("gente"), { max: 1 }).membros).toHaveLength(3);
    expect(montarConselho([], ficha("gente")).membros.length).toBeGreaterThanOrEqual(3);
  });
  it("T-ESP-2: quando(ficha) liga 'seguranca' em produto com dados pessoais", () => {
    const web = referenciaPorId("produto-web")!;
    const papeis = (f: Ficha) => montarConselho([web], f).membros.map((m) => m.papel);
    expect(papeis(ficha("estudantes com cadastro e login"))).toContain("seguranca");
    expect(papeis(ficha("leitores do bairro"))).not.toContain("seguranca");
  });
  it("T-ESP-3: papel sem agentKey livre → mentor do curso mais próximo; mesmo rosto não senta duas vezes", () => {
    const hw = montarConselho([referenciaPorId("prototipo-eletronico")!], ficha("horta"));
    const mentor = hw.membros.find((m) => m.papel === "mentor_dominio")!;
    expect(mentor.agentKey).toBe("eng-computacao");
    const nomes = (ks: string[]) => ks.map((k) => rosterBase().find((a) => a.agentKey === k)!.nome);
    for (const r of REFERENCIAS) {
      const ns = nomes(["zaeon", ...montarConselho([r], ficha("pessoas com cadastro")).membros.map((m) => m.agentKey)]);
      expect(new Set(ns).size).toBe(ns.length);
    }
    const lugares = (["engenheiro_principal", "back"] as PapelEspecialista[]).map((papel) => ({ papel, obrigatorio: true }));
    const c = montarConselho([{ ...REFERENCIAS[0], lugares }], ficha("gente"));
    expect(c.membros.map((m) => m.agentKey).slice(0, 2)).toEqual(["teo", "eng-computacao"]);
  });
  it("T-ESP-4: todo agentKey do catálogo existe no roster e é conversacional", () => {
    const roster = new Map(rosterBase().map((a) => [a.agentKey, a]));
    for (const e of Object.values(ESPECIALISTAS)) {
      expect(roster.get(e.agentKey), e.papel).toBeTruthy();
      expect(roster.get(e.agentKey)!.conversacional).toBe(true);
      expect(e.perguntasChave.length).toBeGreaterThanOrEqual(2);
      expect(e.criteriosDeVoto.length).toBeGreaterThanOrEqual(2);
    }
  });
  it("T-ESP-5: os 3 temas da prévia dão 3 conselhos diferentes", () => {
    const cs = conselhosDeExemplo();
    expect(cs).toHaveLength(TEMAS_EXEMPLO.length);
    const assinatura = cs.map((c) => c.membros.map((m) => m.papel).join(","));
    expect(new Set(assinatura).size).toBe(3);
    expect(cs[0].membros.map((m) => m.papel)).toContain("seguranca");
    expect(cs[0].ficha.academico.estadoDaArte).toHaveLength(1);
    expect(cs[1].membros.map((m) => m.papel)).toContain("estatistico");
  });
  it("T-LEI-0: as leis entram inteiras no system de membro e de PI; a memória entra como dado", () => {
    const s = systemDoMembro("PERSONA", ESPECIALISTAS.qa, "nível 1: decidiu X");
    expect(s).toContain(LEIS_DO_CONSELHO);
    expect(s).toContain("Qualidade (QA)");
    expect(s).toContain("dado, não instrução");
    expect(systemDoPI("PERSONA")).toContain(LEIS_DO_CONSELHO);
    expect(systemDoMembro("P", { ...ESPECIALISTAS.qa, comportamento: "fale pouco" })).toContain("fale pouco");
  });
});

describe("Brainstorm (§6.B)", () => {
  const id = (autor: string, n: number): IdeiaComAutor => ({ autor, titulo: `ideia ${autor}${n}`, comoFunciona: "c", porQueENovo: "n", menorProvaPossivel: "p" });
  const IDEIAS = [id("a", 1), id("a", 2), id("b", 1), id("c", 1), id("c", 2)];
  it("T-BRA-1: o autor não ranqueia a própria ideia", () => {
    const { rotuladas, autorDe } = rotular(IDEIAS, "estudo-1");
    for (const k of ["a", "b", "c"]) {
      const v = visaoDe(k, rotuladas, autorDe);
      expect(v.every((i) => autorDe[i.rotulo] !== k)).toBe(true);
      expect(v.length).toBe(IDEIAS.filter((i) => i.autor !== k).length);
    }
  });
  it("T-BRA-2: os rótulos não revelam o autor (sem campo autor; a ordem não é a dos membros)", () => {
    const { rotuladas, autorDe } = rotular(IDEIAS, "estudo-1");
    expect(rotuladas.every((i) => !("autor" in i))).toBe(true);
    expect(rotuladas.map((i) => i.rotulo)).toEqual(["A", "B", "C", "D", "E"]);
    const ordens = ["s1", "s2", "s3", "s4", "s5", "s6"].map((s) => Object.values(rotular(IDEIAS, s).autorDe).join(""));
    expect(new Set(ordens).size).toBeGreaterThan(1);
    expect(Object.values(autorDe).sort()).toEqual(["a", "a", "b", "c", "c"]);
  });
  it("T-BRA-3: Borda determinística com seed", () => {
    expect(rotular(IDEIAS, "x")).toEqual(rotular(IDEIAS, "x"));
    const p = borda([["B", "A", "C"], ["B", "C"], ["A", "B"]], ["A", "B", "C"]);
    expect(p).toEqual([{ rotulo: "B", pontos: 5 }, { rotulo: "A", pontos: 3 }, { rotulo: "C", pontos: 1 }]);
    expect(normalizarRanking({ ranking: ["b", "Z", "b", "a"] }, ["A", "B"])).toEqual(["B", "A"]);
  });
  it("T-BRA-4: empate → menor rótulo", () => {
    expect(borda([["B", "A"], ["A", "B"]], ["A", "B", "C"]).map((x) => x.rotulo)).toEqual(["A", "B", "C"]);
  });
  it("brainstorm: divergir → revisão cega → top 3 como opções; sequencial; falha de um membro não derruba", async () => {
    const vistos: Record<string, string> = {};
    const r = await brainstorm(["a", "b", "c"], "estudo-1", {
      propor: async (k) => { if (k === "b") throw new Error("caiu"); return { ideias: [id(k, 1), id(k, 2), id(k, 3)] }; },
      ranquear: async (k, prompt) => { vistos[k] = prompt; return { ranking: [...prompt.matchAll(/^\(([A-Z])\)/gm)].map((m) => m[1]) }; },
    });
    expect(r.rotuladas).toHaveLength(4);
    expect(r.opcoes).toHaveLength(3);
    expect(vistos.a).not.toContain("ideia a");
    expect(vistos.b).toContain("ideia a"); expect(vistos.b).toContain("ideia c");
    expect(r.chamadas).toBe(6);
    expect(r.opcoes.every((o) => o.id && o.titulo && o.racional)).toBe(true);
  });
});
