import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SkillNodeState } from "@/lib/skilltree/types";
import { fakeDb, type FakeDb } from "./fakeDb";
import { ehPronto, mensagemNoCanalDaSala, type DepsColetivo } from "./coletivo";
import type { DbColetivo } from "./server";

const ANA = "a".repeat(24), BIA = "b".repeat(24), CAIO = "c".repeat(24);
const states: SkillNodeState[] = [{ id: "n1", title: "Limites", branch: "teoria", level: 1, prereqs: [], summary: "r", mastery: 1, status: "mastered" }];

let db: FakeDb;
let falas: string[];
let concedidos: string[];
let notas: number[];
let deps: DepsColetivo;
let canalId: string;

beforeEach(async () => {
  db = fakeDb();
  falas = []; concedidos = []; notas = [];
  const gen = vi.fn(async (sys: string) => {
    if (sys.includes("prepara um teste")) return { perguntas: ["q1?", "q2?", "q3?", "q4?"] };
    return { nota: notas.shift() ?? 0, comentario: "certo" };
  }) as any;
  deps = {
    gen,
    falar: async (t) => { falas.push(t); },
    conceder: async (userId) => { concedidos.push(userId); },
    progresso: async () => ({ states }),
    pessoas: async (ids) => new Map(ids.map((id) => [id, { nome: id === ANA ? "Ana" : id === BIA ? "Bia" : "Caio" }])),
  };
  const canal = await db.canal.create({ data: { ownerId: ANA } });
  canalId = canal.id;
  const sala = await db.salaColetiva.create({ data: { ownerId: ANA, titulo: "T", topico: "Cálculo", topicSlug: "calculo", membros: [BIA, CAIO], canalId } });
  await db.testeSala.create({ data: { salaId: sala.id, nodeId: "n1", tipo: "coletivo", participantes: [ANA, BIA], status: "aguardando", perguntas: [] } });
});
const D = () => db as unknown as DbColetivo;
const msg = (userId: string, texto: string) => mensagemNoCanalDaSala(D(), { canalId, userId, texto }, deps);

describe("ehPronto", () => {
  it("a mensagem inteira é pronto/pronta", () => {
    for (const t of ["pronto", "Pronta!", "estou pronto", "tô pronta."]) expect(ehPronto(t)).toBe(true);
    for (const t of ["não estou pronto", "pronto pra quê?", "a resposta está pronta no caderno"]) expect(ehPronto(t)).toBe(false);
  });
});

describe("teste coletivo no canal", () => {
  it("fluxo completo: prontos, perguntas pelo nome, só quem foi chamado responde, resultado por pessoa", async () => {
    expect(await msg(ANA, "oi gente")).toEqual({ tratada: false });   // conversa normal enquanto aguarda
    expect(await msg(ANA, "pronto")).toEqual({ tratada: true });
    expect(falas.at(-1)).toContain("Falta Bia");
    expect(await msg(BIA, "pronta")).toEqual({ tratada: true });
    expect(falas.at(-1)).toContain("**Ana**, pergunta 1 de 4: q1?");
    expect(db.testeSala.linhas[0].status).toBe("em_andamento");

    expect(await msg(BIA, "eu sei essa!")).toEqual({ tratada: true });   // fora da vez: conversa, nada corrigido
    expect(db.testeSala.linhas[0].notas).toEqual([]);

    notas = [2, 1, 2, 0];
    await msg(ANA, "resposta da ana 1");
    expect(falas.at(-1)).toContain("**Bia**, pergunta 2 de 4");
    await msg(BIA, "resposta da bia 1");
    await msg(ANA, "resposta da ana 2");
    await msg(BIA, "resposta da bia 2");
    const t = db.testeSala.linhas[0];
    expect(t.status).toBe("encerrado");
    expect(t.resultado).toEqual({ [ANA]: { soma: 4, aprovado: true }, [BIA]: { soma: 1, aprovado: false } });
    expect(concedidos).toEqual([ANA]);
    expect(falas.at(-1)).toMatch(/Ana: 4\/4 — tema validado/);
    expect(falas.at(-1)).toMatch(/Bia: 1\/4 — vale revisar/);
    expect(await msg(ANA, "acabou?")).toEqual({ tratada: false });
  });

  it('"pronto" de quem não participa é ignorado; @ sempre segue o caminho normal', async () => {
    expect(await msg(CAIO, "pronto")).toEqual({ tratada: false });
    expect(db.testeSala.linhas[0].prontos).toEqual([]);
    expect(await msg(ANA, "@aura pronto?")).toEqual({ tratada: false });
  });

  it("modelo fora ao gerar: avisa, zera os prontos e não começa", async () => {
    deps.gen = vi.fn(async () => null) as any;
    await msg(ANA, "pronto");
    await msg(BIA, "pronto");
    expect(db.testeSala.linhas[0]).toMatchObject({ status: "aguardando", prontos: [] });
    expect(falas.at(-1)).toContain("Não consegui preparar");
  });

  it("aberto há mais de 24 h expira", async () => {
    db.testeSala.linhas[0].createdAt = new Date(Date.now() - 25 * 3600_000);
    expect(await msg(ANA, "pronto")).toEqual({ tratada: false });
    expect(db.testeSala.linhas[0].status).toBe("expirado");
  });

  it("participante que saiu da sala: sobrou um → cancela", async () => {
    db.salaColetiva.linhas[0].membros = [CAIO];
    await msg(ANA, "pronto");
    expect(db.testeSala.linhas[0].status).toBe("cancelado");
    expect(falas.at(-1)).toContain("cancelado");
  });
});
