import { describe, expect, it, vi } from "vitest";
import { dbEmMemoria } from "@/lib/estudo/tarefas/memoria";
import { entregarTarefa, garantirTarefas, pegarTarefa } from "@/lib/estudo/tarefas/server";
import { desistirDaEntrega, julgarEntrega, MOTIVO_AGUARDANDO, processarEntrega } from "./julgar";

const base = { titulo: "Montar o chassi", descricao: "d", criterio: "foto do chassi montado", tipoProva: "foto_video", estudoTitulo: "Robô" };
const comProva = (links: string[], texto = "montei hoje") => ({ ...base, prova: { links, texto, em: 1 } });
const deps = (o: { vivo?: (u: string) => Promise<boolean>; gen?: any } = {}) => ({
  vivo: o.vivo ?? (async () => true),
  gen: o.gen ?? vi.fn(async () => ({ decisao: "provada", motivo: "Chassi montado na foto." })),
  agora: () => 7,
});

describe("julgarEntrega", () => {
  it("link que não abre = recusada, com o link no motivo, e o modelo nem é chamado", async () => {
    const gen = vi.fn();
    const v = await julgarEntrega(comProva(["https://a.com/ok", "https://a.com/morto"]), deps({ vivo: async (u) => !u.endsWith("morto"), gen }));
    expect(v).toMatchObject({ decisao: "recusada", por: "fiscal", em: 7 });
    expect(v.motivo).toContain("https://a.com/morto");
    expect(v.links).toEqual([{ url: "https://a.com/ok", vivo: true }, { url: "https://a.com/morto", vivo: false }]);
    expect(gen).not.toHaveBeenCalled();
  });
  it("prova de código precisa ser commit ou PR do GitHub", async () => {
    const t = { ...comProva(["https://gitlab.com/a/b/-/commit/abc1234"]), tipoProva: "commit" };
    expect((await julgarEntrega(t, deps())).decisao).toBe("recusada");
    const ok = { ...comProva(["https://github.com/zaeon/robo/commit/abc1234"]), tipoProva: "commit" };
    expect((await julgarEntrega(ok, deps())).decisao).toBe("provada");
    const pr = { ...comProva(["https://github.com/zaeon/robo/pull/12"]), tipoProva: "commit" };
    expect((await julgarEntrega(pr, deps())).decisao).toBe("provada");
  });
  it("o modelo decide: provada / recusada com motivo", async () => {
    expect(await julgarEntrega(comProva(["https://a.com"]), deps())).toMatchObject({ decisao: "provada", motivo: "Chassi montado na foto." });
    const v = await julgarEntrega(comProva(["https://a.com"]), deps({ gen: async () => ({ decisao: "recusada", motivo: "Falta a foto do chassi." }) }));
    expect(v).toMatchObject({ decisao: "recusada", motivo: "Falta a foto do chassi." });
  });
  it("falha nossa nunca recusa: modelo fora, JSON ruim, incerto ou recusa sem motivo = aguardando", async () => {
    for (const gen of [async () => { throw new Error("503"); }, async () => null, async () => ({ decisao: "incerto", motivo: "x" }), async () => ({ decisao: "recusada" })]) {
      expect(await julgarEntrega(comProva(["https://a.com"]), deps({ gen }))).toMatchObject({ decisao: "aguardando", motivo: MOTIVO_AGUARDANDO });
    }
    expect((await julgarEntrega(comProva(["https://a.com"]), deps({ vivo: async () => { throw new Error("dns"); } }))).decisao).toBe("aguardando");
  });
  it("o prompt leva o critério, os links e o texto da pessoa", async () => {
    const gen = vi.fn(async (_s: string, _u: string) => ({ decisao: "provada", motivo: "ok" }));
    await julgarEntrega(comProva(["https://youtu.be/x"], "vídeo do robô andando"), deps({ gen }));
    const user = gen.mock.calls[0][1];
    expect(user).toContain("foto do chassi montado");
    expect(user).toContain("https://youtu.be/x");
    expect(user).toContain("vídeo do robô andando");
  });
});

const DONO = "d".repeat(24), ANA = "a".repeat(24), E = "e".repeat(24);
function montar() {
  return dbEmMemoria({
    estudos: [{ id: E, ownerId: DONO, titulo: "Robô", arvore: [], coletivo: true, mapa: { tarefas: [{ titulo: "Montar o chassi", criterio: "foto", tipoProva: "foto_video", peso: 2 }] } }],
    membros: [{ estudoId: E, userId: ANA, papel: "editor" }],
  });
}
async function entregue(db: ReturnType<typeof montar>) {
  const [t] = await garantirTarefas(db, db._estudos[0] as never);
  await pegarTarefa(db, E, t.id, ANA);
  await entregarTarefa(db, E, t.id, ANA, { links: ["https://a.com"], texto: "t", em: 42 });
  return t.id;
}

describe("processarEntrega", () => {
  it("julga a entrega, paga uma vez e avisa a sala; o retry não rejulga", async () => {
    const db = montar(); const id = await entregue(db);
    const avisar = vi.fn(async () => undefined); const grant = vi.fn(async () => undefined);
    expect(await processarEntrega(db, id, 42, { fiscal: deps(), grant, avisar })).toBe("julgada");
    expect(db._tarefas[0].estado).toBe("provada");
    expect(avisar).toHaveBeenCalledWith(E, { tarefaId: id, estado: "provada" });
    expect(await processarEntrega(db, id, 42, { fiscal: deps(), grant, avisar })).toBe("ja_julgada");
    expect(db._pontos).toHaveLength(1);
    expect(grant).toHaveBeenCalledTimes(1);
  });
  it("job de uma entrega antiga não julga a entrega nova", async () => {
    const db = montar(); const id = await entregue(db);
    const gen = vi.fn();
    expect(await processarEntrega(db, id, 1, { fiscal: deps({ gen }), avisar: vi.fn(async () => undefined) })).toBe("ja_julgada");
    expect(gen).not.toHaveBeenCalled();
    expect(db._tarefas[0].estado).toBe("entregue");
  });
  it("desistirDaEntrega manda pro dono (aguardando), sem pontos", async () => {
    const db = montar(); const id = await entregue(db);
    await desistirDaEntrega(db, id, { avisar: vi.fn(async () => undefined), agora: 3 });
    expect(db._tarefas[0]).toMatchObject({ estado: "aguardando", veredito: { decisao: "aguardando", por: "fiscal" } });
    expect(db._pontos).toHaveLength(0);
  });
});
