/** Os achados da revisão final da pilha (C1–C9): um teste por achado, contra um banco de mentira FIEL ao Mongo (null ≠ ausente). */
import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { casa } from "./memoriaDb";
import { fazerContato, rodarCiclo, marcarVisto, semValor } from "./acompanhar/ciclo";
import { fioAberto, responderNoFio, type DepsFio } from "./acompanhar/fio";
import { memoriaDoConselho } from "./memoria";
import { vetar } from "./server";
import { montar, avancarArvore } from "./orquestrador";
import { CONSELHOS_POR_PESSOA_DIA } from "./flag";
import { wireRecado } from "./wire";
import { arquivosDaLicao } from "@/lib/estudo/revisao";
import { mundo, mundoCiclo, memoriaFake, E1, DONO, EDITOR, LEITOR } from "./fakes";

const DIA = 24 * 3600_000, HORA = 3600_000;
const passo = async (w: Awaited<ReturnType<typeof mundoCiclo>>, ms: number, userId?: string) => {
  w.avancar(ms); w.jobs.length = 0; const r = await rodarCiclo(w.ciclo, userId ? { userId } : {});
  for (const j of [...w.jobs]) await fazerContato(w.ciclo, j);
  return r;
};

describe("o banco de mentira é fiel ao Mongo", () => {
  it("`null` não casa com campo ausente; `isSet: false` casa; `semValor` cobre os dois", () => {
    expect(casa({ a: 1 }, { x: null })).toBe(false);
    expect(casa({ a: 1, x: null }, { x: null })).toBe(true);
    expect(casa({ a: 1 }, { x: { isSet: false } })).toBe(true);
    expect([casa({}, { OR: semValor("x") }), casa({ x: null }, { OR: semValor("x") }), casa({ x: new Date() }, { OR: semValor("x") })]).toEqual([true, true, false]);
  });
});

describe("C1/C2: campo ausente no Mongo", () => {
  it("C1: a resposta zera a escada mesmo numa linha antiga SEM o campo respondidoEm", async () => {
    const w = await mundoCiclo(); const mem = memoriaFake();
    w.ciclo.memoria = memoriaDoConselho({ db: w.db as never, memory: () => mem.api, agora: w.agora });
    await passo(w, 2 * DIA + HORA, LEITOR);
    const c = w.db._t.contatos[0];
    expect(c.respondidoEm).toBeNull(); // linhas novas nascem com o campo
    delete c.respondidoEm; // …e uma linha antiga, sem ele, também tem que casar
    const fio: DepsFio = { db: w.db as never, agora: w.agora, env: w.ciclo.env, persona: () => "P", memoria: w.ciclo.memoria, modelo: { texto: async () => "Sem problema. O que travou?" } };
    await responderNoFio(fio, { userId: LEITOR, texto: "estou viajando, volto semana que vem" });
    expect(w.db._t.contatos[0].respondidoEm).toBeInstanceOf(Date);
    expect(mem.gavetas.map((g) => g.text)).toEqual(["estou viajando, volto semana que vem"]);
  });
  it("C2: abrir a sala grava vistoEm mesmo numa linha de padrinho SEM o campo", async () => {
    const w = await mundoCiclo();
    const p = w.db._t.padrinhos.find((x: any) => x.userId === LEITOR)!;
    expect(p.vistoEm).toBeNull();
    delete p.vistoEm;
    expect(await marcarVisto(w.db as never, E1, LEITOR, w.agora())).toBe(true);
    expect(w.db._t.padrinhos.find((x: any) => x.userId === LEITOR)!.vistoEm).toBeInstanceOf(Date);
    expect(await marcarVisto(w.db as never, E1, LEITOR, w.agora() + 60_000)).toBe(false); // 1× por hora
  });
});

describe("privacidade (A6)", () => {
  it("I2: o Caderno PRIVADO do dono com o padrinho não entra no caderno do especialista no debate", async () => {
    const w = mundo(); const mem = memoriaFake();
    const memoria = memoriaDoConselho({ db: w.db as never, memory: () => mem.api, agora: w.agora });
    await memoria.anotarContato({ estudoId: E1, pessoaId: DONO, padrinhoKey: "nina", texto: "travei, problemas em casa" });
    mem.gavetas.push({ userId: DONO, wing: { kind: "agente", label: `nina/estudo:${E1}` }, room: "nivel-2", kind: "nota", text: "Defendi validar com 5 pessoas.", at: new Date().toISOString() } as never);
    const lido = await memoria.lerCaderno({ estudoId: E1, donoId: DONO, agentKey: "nina" });
    expect(lido).toContain("Defendi validar com 5 pessoas."); expect(lido).not.toContain("problemas em casa");
  });
  it("I3: a pendência de UMA pessoa não chega ao padrinho de outra; e pendência que cita outra pessoa nem é gravada", async () => {
    const w = await mundoCiclo(); const mem = memoriaFake();
    const memoria = memoriaDoConselho({ db: w.db as never, memory: () => mem.api, agora: w.agora });
    await memoria.anotarPendencia({ estudoId: E1, pessoaId: EDITOR, texto: "o banco gratuito não aguenta" });
    expect(await memoria.lerParaPadrinho({ estudoId: E1, pessoaId: LEITOR, padrinhoKey: "nina" })).not.toContain("banco gratuito");
    expect(await memoria.lerLivro({ estudoId: E1, donoId: DONO, refId: "x" })).toContain("banco gratuito"); // o conselho lê
    w.ciclo.memoria = memoria;
    await passo(w, 2 * DIA + HORA, LEITOR);
    const antes = mem.gavetas.length;
    const fio: DepsFio = { db: w.db as never, agora: w.agora, env: w.ciclo.env, persona: () => "P", memoria,
      modelo: { texto: async () => JSON.stringify({ resposta: "Entendi. Levo isso adiante, tudo bem?", ferramenta: "levar_ao_conselho", travou: "a Bia não entregou a parte dela" }) } };
    const r = await responderNoFio(fio, { userId: LEITOR, texto: "a outra parte não chegou" });
    expect(r?.ferramenta).toBe("explicar");
    expect(mem.gavetas.slice(antes).some((g) => g.room === "pendencias")).toBe(false);
  });
  it("I4: o recado que vai para o canal da sala (todos recebem) não leva o texto", () => {
    expect(wireRecado("u1", "nina")).toEqual({ paraUserId: "u1", agentKey: "nina" });
  });
});

describe("limites do acompanhante", () => {
  it("I5: quem SAIU do estudo não é mais contatado nem denunciado ao dono", async () => {
    const w = await mundoCiclo();
    w.db._t.membros = w.db._t.membros.filter((m: any) => m.userId !== LEITOR);
    (w.db as any)._t.membros = w.db._t.membros;
    for (let i = 0; i < 10; i++) await passo(w, DIA);
    expect(w.db._t.contatos.filter((c: any) => c.userId === LEITOR)).toEqual([]);
  });
  it("I6: a despedida (degrau 4) acontece UMA vez, mesmo meses depois", async () => {
    const w = await mundoCiclo();
    for (let i = 0; i < 90; i++) await passo(w, DIA, LEITOR);
    expect(w.db._t.contatos.filter((c: any) => c.userId === LEITOR && c.degrau === 4)).toHaveLength(1);
  });
  it("I7: o dono que já recebeu um aviso 'sumiu' hoje não recebe também o recado dele no mesmo dia", async () => {
    const w = await mundoCiclo();
    const agora = w.agora() + 2 * DIA + HORA; w.avancar(2 * DIA + HORA);
    w.db._t.contatos.push({ id: "x".repeat(24), estudoId: E1, userId: LEITOR, agentKey: "nina", degrau: 3, canal: "dono", chave: "k-dono", texto: "t", respondidoEm: null, fioAbertoAte: null, createdAt: new Date(agora - HORA), updatedAt: new Date(agora - HORA) });
    await passo(w, 0, DONO);
    expect(w.db._t.contatos.filter((c: any) => c.userId === DONO)).toEqual([]);
    await passo(w, DIA, DONO); // no dia seguinte cabe
    expect(w.db._t.contatos.filter((c: any) => c.userId === DONO)).toHaveLength(1);
  });
  it("I8: um recado que foi pelo app (DM/board) não desvia o mentor no WhatsApp; só o que foi por WhatsApp abre fio lá", async () => {
    const w = await mundoCiclo();
    await passo(w, 2 * DIA + HORA, LEITOR);
    expect(w.db._t.contatos[0].canal).toBe("dm");
    expect(await fioAberto(w.db as never, LEITOR, w.agora(), { canal: "whatsapp" })).toBeNull();
    expect((await fioAberto(w.db as never, LEITOR, w.agora()))?.id).toBe(w.db._t.contatos[0].id); // a DM continua com o contexto
    const fio: DepsFio = { db: w.db as never, agora: w.agora, env: w.ciclo.env, persona: () => "P", modelo: { texto: vi.fn(async () => "x?") } };
    expect(await responderNoFio(fio, { userId: LEITOR, texto: "meus lembretes", canal: "whatsapp" })).toBeNull();
    expect(fio.modelo.texto).not.toHaveBeenCalled(); expect(w.db._t.contatos[0].respondidoEm).toBeNull();
    w.db._t.contatos[0].canal = "whatsapp";
    expect((await responderNoFio(fio, { userId: LEITOR, texto: "travei", canal: "whatsapp" }))?.agentKey).toBe(w.db._t.contatos[0].agentKey);
  });
});

describe("conselho", () => {
  it("I10: a ata do conselho não entra nos arquivos da lição (não muda o hash da revisão nem vai para o curso)", () => {
    const licao = { id: "l1", tipo: "licao", titulo: "L", filhos: [{ id: "p1", tipo: "pasta", titulo: "Conselho · Atas", filhos: [] }] } as never;
    const arqs = [{ id: "a1", noId: "l1", origem: "humano" }, { id: "a2", noId: "p1", origem: "conselho" }, { id: "a3", noId: "p1", origem: "humano" }] as never;
    expect(arquivosDaLicao(licao, arqs).map((a) => a.id)).toEqual(["a1", "a3"]);
  });
  it(`I11: a mesma pessoa abre no máximo ${CONSELHOS_POR_PESSOA_DIA} conselhos por dia; o seguinte não custa nenhuma chamada`, async () => {
    const w = mundo();
    const id = (i: number) => String(i).repeat(24);
    for (let i = 1; i <= CONSELHOS_POR_PESSOA_DIA + 1; i++) w.db._t.estudos.push({ ...w.db._t.estudos[0], id: id(i), createdAt: new Date(w.agora()) });
    for (let i = 1; i <= CONSELHOS_POR_PESSOA_DIA; i++) expect(await montar(w.deps, id(i))).toBe("ativo");
    const antes = w.chamadas.length;
    expect(await montar(w.deps, id(CONSELHOS_POR_PESSOA_DIA + 1))).toBe("teto_pessoa");
    expect(w.chamadas.length).toBe(antes); expect(w.db._t.conselhos).toHaveLength(CONSELHOS_POR_PESSOA_DIA);
    w.avancar(DIA + HORA); // os estudos de ontem saem da janela
    w.db._t.estudos.push({ ...w.db._t.estudos[0], id: id(8), createdAt: new Date(w.agora()) });
    expect(await montar(w.deps, id(8))).toBe("ativo");
  });
  it("I12: vetar um nó de um ciclo que já fechou é recusado (ele ficaria 'vetado' para sempre)", async () => {
    const w = mundo();
    await montar(w.deps, E1); await w.rodarFila();
    for (const g of ["fase2", "produto_provada", "quase_final", "concluido", "concluido"] as const) { w.avancar(DIA); await avancarArvore(w.deps, E1, g); await w.rodarFila(); }
    expect(w.db._t.conselhos[0].ciclo).toBe(2);
    const antigo = w.db._t.nos.find((n: any) => n.ciclo === 1 && n.nivel === 5)!, novo = w.db._t.nos.find((n: any) => n.ciclo === 2 && n.nivel === 4)!;
    expect(await vetar(w.db, E1, DONO, antigo.id, "quero rever esta decisão", w.agora())).toEqual({ ok: false, motivo: "conflito" });
    expect(w.db._t.nos.find((n: any) => n.id === antigo.id)!.estado).toBe("decidido");
    expect(await vetar(w.db, E1, DONO, novo.id, "quero rever esta decisão", w.agora())).toMatchObject({ ok: true, ciclo: 2, nivel: 4 });
  });
  it("I9: silenciar (e voltar a receber) pelo app — só a linha da PRÓPRIA pessoa, e só de quem é do estudo", () => {
    const rota = readFileSync(join(process.cwd(), "app/api/estudo/[id]/conselho/route.ts"), "utf8");
    expect(rota).toMatch(/if \(typeof body\?\.silenciar === "boolean"\) \{[\s\S]{0,200}papelNoEstudo\(db as never, params\.id, a\.userId\)\)\) return naoExiste\(\);[\s\S]{0,260}where: \{ estudoId: params\.id, userId: a\.userId \}, data: \{ silenciado: body\.silenciar \}/);
    expect(readFileSync(join(process.cwd(), "lib/queue/estudoConselho.ts"), "utf8")).toContain('emSerie("conselho:contato"');
  });
});
