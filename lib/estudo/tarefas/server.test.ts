import { describe, expect, it, vi } from "vitest";
import { dbEmMemoria } from "./memoria";
import { aplicarVeredito, entregarTarefa, garantirTarefas, julgarPeloDono, largarTarefa, listarTarefas, pegarTarefa, placar, tarefaPublica } from "./server";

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
  it("leitor não pega; 3ª tarefa passa do limite; a Entrega final não conta", async () => {
    const db = montar();
    const ts = await garantirTarefas(db, estudo() as never);
    expect(await pegarTarefa(db, E, ts[0].id, LEO)).toEqual({ ok: false, motivo: "sem_permissao" });
    expect((await pegarTarefa(db, E, ts[0].id, ANA)).ok).toBe(true);
    expect((await pegarTarefa(db, E, ts[1].id, ANA)).ok).toBe(true);
    expect(await pegarTarefa(db, E, ts[2].id, ANA)).toEqual({ ok: false, motivo: "limite" });
    expect((await pegarTarefa(db, E, ts[3].id, ANA)).ok).toBe(true);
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
  it("só o dono do estudo julga, e só entrega esperando veredito", async () => {
    const db = montar();
    const t = (await garantirTarefas(db, estudo() as never))[0];
    expect(await julgarPeloDono(db, E, t.id, DONO, "provada", "")).toEqual({ ok: false, motivo: "conflito" });
    await pegarTarefa(db, E, t.id, ANA);
    await entregarTarefa(db, E, t.id, ANA, PROVA);
    expect(await julgarPeloDono(db, E, t.id, ANA, "provada", "")).toEqual({ ok: false, motivo: "sem_permissao" });
    const r = await julgarPeloDono(db, E, t.id, DONO, "provada", "", { grant: vi.fn() });
    expect(r.ok && r.tarefa.estado).toBe("provada");
    expect(r.ok && (r.tarefa.veredito as { por: string }).por).toBe("dono");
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
