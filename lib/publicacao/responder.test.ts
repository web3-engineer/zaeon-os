/** P4 · respostas do exame no chat do Examiner: nota por pergunta, próxima, resultado, cancelar, expirar. */
import { describe, it, expect, beforeEach, vi } from "vitest";
import { exameAberto, responderExame, type ExameRow } from "./responder";

const U = "a".repeat(24), K = "k".repeat(24);
const TEXTO = "As contas da Solana guardam lamports e dados. ".repeat(20);
let st: { exames: ExameRow[]; works: any[] };
const db = () => ({
  researchWork: { findFirst: async ({ where }: any) => st.works.find((w) => w.id === where.id && w.userId === where.userId) ?? null },
  exameAutor: {
    findFirst: async ({ where }: any) => st.exames.filter((x) => x.canalId === where.canalId && x.userId === where.userId && x.status === where.status).sort((a, b) => +b.createdAt - +a.createdAt)[0] ?? null,
    updateMany: async ({ where, data }: any) => {
      const x = st.exames.find((e) => e.id === where.id && (!where.status || e.status === where.status) && (!where.notas || JSON.stringify(e.notas) === JSON.stringify(where.notas.equals)));
      if (!x) return { count: 0 };
      Object.assign(x, data);
      return { count: 1 };
    },
  },
}) as any;
const exame = (over: Partial<ExameRow> = {}): ExameRow => ({
  id: "e1", userId: U, workId: "w1", pedidoId: null, cursoId: "solana-basico", canalId: K, status: "em_andamento",
  perguntas: ["p1?", "p2?", "p3?", "p4?"], respostas: [], notas: [], comentarios: [], createdAt: new Date("2026-11-28T12:00:00Z"), ...over,
});

let falas: string[], notas: number[], aoAprovar: ReturnType<typeof vi.fn>;
const gen = () => vi.fn(async () => ({ nota: notas.shift(), comentario: "ok" })) as any;
const deps = (g = gen()) => ({ gen: g, falar: async (t: string) => { falas.push(t); }, aoAprovar });

beforeEach(() => {
  st = { exames: [], works: [{ id: "w1", userId: U, title: "Contas", content: TEXTO, secoes: null }] };
  falas = []; aoAprovar = vi.fn(async () => ({ slug: "contas-na-solana" }));
});

describe("exameAberto", () => {
  it("o exame em andamento deste canal e pessoa; com mais de 24 h vira expirado", async () => {
    st.exames.push(exame());
    expect((await exameAberto(db(), K, U, new Date("2026-11-28T13:00:00Z")))?.id).toBe("e1");
    expect(await exameAberto(db(), K, U, new Date("2026-11-29T13:00:00Z"))).toBeNull();
    expect(st.exames[0].status).toBe("expirado");
  });
});

describe("responderExame", () => {
  const responder = async (texto: string, d = deps()) => responderExame(db(), { exame: st.exames[0], texto }, d);

  it("4 respostas [2,2,1,1] → aprovado (6/8), publica uma vez e manda o link", async () => {
    st.exames.push(exame());
    notas = [2, 2, 1, 1];
    const g = gen();
    const r = [];
    for (let i = 0; i < 4; i++) r.push(await responder(`resposta ${i}`, deps(g)));
    expect(r).toEqual(["proxima", "proxima", "proxima", "aprovado"]);
    expect(st.exames[0]).toMatchObject({ status: "aprovado", notas: [2, 2, 1, 1], respostas: ["resposta 0", "resposta 1", "resposta 2", "resposta 3"] });
    expect(aoAprovar).toHaveBeenCalledTimes(1);
    expect(falas).toContain("Pergunta 2 de 4: p2?");
    expect(falas.at(-1)).toBe("Aprovado com 6/8! Seu estudo foi publicado com selo de autor verificado: /research-lab?tab=sala-de-estudos&aba=marketplace&pesquisa=contas-na-solana");
  });
  it("[2,1,1,1] → reprovado, sem publicar", async () => {
    st.exames.push(exame());
    notas = [2, 1, 1, 1];
    const g = gen();
    for (let i = 0; i < 4; i++) await responder("r", deps(g));
    expect(st.exames[0].status).toBe("reprovado");
    expect(aoAprovar).not.toHaveBeenCalled();
    expect(falas.at(-1)).toContain("Foi 5/8 — precisa de 6 para o selo.");
  });
  it("cancelar → cancelado, sem gastar o modelo", async () => {
    st.exames.push(exame());
    const g = gen();
    expect(await responder("quero cancelar", deps(g))).toBe("cancelado");
    expect(st.exames[0].status).toBe("cancelado");
    expect(g).not.toHaveBeenCalled();
    expect(falas[0]).toBe("Exame cancelado. Quando quiser, comece de novo pelo botão Publicar com selo.");
  });
  it("modelo falhou → repetir, nada gravado", async () => {
    st.exames.push(exame());
    const g = vi.fn(async () => { throw new Error("x"); }) as any;
    expect(await responder("r", deps(g))).toBe("repetir");
    expect(st.exames[0].notas).toEqual([]);
    expect(falas[0]).toBe("Não consegui avaliar agora — mande a resposta de novo, por favor.");
  });
  it("a nota vem com o comentário do Examiner", async () => {
    st.exames.push(exame());
    notas = [1];
    await responder("r");
    expect(falas[0]).toBe("ok (nota 1/2)");
  });
});

describe("revisão P4 · o texto examinado é o que vai ser publicado", () => {
  it("o trabalho mudou depois que o exame começou → exame cancelado, nada corrigido", async () => {
    const { hashDoTexto, textoDoTrabalho } = await import("./exame");
    st.exames.push(exame({ textoHash: hashDoTexto(textoDoTrabalho(st.works[0])) } as any));
    st.works[0].content = "outro texto, colado depois";
    const g = gen();
    expect(await responderExame(db(), { exame: st.exames[0], texto: "r" }, deps(g))).toBe("cancelado");
    expect(st.exames[0].status).toBe("cancelado");
    expect(g).not.toHaveBeenCalled();
    expect(falas[0]).toBe("O texto do trabalho mudou depois que o exame começou. Para o selo valer para o texto novo, comece um exame novo.");
  });
});
