import { describe, expect, it, vi } from "vitest";
import { dbEmMemoria } from "./memoria";
import { aplicarVeredito, entregarTarefa, garantirTarefas, julgarPeloDono, largarTarefa, listarTarefas, pagarProvada, paradasNoFiscal, pegarTarefa, placar, tarefaPublica } from "./server";

const DONO = "d".repeat(24), ANA = "a".repeat(24), BIA = "b".repeat(24), LEO = "c".repeat(24), E = "e".repeat(24);
const PROVA = { links: ["https://youtu.be/x"], texto: "o vídeo", em: 1 };
const estudo = (extra: object = {}) => ({
  id: E, ownerId: DONO, titulo: "Robô seguidor de linha", arvore: [], rev: 0, status: "rascunho", coletivo: true, createdAt: new Date(), updatedAt: new Date(),
  mapa: { partes: [], tarefas: [
    { titulo: "Montar o chassi", descricao: "d", criterio: "foto", tipoProva: "foto_video", peso: 2, parte: "Chassi" },
    { titulo: "Calibrar sensores", descricao: "d", criterio: "log", tipoProva: "log", peso: 1 },
    { titulo: "Escrever o PID", descricao: "d", criterio: "vídeo", tipoProva: "foto_video", peso: 3 },
    { titulo: "Entrega final", descricao: "d", criterio: "c", tipoProva: "foto_video", peso: 3 },
  ] },
  ...extra,
});
const montar = (extra: object = {}) => dbEmMemoria({
  estudos: [estudo(extra)],
  membros: [{ estudoId: E, userId: ANA, papel: "editor" }, { estudoId: E, userId: BIA, papel: "editor" }, { estudoId: E, userId: LEO, papel: "leitor" }],
  users: [{ id: ANA, name: "Ana Souza" }, { id: DONO, name: "Don Martinez" }],
});

describe("garantirTarefas", () => {
  it("cria as tarefas do esqueleto uma vez; a Entrega final é marcada", async () => {
    const db = montar();
    const l = await garantirTarefas(db, estudo() as never);
    expect(l.map((t) => [t.indice, t.titulo, t.peso, t.final])).toEqual([[0, "Montar o chassi", 2, false], [1, "Calibrar sensores", 1, false], [2, "Escrever o PID", 3, false], [3, "Entrega final", 3, true]]);
    expect(l[0].parte).toBe("Chassi");
    await garantirTarefas(db, estudo() as never);
    expect(db._tarefas).toHaveLength(4);
  });
  it("duas leituras ao mesmo tempo não duplicam (estudo gerado antes deste PR)", async () => {
    const db = montar();
    await Promise.all([garantirTarefas(db, estudo() as never), garantirTarefas(db, estudo() as never)]);
    expect(db._tarefas).toHaveLength(4);
  });
});

describe("listarTarefas", () => {
  it("só membro e só estudo do grupo", async () => {
    expect((await listarTarefas(montar(), E, ANA))?.tarefas).toHaveLength(4);
    expect(await listarTarefas(montar(), E, "f".repeat(24))).toBeNull();
    expect(await listarTarefas(montar({ coletivo: null }), E, ANA)).toBeNull();
  });
});

describe("pegar e largar", () => {
  it("duas pessoas pegando a mesma tarefa juntas: só uma fica com ela", async () => {
    const db = montar();
    const [t] = await garantirTarefas(db, estudo() as never);
    const r = await Promise.all([pegarTarefa(db, E, t.id, ANA), pegarTarefa(db, E, t.id, BIA)]);
    expect(r.filter((x) => x.ok)).toHaveLength(1);
    expect(r.find((x) => !x.ok)).toEqual({ ok: false, motivo: "ocupada" });
  });
  it("leitor não pega; 3ª tarefa passa do limite; a Entrega final não se pega", async () => {
    const db = montar();
    const ts = await garantirTarefas(db, estudo() as never);
    expect(await pegarTarefa(db, E, ts[0].id, LEO)).toEqual({ ok: false, motivo: "sem_permissao" });
    expect((await pegarTarefa(db, E, ts[0].id, ANA)).ok).toBe(true);
    expect((await pegarTarefa(db, E, ts[1].id, ANA)).ok).toBe(true);
    expect(await pegarTarefa(db, E, ts[2].id, ANA)).toEqual({ ok: false, motivo: "limite" });
    expect(await pegarTarefa(db, E, ts[3].id, BIA)).toEqual({ ok: false, motivo: "final" });
  });
  it("com 1 tarefa, dois 'pegar' juntos em tarefas diferentes não passam de 2", async () => {
    const db = dbEmMemoria({ estudos: [estudo({ mapa: { tarefas: ["a", "b", "c"].map((titulo) => ({ titulo, peso: 1 })) } })], membros: [{ estudoId: E, userId: ANA, papel: "editor" }] });
    const ts = await garantirTarefas(db, db._estudos[0] as never);
    await pegarTarefa(db, E, ts[0].id, ANA);
    await Promise.all([pegarTarefa(db, E, ts[1].id, ANA), pegarTarefa(db, E, ts[2].id, ANA)]);
    expect(db._tarefas.filter((t) => t.donoId === ANA && t.estado === "pega")).toHaveLength(2);
  });
  it("só quem pegou larga; a tarefa volta a ficar aberta", async () => {
    const db = montar();
    const [t] = await garantirTarefas(db, estudo() as never);
    await pegarTarefa(db, E, t.id, ANA);
    expect(await largarTarefa(db, E, t.id, BIA)).toEqual({ ok: false, motivo: "sem_permissao" });
    const r = await largarTarefa(db, E, t.id, ANA);
    expect(r.ok && r.tarefa.estado).toBe("aberta");
    expect(r.ok && r.tarefa.donoId).toBeNull();
  });
  it("id que não é ObjectId = não existe", async () => {
    expect(await pegarTarefa(montar(), E, "../x", ANA)).toEqual({ ok: false, motivo: "nao_existe" });
  });
});

describe("entregar", () => {
  it("só quem pegou entrega; sem ter pego = conflito ou sem permissão", async () => {
    const db = montar();
    const [t] = await garantirTarefas(db, estudo() as never);
    expect(await entregarTarefa(db, E, t.id, ANA, PROVA)).toEqual({ ok: false, motivo: "sem_permissao" });
    await pegarTarefa(db, E, t.id, ANA);
    const r = await entregarTarefa(db, E, t.id, ANA, PROVA);
    expect(r.ok && r.tarefa.estado).toBe("entregue");
    expect(await entregarTarefa(db, E, t.id, ANA, PROVA)).toEqual({ ok: false, motivo: "conflito" });
  });
  it("a Entrega final: qualquer editor entrega mesmo sem pegar; leitor não", async () => {
    const db = montar();
    const fin = (await garantirTarefas(db, estudo() as never))[3];
    expect(await entregarTarefa(db, E, fin.id, LEO, PROVA)).toEqual({ ok: false, motivo: "sem_permissao" });
    const r = await entregarTarefa(db, E, fin.id, BIA, PROVA);
    expect(r.ok && [r.tarefa.estado, r.tarefa.donoId]).toEqual(["entregue", BIA]);
  });
});

describe("aplicarVeredito", () => {
  const veredito = (decisao: "provada" | "recusada" | "aguardando") => ({ decisao, motivo: "m", por: "fiscal" as const, em: 1 });
  async function entregue(db: ReturnType<typeof montar>, i: number, quem: string) {
    const t = (await garantirTarefas(db, estudo() as never))[i];
    await pegarTarefa(db, E, t.id, quem);
    const r = await entregarTarefa(db, E, t.id, quem, PROVA);
    if (!r.ok) throw new Error(r.motivo);
    return r.tarefa;
  }
  it("provada paga 10 × peso uma vez só, mesmo repetindo (retry do Fiscal)", async () => {
    const db = montar(); const grant = vi.fn(async () => undefined);
    const t = await entregue(db, 0, ANA);
    expect(await aplicarVeredito(db, t, veredito("provada"), { grant })).toBe(true);
    expect(await aplicarVeredito(db, t, veredito("provada"), { grant })).toBe(false);
    expect(db._pontos).toEqual([expect.objectContaining({ userId: ANA, fonte: "tarefa", refId: t.id, pontos: 20 })]);
    expect(grant).toHaveBeenCalledTimes(1);
    expect(grant).toHaveBeenCalledWith(expect.objectContaining({ userId: ANA, source: "estudo_entrega", refId: `${E}:${t.id}`, amount: 20 }));
  });
  it("recusada volta pra 'pega' com o motivo; aguardando espera o dono", async () => {
    const db = montar();
    const t = await entregue(db, 0, ANA);
    await aplicarVeredito(db, t, veredito("recusada"), { grant: vi.fn() });
    expect(tarefaPublica(db._tarefas[0])).toMatchObject({ estado: "pega", recusada: true, veredito: { decisao: "recusada" } });
    expect(db._pontos).toHaveLength(0);
    const t2 = await entregue(db, 1, BIA);
    await aplicarVeredito(db, t2, veredito("aguardando"), { grant: vi.fn() });
    expect(db._tarefas[1].estado).toBe("aguardando");
  });
  it("a Entrega final provada conclui o estudo e paga 30 só a quem tem tarefa provada", async () => {
    const db = montar(); const grant = vi.fn(async () => undefined);
    const t = await entregue(db, 0, ANA);
    await aplicarVeredito(db, t, veredito("provada"), { grant });
    await entregue(db, 1, BIA); // Bia não provou nada
    const fin = (await garantirTarefas(db, estudo() as never))[3];
    const r = await entregarTarefa(db, E, fin.id, ANA, PROVA);
    if (!r.ok) throw new Error();
    await aplicarVeredito(db, r.tarefa, veredito("provada"), { grant, agora: new Date(5) });
    expect(db._estudos[0].concluidoEm).toEqual(new Date(5));
    expect(db._pontos.filter((p) => p.fonte === "projeto")).toEqual([expect.objectContaining({ userId: ANA, pontos: 30, refId: E })]);
    expect(grant).toHaveBeenCalledWith(expect.objectContaining({ userId: ANA, source: "estudo_projeto", amount: 30 }));
  });
});

describe("julgarPeloDono", () => {
  const aguardando = { decisao: "aguardando" as const, motivo: "m", por: "fiscal" as const, em: 1 };
  it("só o dono do estudo, só o que o Fiscal mandou (aguardando)", async () => {
    const db = montar();
    const t = (await garantirTarefas(db, estudo() as never))[0];
    await pegarTarefa(db, E, t.id, ANA);
    const e = await entregarTarefa(db, E, t.id, ANA, PROVA);
    expect(await julgarPeloDono(db, E, t.id, DONO, "provada", "")).toEqual({ ok: false, motivo: "conflito" }); // ainda com o Fiscal
    if (e.ok) await aplicarVeredito(db, e.tarefa, aguardando);
    expect(await julgarPeloDono(db, E, t.id, ANA, "provada", "")).toEqual({ ok: false, motivo: "sem_permissao" });
    const r = await julgarPeloDono(db, E, t.id, DONO, "provada", "", { grant: vi.fn() });
    expect(r.ok && r.tarefa.estado).toBe("provada");
    expect(r.ok && (r.tarefa.veredito as { por: string }).por).toBe("dono");
  });
  it("o dono não aprova a própria entrega", async () => {
    const db = montar();
    const t = (await garantirTarefas(db, estudo() as never))[0];
    await pegarTarefa(db, E, t.id, DONO);
    const e = await entregarTarefa(db, E, t.id, DONO, PROVA);
    if (e.ok) await aplicarVeredito(db, e.tarefa, aguardando);
    expect(await julgarPeloDono(db, E, t.id, DONO, "provada", "")).toEqual({ ok: false, motivo: "sem_permissao" });
    expect(db._pontos).toHaveLength(0);
  });
});

describe("veredito atrasado (compare-and-swap)", () => {
  const provada = { decisao: "provada" as const, motivo: "ok", por: "fiscal" as const, em: 1 };
  it("o veredito de uma entrega antiga não cai na entrega nova nem paga outra pessoa", async () => {
    const db = montar(); const grant = vi.fn(async () => undefined);
    const t = (await garantirTarefas(db, estudo() as never))[0];
    await pegarTarefa(db, E, t.id, ANA);
    const e1 = await entregarTarefa(db, E, t.id, ANA, PROVA, new Date(100));
    if (!e1.ok) throw new Error();
    const velho = e1.tarefa; // o Fiscal leu esta
    await aplicarVeredito(db, velho, { ...provada, decisao: "aguardando" }); // foi pro dono
    await julgarPeloDono(db, E, t.id, DONO, "recusada", "falta o vídeo");
    await largarTarefa(db, E, t.id, ANA);
    await pegarTarefa(db, E, t.id, BIA);
    await entregarTarefa(db, E, t.id, BIA, PROVA, new Date(200));
    expect(await aplicarVeredito(db, velho, provada, { grant })).toBe(false);
    expect(db._tarefas[0]).toMatchObject({ estado: "entregue", donoId: BIA });
    expect(db._pontos).toHaveLength(0);
    expect(grant).not.toHaveBeenCalled();
  });
});

describe("pagamentos", () => {
  const provada = { decisao: "provada" as const, motivo: "ok", por: "fiscal" as const, em: 1 };
  it("falhou o banco no meio: lança (a fila tenta de novo) e pagarProvada completa sem pagar 2×", async () => {
    const db = montar();
    const t = (await garantirTarefas(db, estudo() as never))[0];
    await pegarTarefa(db, E, t.id, ANA);
    const e = await entregarTarefa(db, E, t.id, ANA, PROVA);
    if (!e.ok) throw new Error();
    const criar = db.estudoPonto.create;
    db.estudoPonto.create = async () => { throw new Error("mongo piscou"); };
    await expect(aplicarVeredito(db, e.tarefa, provada, { grant: vi.fn() })).rejects.toThrow("mongo piscou");
    expect(db._tarefas[0].estado).toBe("provada");
    db.estudoPonto.create = criar;
    await pagarProvada(db, db._tarefas[0], { grant: vi.fn() });
    await pagarProvada(db, db._tarefas[0], { grant: vi.fn() });
    expect(db._pontos).toEqual([expect.objectContaining({ fonte: "tarefa", userId: ANA, pontos: 20 })]);
  });
  it("quem prova DEPOIS da Entrega final também recebe o projeto", async () => {
    const db = montar(); const grant = vi.fn(async () => undefined);
    const ts = await garantirTarefas(db, estudo() as never);
    const fin = await entregarTarefa(db, E, ts[3].id, ANA, PROVA);
    if (fin.ok) await aplicarVeredito(db, fin.tarefa, provada, { grant });
    await pegarTarefa(db, E, ts[0].id, BIA);
    const e = await entregarTarefa(db, E, ts[0].id, BIA, PROVA);
    if (e.ok) await aplicarVeredito(db, e.tarefa, provada, { grant });
    expect(db._pontos.filter((p) => p.fonte === "projeto").map((p) => p.userId).sort()).toEqual([ANA, BIA].sort());
  });
  it("a Entrega final recusada volta a ficar aberta pra qualquer um", async () => {
    const db = montar();
    const fin = (await garantirTarefas(db, estudo() as never))[3];
    const e = await entregarTarefa(db, E, fin.id, ANA, PROVA);
    if (e.ok) await aplicarVeredito(db, e.tarefa, { ...provada, decisao: "recusada" });
    expect(db._tarefas[3]).toMatchObject({ estado: "aberta", donoId: null });
    expect((await entregarTarefa(db, E, fin.id, BIA, PROVA)).ok).toBe(true);
  });
});

describe("paradasNoFiscal", () => {
  it("entregue há mais de 10 min volta pro Fiscal, com o carimbo da entrega", async () => {
    const db = montar();
    const t = (await garantirTarefas(db, estudo() as never))[0];
    await pegarTarefa(db, E, t.id, ANA);
    await entregarTarefa(db, E, t.id, ANA, { ...PROVA, em: 77 }, new Date(0));
    expect(paradasNoFiscal(db._tarefas, 5 * 60_000)).toEqual([]);
    expect(paradasNoFiscal(db._tarefas, 11 * 60_000)).toEqual([{ id: t.id, entregaEm: 77 }]);
  });
});

describe("placar", () => {
  it("pontos somados, nomes pelo 1º nome, mais pontos primeiro", async () => {
    const db = montar();
    const ts = await garantirTarefas(db, estudo() as never);
    for (const [i, quem] of [[0, ANA], [2, BIA]] as const) {
      await pegarTarefa(db, E, ts[i].id, quem);
      const r = await entregarTarefa(db, E, ts[i].id, quem, PROVA);
      if (r.ok) await aplicarVeredito(db, r.tarefa, { decisao: "provada", motivo: "", por: "fiscal", em: 1 }, { grant: vi.fn() });
    }
    await pegarTarefa(db, E, ts[1].id, ANA);
    const p = await placar(db, E, LEO);
    expect(p?.placar).toEqual([
      { userId: BIA, pontos: 30, provadas: 1, emAndamento: 0 },
      { userId: ANA, nome: "Ana", pontos: 20, provadas: 1, emAndamento: 1 },
    ]);
  });
});
