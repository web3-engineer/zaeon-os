import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SkillNodeState, SkillTreeDTO } from "@/lib/skilltree/types";
import { fakeDb, type FakeDb } from "./fakeDb";
import {
  acrescentarBloco, comecarTesteIndividual, criarSala, entrarComConvite, gerarLinkConvite, lerSala, listarSalas,
  removerMembro, responderTesteIndividual, type DbColetivo, type Deps,
} from "./server";

process.env.NEXTAUTH_SECRET = "segredo-de-teste";

const ANA = "a".repeat(24), BIA = "b".repeat(24), CAIO = "c".repeat(24);
const nos = (m: Record<string, number> = {}): SkillNodeState[] => [
  { id: "n1", title: "Limites", branch: "teoria", level: 1, prereqs: [], summary: "r1", mastery: m.n1 ?? 0, status: "available" },
  { id: "n2", title: "Derivadas", branch: "teoria", level: 2, prereqs: ["n1"], summary: "r2", mastery: m.n2 ?? 0, status: "locked" },
];
const arvoreOk: SkillTreeDTO = { topicSlug: "calculo", topicLabel: "Cálculo", nodes: nos(), model: "x", degraded: false };

let db: FakeDb;
let dominio: Record<string, Record<string, number>>;
let deps: Deps;
const falas: string[] = [];
const efeitos = { falar: vi.fn(async (_c: string, t: string) => { falas.push(t); }) };
const genPerguntas = vi.fn(async () => ({ perguntas: ["p1?", "p2?", "p3?"] })) as any;
const genNota = (nota: number) => vi.fn(async () => ({ nota, comentario: "ok" })) as any;

beforeEach(() => {
  db = fakeDb();
  dominio = {};
  falas.length = 0;
  deps = {
    arvore: async () => arvoreOk,
    progresso: async (userId) => ({ topicLabel: "Cálculo", states: nos(dominio[userId]) }),
    pessoas: async (ids) => new Map(ids.map((id) => [id, { nome: id === ANA ? "Ana" : id === BIA ? "Bia" : "Caio", avatar: null }])),
  };
});
const D = () => db as unknown as DbColetivo;

async function salaCom(...membros: string[]) {
  const r = await criarSala(D(), { ownerId: ANA, titulo: "Turma", topico: "Cálculo" }, deps);
  if (!r.ok) throw new Error("criar");
  const link = (await gerarLinkConvite(D(), r.id, ANA))!;
  const token = decodeURIComponent(link.split("convite=")[1]);
  for (const m of membros) expect(await entrarComConvite(D(), r.id, m, token)).toBe(true);
  return { id: r.id, token };
}

async function passarNoIndividual(salaId: string, userId: string, nodeId = "n1") {
  dominio[userId] = { ...(dominio[userId] ?? {}), [nodeId]: 0.9 };
  const c = await comecarTesteIndividual(D(), { salaId, userId, nodeId }, deps, genPerguntas);
  if (!c.ok) throw new Error(c.reason);
  let r: any;
  for (let i = 0; i < 3; i++) r = await responderTesteIndividual(D(), { salaId, userId, testeId: c.teste.id, resposta: "explico com minhas palavras" }, deps, genNota(2), efeitos);
  return r;
}

describe("criar e ler", () => {
  it("árvore de reserva (degraded) não vira sala", async () => {
    const r = await criarSala(D(), { ownerId: ANA, titulo: "T", topico: "Cálculo" }, { arvore: async () => ({ ...arvoreOk, degraded: true }) });
    expect(r).toEqual({ ok: false, reason: "arvore_indisponivel" });
    expect(db.salaColetiva.linhas).toHaveLength(0);
  });
  it("cria a sala e o canal da turma marcado com a sala", async () => {
    const { id } = await salaCom();
    expect(db.canal.linhas[0]).toMatchObject({ acesso: "turma", agentes: ["aura", "examiner"], salaColetivaId: id });
    expect((await listarSalas(D(), ANA))[0]).toMatchObject({ id, souDono: true, pessoas: 1 });
  });
  it("quem não participa não lê (null → 404)", async () => {
    const { id } = await salaCom();
    expect(await lerSala(D(), id, BIA, deps)).toBeNull();
  });
  it("o começo aparece e o resto fica escondido", async () => {
    const { id } = await salaCom();
    const s = (await lerSala(D(), id, ANA, deps))!;
    expect(s.eu.temas.map((t) => t.id)).toEqual(["n1"]);
    expect(s.eu.aFrente).toBe(1);
  });
});

describe("convite", () => {
  it("entrar 2× não duplica; entra no canal também", async () => {
    const { id, token } = await salaCom(BIA);
    expect(await entrarComConvite(D(), id, BIA, token)).toBe(true);
    expect(db.salaColetiva.linhas[0].membros).toEqual([BIA]);
    expect(db.canal.linhas[0].membros).toEqual([BIA]);
  });
  it("convite de outra sala ou com o sal trocado não entra", async () => {
    const a = await salaCom();
    const b = await criarSala(D(), { ownerId: ANA, titulo: "Outra", topico: "Cálculo" }, deps);
    expect(await entrarComConvite(D(), (b as any).id, BIA, a.token)).toBe(false);
    db.salaColetiva.linhas[0].conviteSalt = "trocado";
    expect(await entrarComConvite(D(), a.id, BIA, a.token)).toBe(false);
  });
  it("só o dono gera link e remove", async () => {
    const { id } = await salaCom(BIA);
    expect(await gerarLinkConvite(D(), id, BIA)).toBeNull();
    expect(await removerMembro(D(), id, BIA, ANA)).toBe(false);
    expect(await removerMembro(D(), id, ANA, BIA)).toBe(true);
    expect(db.canal.linhas[0].membros).toEqual([]);
  });
});

describe("teste individual (a trava)", () => {
  it("tema escondido ou sem domínio → travado; forjado → not_found", async () => {
    const { id } = await salaCom();
    expect(await comecarTesteIndividual(D(), { salaId: id, userId: ANA, nodeId: "n1" }, deps, genPerguntas)).toEqual({ ok: false, reason: "travado" });
    dominio[ANA] = { n1: 1, n2: 1 };
    expect(await comecarTesteIndividual(D(), { salaId: id, userId: ANA, nodeId: "n2" }, deps, genPerguntas)).toEqual({ ok: false, reason: "travado" });
    expect(await comecarTesteIndividual(D(), { salaId: id, userId: ANA, nodeId: "zz" }, deps, genPerguntas)).toEqual({ ok: false, reason: "not_found" });
  });
  it("modelo fora → modelo e nada gravado", async () => {
    const { id } = await salaCom();
    dominio[ANA] = { n1: 0.9 };
    expect(await comecarTesteIndividual(D(), { salaId: id, userId: ANA, nodeId: "n1" }, deps, vi.fn(async () => null) as any)).toEqual({ ok: false, reason: "modelo" });
    expect(db.testeSala.linhas).toHaveLength(0);
  });
  it("aprovado destrava o próximo tema", async () => {
    const { id } = await salaCom();
    const r = await passarNoIndividual(id, ANA);
    expect(r.fim).toEqual({ aprovado: true, soma: 6 });
    const s = (await lerSala(D(), id, ANA, deps))!;
    expect(s.eu.temas.map((t) => [t.id, t.status])).toEqual([["n1", "aprovado"], ["n2", "liberado"]]);
  });
  it("4ª tentativa em 24 h → limite", async () => {
    const { id } = await salaCom();
    dominio[ANA] = { n1: 0.9 };
    for (let i = 0; i < 3; i++) {
      const c = await comecarTesteIndividual(D(), { salaId: id, userId: ANA, nodeId: "n1" }, deps, genPerguntas);
      if (!c.ok) throw new Error(c.reason);
      for (let j = 0; j < 3; j++) await responderTesteIndividual(D(), { salaId: id, userId: ANA, testeId: c.teste.id, resposta: "x y" }, deps, genNota(0), efeitos);
    }
    expect(await comecarTesteIndividual(D(), { salaId: id, userId: ANA, nodeId: "n1" }, deps, genPerguntas)).toEqual({ ok: false, reason: "limite" });
  });
  it("duas respostas à mesma pergunta: só uma é corrigida", async () => {
    const { id } = await salaCom();
    dominio[ANA] = { n1: 0.9 };
    const c = await comecarTesteIndividual(D(), { salaId: id, userId: ANA, nodeId: "n1" }, deps, genPerguntas);
    if (!c.ok) throw new Error();
    const [a, b] = await Promise.all([
      responderTesteIndividual(D(), { salaId: id, userId: ANA, testeId: c.teste.id, resposta: "um" }, deps, genNota(2), efeitos),
      responderTesteIndividual(D(), { salaId: id, userId: ANA, testeId: c.teste.id, resposta: "dois" }, deps, genNota(2), efeitos),
    ]);
    expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
    expect(db.testeSala.linhas[0].notas).toEqual([2]);
  });
});

describe("gancho do coletivo", () => {
  it("sozinho no tema não abre coletivo; o segundo que aprova abre e o Examiner chama", async () => {
    const { id } = await salaCom(BIA, CAIO);
    await passarNoIndividual(id, ANA);
    expect(db.testeSala.linhas.filter((t) => t.tipo === "coletivo")).toHaveLength(0);
    await passarNoIndividual(id, BIA);
    const col = db.testeSala.linhas.filter((t) => t.tipo === "coletivo");
    expect(col).toHaveLength(1);
    expect(col[0]).toMatchObject({ status: "aguardando", participantes: [BIA, ANA] });
    expect(falas.at(-1)).toContain("Bia e Ana");
    // o terceiro completa o mesmo teste
    await passarNoIndividual(id, CAIO);
    expect(db.testeSala.linhas.filter((t) => t.tipo === "coletivo")).toHaveLength(1);
    expect(col[0].participantes).toEqual([BIA, ANA, CAIO]);
    // aparece como tarefa pros três
    expect((await lerSala(D(), id, CAIO, deps))!.tarefas.map((t) => t.tipo)).toEqual(["coletivo"]);
  });
});

describe("blocos da turma", () => {
  it("participante acrescenta; de fora não; tipo e tamanho validados", async () => {
    const { id } = await salaCom(BIA);
    expect(await acrescentarBloco(D(), { salaId: id, userId: BIA, nodeId: "n1", tipo: "nota", conteudo: "cai na prova", largura: 9 })).toMatchObject({ ok: true });
    expect(db.blocoSala.linhas[0]).toMatchObject({ autorId: BIA, largura: 1 });
    expect(await acrescentarBloco(D(), { salaId: id, userId: CAIO, nodeId: "n1", tipo: "nota", conteudo: "x" })).toEqual({ ok: false, reason: "not_found" });
    expect(await acrescentarBloco(D(), { salaId: id, userId: BIA, nodeId: "n1", tipo: "script", conteudo: "x" })).toEqual({ ok: false, reason: "invalid" });
  });
});
