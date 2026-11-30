import { describe, it, expect, beforeEach, vi } from "vitest";
import { registrarTentativa, LIMITE_TENTATIVAS, type DbQuest } from "./server";

const U = "a".repeat(24), C = "solana-basico";
const NOS = Array.from({ length: 10 }, (_, i) => `mod:${i}`);
let linhas: any[];
const db = (): DbQuest => ({
  questProva: {
    count: async ({ where }: any) => linhas.filter((l) => l.userId === where.userId && l.cursoId === where.cursoId && l.noId === where.noId && l.createdAt >= where.createdAt.gte).length,
    create: async ({ data }: any) => { const r = { id: `q${linhas.length}`, createdAt: new Date(), ...data }; linhas.push(r); return r; },
    delete: async ({ where }: any) => { linhas = linhas.filter((l) => l.id !== where.id); return {}; },
    findMany: async ({ where }: any) => linhas.filter((l) => l.userId === where.userId && l.cursoId === where.cursoId && l.aprovado === where.aprovado),
  },
}) as unknown as DbQuest;

let grant: ReturnType<typeof vi.fn>, aoConcluir: ReturnType<typeof vi.fn>;
const deps = () => ({ grant, aoConcluir });
const ok = { acertos: 5, total: 5, aprovado: true };
const ruim = { acertos: 2, total: 5, aprovado: false };
const agora = new Date("2026-11-28T12:00:00Z");

beforeEach(() => { linhas = []; grant = vi.fn(async () => ({ ok: true })); aoConcluir = vi.fn(); });

describe("registrarTentativa", () => {
  it("reprovou → grava aprovado:false e não concede nada", async () => {
    const r = await registrarTentativa(db(), { userId: U, cursoId: C, noId: "mod:0", resultado: ruim, nos: NOS, titulo: "T", agora }, deps());
    expect(r).toEqual({ ok: true, aprovado: false, aprovados: [], completou: false });
    expect(linhas).toHaveLength(1);
    expect(grant).not.toHaveBeenCalled();
  });
  it("aprovou um módulo → AURA quest_node com refId curso:no", async () => {
    await registrarTentativa(db(), { userId: U, cursoId: C, noId: "mod:3", resultado: ok, nos: NOS, titulo: "T", agora }, deps());
    expect(grant).toHaveBeenCalledWith(expect.anything(), { userId: U, source: "quest_node", refId: `${C}:mod:3`, reason: "Trilha T: módulo aprovado" });
  });
  it(`${LIMITE_TENTATIVAS + 1}ª tentativa no mesmo módulo em 24 h → limite, nada gravado; 25 h depois pode`, async () => {
    for (let i = 0; i < LIMITE_TENTATIVAS; i++) await registrarTentativa(db(), { userId: U, cursoId: C, noId: "mod:0", resultado: ruim, nos: NOS, titulo: "T", agora }, deps());
    const r = await registrarTentativa(db(), { userId: U, cursoId: C, noId: "mod:0", resultado: ok, nos: NOS, titulo: "T", agora }, deps());
    expect(r).toEqual({ ok: false, code: "limite" });
    expect(linhas).toHaveLength(LIMITE_TENTATIVAS);
    // as linhas ficam com createdAt "agora real"; a janela é relativa ao `agora` informado
    linhas.forEach((l) => (l.createdAt = agora));
    const depois = new Date(agora.getTime() + 25 * 3600_000);
    expect((await registrarTentativa(db(), { userId: U, cursoId: C, noId: "mod:0", resultado: ok, nos: NOS, titulo: "T", agora: depois }, deps())).ok).toBe(true);
  });
  it("aprovou o último dos 10 → completou, AURA quest_completed e a credencial", async () => {
    for (const n of NOS.slice(0, 9)) await registrarTentativa(db(), { userId: U, cursoId: C, noId: n, resultado: ok, nos: NOS, titulo: "T", agora }, deps());
    expect(aoConcluir).not.toHaveBeenCalled();
    const r = await registrarTentativa(db(), { userId: U, cursoId: C, noId: "mod:9", resultado: ok, nos: NOS, titulo: "T", agora }, deps());
    expect(r).toMatchObject({ ok: true, aprovado: true, completou: true });
    expect(grant).toHaveBeenCalledWith(expect.anything(), { userId: U, source: "quest_completed", refId: C, reason: "Trilha T concluída" });
    expect(aoConcluir).toHaveBeenCalledTimes(1);
    expect(aoConcluir).toHaveBeenCalledWith(U, C, "T");
  });
});

describe("revisão final P3", () => {
  it("20 tentativas em paralelo no mesmo módulo → no máximo 5 ficam gravadas", async () => {
    const rs = await Promise.all(Array.from({ length: 20 }, () => registrarTentativa(db(), { userId: U, cursoId: C, noId: "mod:0", resultado: ruim, nos: NOS, titulo: "T", agora }, deps())));
    expect(linhas.length).toBeLessThanOrEqual(LIMITE_TENTATIVAS);
    expect(rs.filter((r) => r.ok).length).toBe(linhas.length);
  });
  it("os 2 últimos módulos passam ao mesmo tempo → a trilha é concluída mesmo assim", async () => {
    for (const n of NOS.slice(0, 8)) await registrarTentativa(db(), { userId: U, cursoId: C, noId: n, resultado: ok, nos: NOS, titulo: "T", agora }, deps());
    await Promise.all(["mod:8", "mod:9"].map((n) => registrarTentativa(db(), { userId: U, cursoId: C, noId: n, resultado: ok, nos: NOS, titulo: "T", agora }, deps())));
    expect(aoConcluir).toHaveBeenCalled();
    expect(grant).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ source: "quest_completed" }));
  });
  it("a credencial falhou antes? aprovar de novo depois de completa chama de novo (é idempotente; tenta cunhar outra vez)", async () => {
    for (const n of NOS) await registrarTentativa(db(), { userId: U, cursoId: C, noId: n, resultado: ok, nos: NOS, titulo: "T", agora }, deps());
    const antes = aoConcluir.mock.calls.length;
    await registrarTentativa(db(), { userId: U, cursoId: C, noId: "mod:3", resultado: ok, nos: NOS, titulo: "T", agora }, deps());
    expect(aoConcluir.mock.calls.length).toBe(antes + 1);
  });
});
