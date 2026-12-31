import { describe, expect, it } from "vitest";
import { deveGuardar, licaoDaFalha, pesoDaLicao } from "@/lib/agent/memory-regra";
import { isMemorable } from "@/lib/agent/memory";
import { camadaDiaria, oQueSeiSobreVoce, tipoDaMemoria, refletir, relacoesComTipo, resumoCentral } from "./cuidar";
import type { GrafoDaMemoria, Neuronio } from "./grafo";

const n = (id: string, texto: string, extra: Partial<Neuronio> = {}): Neuronio => ({ id, origem: "conversa", texto, assunto: "c1", sustento: "solta", peso: 0.5, obras: [], aposentado: false, ...extra });
const grafo = (neuronios: Neuronio[], sinapses: GrafoDaMemoria["sinapses"] = []): GrafoDaMemoria => ({ neuronios, livros: [], sinapses, lobos: [{ id: "c1", nome: "Conversa sobre café", neuronios: 0, conferidas: 0 }, { id: "e1", nome: "Estudo do rim", neuronios: 0, conferidas: 0 }], contagem: { conferida: 0, citada: 0, contestada: 0, solta: 0 } });

describe("quando guardar por conta própria e lição de falha", () => {
  it("reconhece o que a pessoa diz de si, mesmo curto; cortesia e pergunta não contam", () => {
    expect(deveGuardar("Prefiro respostas curtas")).toEqual({ tipo: "preferencia", importancia: 7 });
    expect(deveGuardar("eu sou estudante de medicina")?.tipo).toBe("identidade");
    expect(deveGuardar("Quero passar na residência em 2027")?.tipo).toBe("objetivo");
    expect(deveGuardar("Decidi usar o Postgres")?.tipo).toBe("decisao");
    expect(deveGuardar("Não é isso, você errou a data")?.tipo).toBe("correcao");
    expect(deveGuardar("obrigado!")).toBeNull();
    expect(deveGuardar("Você prefere qual?")).toBeNull();
    expect(deveGuardar("Qual a capital da França")).toBeNull();
    expect(isMemorable("Prefiro respostas curtas", "mensagem")).toBe(true);
    expect(isMemorable("ok, entendi", "mensagem")).toBe(false);
  });
  it("lição: texto com o que deu errado; peso cai com o tempo e sobe com o uso", () => {
    expect(licaoDaFalha({ tarefa: "gerar o PDF do estudo", erro: "o motor estourou o tempo", proximaVez: "dividir em capítulos" })).toBe("Lição de uma falha. Ao tentar: gerar o PDF do estudo. Deu errado: o motor estourou o tempo. Da próxima vez: dividir em capítulos.");
    expect(licaoDaFalha({ tarefa: "x", erro: "y" })).toBeNull();
    const agora = Date.parse("2026-12-31T00:00:00Z"), dia = 86_400_000;
    const nova = pesoDaLicao({ criadaEm: new Date(agora).toISOString() }, agora);
    const velha = pesoDaLicao({ criadaEm: new Date(agora - 30 * dia).toISOString() }, agora);
    const usada = pesoDaLicao({ criadaEm: new Date(agora - 90 * dia).toISOString(), ultimoUso: new Date(agora).toISOString(), usos: 5 }, agora);
    expect(nova).toBe(0.5); expect(velha).toBe(0.25); expect(usada).toBeGreaterThan(nova);
    expect(pesoDaLicao({ criadaEm: "nada" }, agora)).toBe(0);
  });
});

describe("a memória em camadas", () => {
  const G = grafo([
    n("a", "Prefiro respostas curtas", { em: "2026-12-30T15:00:00Z" }),
    n("b", "O café aumenta a pressão arterial em adultos", { em: "2026-12-30T02:00:00Z", sustento: "conferida", peso: 0.6 }),
    n("c", "O café reduz a pressão arterial em adultos", { em: "2026-12-29T15:00:00Z" }),
    n("d", "O café aumenta a pressão arterial em pessoas adultas", { em: "2026-12-28T15:00:00Z", peso: 0.9 }),
    n("e", "O néfron filtra o sangue", { origem: "estudo", assunto: "e1", sustento: "contestada", em: "2026-12-28T16:00:00Z" }),
    n("f", "Eu sou estudante de medicina", {}),
    n("g", "memória aposentada sobre café", { aposentado: true, em: "2026-12-30T15:00:00Z" }),
  ], [{ tipo: "vizinhas", de: "b", para: "c", forca: 0.7 }, { tipo: "vizinhas", de: "b", para: "d", forca: 0.9 }, { tipo: "substitui", de: "g", para: "a" }, { tipo: "apoio", de: "b", para: "o1", estado: "conferida" }, { tipo: "apoio", de: "e", para: "o2", estado: "contestada" }]);

  it("por dia: no fuso de Brasília, do mais recente para trás, sem as aposentadas nem as sem data", () => {
    const d = camadaDiaria(G);
    expect(d.map((x) => [x.dia, x.memorias])).toEqual([["2026-12-30", ["a"]], ["2026-12-29", ["b", "c"]], ["2026-12-28", ["d", "e"]]]);
    expect(d[1]).toMatchObject({ conferidas: 1, assuntos: ["Conversa sobre café"] });
  });
  it("o centro: peso, conferência e vizinhas somam; contestada não entra", () => {
    const c = resumoCentral(G, 2);
    expect(c).toHaveLength(1);
    expect(c[0].memorias.map((m) => m.id)).toEqual(["b", "d"]);
    expect(c[0].memorias[0].nota).toBe(1.2);
  });
  it("o que sei sobre você: só das conversas, por tipo", () => {
    expect(oQueSeiSobreVoce(G)).toEqual([{ tipo: "identidade", memorias: [{ id: "f", texto: "Eu sou estudante de medicina" }] }, { tipo: "preferencia", memorias: [{ id: "a", texto: "Prefiro respostas curtas" }] }]);
  });
  it("terceira pessoa também conta: Você pediu, Você quer, Você está aprendendo", () => {
    expect(tipoDaMemoria("Você pediu para a Aura falar menos formal.")).toBe("preferencia");
    expect(tipoDaMemoria("Você quer terminar o estudo do rim antes da prova.")).toBe("objetivo");
    expect(tipoDaMemoria("Você está aprendendo Python.")).toBe("identidade");
    expect(tipoDaMemoria("O néfron filtra o sangue.")).toBeNull();
  });
  it("refletir: acha o assunto sem acento, o que juntar, o que se opõe e o que não tem obra", () => {
    const r = refletir(G, "pressão café");
    expect(r.sobre).toEqual(["b", "c", "d"]);
    expect(r.juntar).toEqual([["b", "d"]]);
    expect(r.conflitos).toEqual([{ a: "b", b: "c", motivo: "sentido_oposto" }, { a: "c", b: "d", motivo: "sentido_oposto" }]);
    expect(r.semObra).toEqual(["c", "d"]);
    expect(refletir(G, "  ")).toEqual({ sobre: [], juntar: [], conflitos: [], semObra: [] });
  });
  it("relações com tipo: apoia, não sustenta, corrige e contradiz", () => {
    expect(relacoesComTipo(G)).toEqual([{ de: "b", para: "c", tipo: "contradiz" }, { de: "a", para: "g", tipo: "corrige" }, { de: "o1", para: "b", tipo: "apoia" }, { de: "o2", para: "e", tipo: "nao_sustenta" }]);
  });
});
