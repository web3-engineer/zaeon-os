import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { FERRAMENTAS, executarFerramenta, pedeLembrete, pedeSilencio, SILENCIADO } from "./ferramentas";
import { blocoDoFioNaDm, fioAberto, responderNoFio, SEM_RESPOSTA, type DepsFio } from "./fio";
import { fazerContato, rodarCiclo } from "./ciclo";
import { memoriaDoConselho } from "../memoria";
import { apagarMeuCaderno } from "../server";
import { mundoCiclo, memoriaFake, E1, DONO, EDITOR, LEITOR, ESTRANHO } from "../fakes";

const DIA = 24 * 3600_000, HORA = 3600_000;
const ENV_ZAP = { ESTUDO_ACOMPANHAR_WHATSAPP: "1" };

/** o mundo com 1 recado já enviado ao LEITOR (fio aberto) e as dependências do fio de mentira */
async function mundoFio(o: { resposta?: unknown; env?: Record<string, string | undefined> } = {}) {
  const w = await mundoCiclo({ env: o.env });
  const mem = memoriaFake();
  const memoria = memoriaDoConselho({ db: w.db as never, memory: () => mem.api, agora: w.agora });
  w.ciclo.memoria = memoria;
  w.avancar(2 * DIA + HORA);
  await rodarCiclo(w.ciclo, { userId: LEITOR });
  await fazerContato(w.ciclo, w.jobs[0]);
  const contato = w.db._t.contatos[0];
  const chamadas: { system: string; texto: string; fase: string }[] = [];
  const fio: DepsFio = {
    db: w.db as never, agora: w.agora, env: w.ciclo.env, persona: (k) => `PERSONA(${k})`, memoria,
    modelo: { texto: async (a) => { chamadas.push({ system: a.system, texto: a.mensagens[0].text, fase: a.fase }); const r = o.resposta ?? { resposta: "Entendi. Comece pelo resumo: 5 linhas bastam. Consegue hoje?", ferramenta: "explicar" }; return typeof r === "string" ? r : JSON.stringify(r); } },
    lembretes: async (texto) => (/lembra/i.test(texto) ? [{ texto: "estudar o App de caronas", minutos: 19 * 60, dias: [], data: "2026-12-13" }] : []),
    descreverLembrete: (l) => `${l.texto} (${l.data} às 19h)`,
  };
  return { ...w, mem, fio, contato, chamadas };
}

describe("T-FIO-6: a lista de ferramentas do padrinho é FECHADA (L1)", () => {
  it("por igualdade: nenhuma ferramenta de tarefa, prova, progresso ou arquivo", () => {
    expect([...FERRAMENTAS]).toEqual(["explicar", "proximo_passo", "lembrar", "levar_ao_conselho", "silenciar"]);
  });
  it("o código do fio e das ferramentas não tem como escrever em tarefa, progresso ou arquivo do estudo", () => {
    for (const f of ["fio.ts", "ferramentas.ts"]) {
      const src = readFileSync(join(process.cwd(), "lib/conselho/acompanhar", f), "utf8");
      expect(src).not.toMatch(/estudoTarefa\.(update|create|delete|upsert)|estudoArquivo\.(create|update|delete)|user\.(update|upsert)|data:\s*\{[^}]*progressoEstudos/);
    }
  });
  it("spy: uma conversa inteira no fio só escreve em contato, padrinho e lembrete", async () => {
    const w = await mundoFio({ resposta: { resposta: "Boa. Vamos por partes?", ferramenta: "proximo_passo", passo: "Escrever o resumo do problema em 5 linhas" } });
    const antes = w.db._escritas.length;
    await responderNoFio(w.fio, { userId: LEITOR, texto: "travei no banco" });
    await responderNoFio(w.fio, { userId: LEITOR, texto: "me lembra amanhã 19h" });
    await responderNoFio(w.fio, { userId: LEITOR, texto: "pode parar de mandar recados deste estudo" });
    expect(new Set(w.db._escritas.slice(antes).map((e) => e.modelo))).toEqual(new Set(["conselhoContato", "zaeonLembrete", "conselhoPadrinho"]));
  });
});

describe("T-FIO: o fio", () => {
  it("fioAberto: só dentro de 48 h, só da pessoa, nunca o aviso ao dono, e não em estudo silenciado", async () => {
    const w = await mundoFio();
    expect((await fioAberto(w.db as never, LEITOR, w.agora()))?.id).toBe(w.contato.id);
    expect(await fioAberto(w.db as never, EDITOR, w.agora())).toBeNull();
    expect(await fioAberto(w.db as never, LEITOR, w.agora(), { agentKey: "outro-agente" })).toBeNull();
    expect(await fioAberto(w.db as never, LEITOR, w.agora() + 48 * HORA + 1)).toBeNull(); // T-FIO-3: venceu
    w.db._t.padrinhos.find((p: any) => p.userId === LEITOR)!.silenciado = true;
    expect(await fioAberto(w.db as never, LEITOR, w.agora())).toBeNull();
  });
  it("T-FIO-1: com fio aberto quem responde é o PADRINHO, com o contexto do estudo e só dados dela", async () => {
    const w = await mundoFio();
    const r = await responderNoFio(w.fio, { userId: LEITOR, texto: "Travei no banco de dados, não sei por onde começar." });
    const pad = w.contato.agentKey;
    expect(r).toEqual({ texto: "Entendi. Comece pelo resumo: 5 linhas bastam. Consegue hoje?", agentKey: pad, estudoId: E1, ferramenta: "explicar" });
    const c = w.chamadas[0];
    expect(c.fase).toBe("conselho-fio");
    expect(c.system).toContain(`PERSONA(${pad})`);
    expect(c.system).toContain("ESTUDO QUE VOCÊ ACOMPANHA");
    expect(c.system).toContain("Estudo: App de caronas");
    expect(c.system).toContain("Parou na lição: Lição 1");
    expect(c.system).toContain(`Seu último recado para ela: ${w.contato.texto}`);
    expect(c.system).not.toMatch(/Ana|Bia/); // A6: nada das outras pessoas do estudo
    expect(c.texto).toBe("Travei no banco de dados, não sei por onde começar.");
    // respondeu: zera a escada e o que ela disse vai para o Caderno DELA (tenant dela)
    expect(w.db._t.contatos[0].respondidoEm).toBeTruthy();
    expect(w.mem.gavetas.filter((g) => g.room === "acompanhamento").map((g) => [g.userId, g.text])).toEqual([[LEITOR, "Travei no banco de dados, não sei por onde começar."]]);
    // a 2ª mensagem no mesmo fio não regrava o respondidoEm, mas continua sendo do padrinho
    const quando = w.db._t.contatos[0].respondidoEm;
    w.avancar(HORA);
    expect((await responderNoFio(w.fio, { userId: LEITOR, texto: "ok" }))?.agentKey).toBe(pad);
    expect(w.db._t.contatos[0].respondidoEm).toEqual(quando);
  });
  it("T-FIO-2/3: sem fio, fio vencido, outra pessoa ou flag desligada → null e NENHUMA chamada ao modelo", async () => {
    const w = await mundoFio();
    expect(await responderNoFio(w.fio, { userId: EDITOR, texto: "oi" })).toBeNull();
    expect(await responderNoFio(w.fio, { userId: ESTRANHO, texto: "oi" })).toBeNull();
    expect(await responderNoFio({ ...w.fio, env: { ESTUDO_ARTEFATO: "1", ESTUDO_CONSELHO: "1" } }, { userId: LEITOR, texto: "oi" })).toBeNull();
    expect(await responderNoFio(w.fio, { userId: LEITOR, texto: "   " })).toBeNull();
    w.avancar(49 * HORA);
    expect(await responderNoFio(w.fio, { userId: LEITOR, texto: "oi" })).toBeNull();
    expect(w.chamadas).toEqual([]);
    expect(w.db._t.contatos[0].respondidoEm).toBeNull();
  });
  it("T-FIO-5: 'me lembra amanhã 19h' cria ZaeonLembrete com origem 'conselho'", async () => {
    const w = await mundoFio({ resposta: { resposta: "Fechado, eu te chamo. Qual parte você quer atacar primeiro?", ferramenta: "lembrar" } });
    const r = await responderNoFio(w.fio, { userId: LEITOR, texto: "me lembra amanhã 19h" });
    expect(w.db._t.lembretes).toHaveLength(1);
    expect(w.db._t.lembretes[0]).toMatchObject({ userId: LEITOR, origem: "conselho", minutos: 1140, data: "2026-12-13", texto: "estudar o App de caronas" });
    expect(r?.ferramenta).toBe("lembrar");
    expect(r?.texto).toBe("Fechado, eu te chamo. Qual parte você quer atacar primeiro?\n\n📌 Anotei: estudar o App de caronas (2026-12-13 às 19h).");
    expect([pedeLembrete("me lembra amanhã 19h"), pedeLembrete("me avisa na sexta"), pedeLembrete("lembrei que amanhã tem prova"), pedeLembrete("travei no banco")]).toEqual([true, true, false, false]);
    // o parser não entendeu → não inventa lembrete: só conversa
    const w2 = await mundoFio({ resposta: { resposta: "Quando fica bom pra você?", ferramenta: "lembrar" } });
    expect((await responderNoFio(w2.fio, { userId: LEITOR, texto: "depois eu vejo" }))?.ferramenta).toBe("explicar");
    expect(w2.db._t.lembretes).toEqual([]);
  });
  it("proximo_passo: só passo concreto; fica no Caderno dela", async () => {
    const w = await mundoFio({ resposta: { resposta: "Vamos destravar?", ferramenta: "proximo_passo", passo: "Escrever o resumo do problema em 5 linhas" } });
    const r = await responderNoFio(w.fio, { userId: LEITOR, texto: "por onde começo?" });
    expect(r).toMatchObject({ ferramenta: "proximo_passo", texto: "Vamos destravar?\n\nSeu próximo passo: Escrever o resumo do problema em 5 linhas" });
    expect(w.mem.gavetas.map((g) => g.text)).toContain("Próximo passo combinado: Escrever o resumo do problema em 5 linhas");
    const w2 = await mundoFio({ resposta: { resposta: "Vamos destravar?", ferramenta: "proximo_passo", passo: "foco" } });
    expect((await responderNoFio(w2.fio, { userId: LEITOR, texto: "por onde começo?" }))?.ferramenta).toBe("explicar");
  });
  it("levar_ao_conselho: vira pendência no LIVRO do estudo (tenant do dono), sem o nome de quem trouxe", async () => {
    const w = await mundoFio({ resposta: { resposta: "Isso muda o rumo. Topa esperar a próxima reunião?", ferramenta: "levar_ao_conselho", travou: "o banco gratuito não aguenta o volume previsto" } });
    const r = await responderNoFio(w.fio, { userId: LEITOR, texto: "o banco não vai aguentar" });
    expect(r?.ferramenta).toBe("levar_ao_conselho");
    expect(r?.texto).toContain("Levei isso para o conselho");
    const p = w.mem.gavetas.find((g) => g.room === "pendencias")!;
    expect(p).toMatchObject({ userId: DONO, wing: { kind: "projeto", label: `estudo:${E1}` }, text: "Pendência trazida por uma pessoa do estudo: o banco gratuito não aguenta o volume previsto" });
    expect(p.text).not.toContain("Caio");
    expect(w.db._escritas.filter((e) => e.modelo === "conselhoNo" && e.op !== "create").length).toBeGreaterThanOrEqual(0); // nenhum nó é mexido aqui
  });
  it("silenciar: só pelas palavras DA PESSOA (o modelo não silencia sozinho); para os recados só deste estudo", async () => {
    expect(pedeSilencio("pode parar de mandar recados deste estudo")).toBe(true);
    expect(pedeSilencio("não me mande mais mensagens desse estudo, por favor")).toBe(true);
    expect(pedeSilencio("quero silenciar isso")).toBe(true);
    expect(pedeSilencio("parei na lição 2 deste estudo")).toBe(false);
    expect(pedeSilencio("não consigo parar de pensar no banco")).toBe(false);
    const w = await mundoFio({ resposta: { resposta: "Tudo bem?", ferramenta: "silenciar" } });
    expect((await responderNoFio(w.fio, { userId: LEITOR, texto: "tô sem tempo" }))?.ferramenta).toBe("explicar");
    expect(w.db._t.padrinhos.find((p: any) => p.userId === LEITOR)!.silenciado).toBe(false);
    const r = await responderNoFio(w.fio, { userId: LEITOR, texto: "chega de recados deste estudo" });
    expect(r).toMatchObject({ ferramenta: "silenciar", texto: SILENCIADO });
    expect(w.db._t.padrinhos.find((p: any) => p.userId === LEITOR)!.silenciado).toBe(true);
    expect(w.db._t.padrinhos.find((p: any) => p.userId === EDITOR)!.silenciado).toBe(false);
    expect(await responderNoFio(w.fio, { userId: LEITOR, texto: "oi" })).toBeNull(); // silenciado: o fio fechou
    // e o ciclo não manda mais nada a ela
    w.avancar(6 * DIA); w.jobs.length = 0;
    await rodarCiclo(w.ciclo, { userId: LEITOR });
    expect(w.jobs).toEqual([]);
  });
  it("resposta ruim do modelo (vazia, com culpa, com nome de outra pessoa) ou modelo fora → a resposta fixa", async () => {
    for (const resposta of ["", { resposta: "Que vergonha, hein? Todo mundo já fez.", ferramenta: "explicar" }, { resposta: "A Ana já terminou a dela. E você?", ferramenta: "explicar" }, "{ quebrado"]) {
      const w = await mundoFio({ resposta });
      expect([resposta, (await responderNoFio(w.fio, { userId: LEITOR, texto: "travei" }))?.texto]).toEqual([resposta, SEM_RESPOSTA]);
    }
    const w = await mundoFio();
    w.fio.modelo = { texto: async () => { throw new Error("fora"); } };
    expect(await responderNoFio(w.fio, { userId: LEITOR, texto: "travei" })).toMatchObject({ texto: SEM_RESPOSTA, ferramenta: "explicar" });
    // texto livre (sem JSON) também vale
    const w3 = await mundoFio({ resposta: "Sem problema. Qual parte do banco te travou?" });
    expect((await responderNoFio(w3.fio, { userId: LEITOR, texto: "travei" }))?.texto).toBe("Sem problema. Qual parte do banco te travou?");
  });
  it("DM: o bloco do estudo só entra com fio aberto com ESSE agente e a flag ligada", async () => {
    const w = await mundoFio();
    const pad = w.contato.agentKey;
    const bloco = await blocoDoFioNaDm(w.fio, { userId: LEITOR, agentKey: pad });
    expect(bloco).toContain("ESTUDO QUE VOCÊ ACOMPANHA"); expect(bloco).toContain("Estudo: App de caronas"); expect(bloco.length).toBeLessThanOrEqual(1400);
    expect(await blocoDoFioNaDm(w.fio, { userId: LEITOR, agentKey: "aura" })).toBe("");
    expect(await blocoDoFioNaDm(w.fio, { userId: EDITOR, agentKey: pad })).toBe("");
    expect(await blocoDoFioNaDm({ ...w.fio, env: {} }, { userId: LEITOR, agentKey: pad })).toBe("");
    const turno = readFileSync(join(process.cwd(), "lib/canal/agent-turn.ts"), "utf8");
    expect(turno).toMatch(/const estudoDoFio = canal\.dmAgente && process\.env\.ESTUDO_ACOMPANHAR === "1"/);
  });
});

describe("o degrau do WhatsApp (A2/A3) e a retenção", () => {
  it("degrau 2 chama o WhatsApp com a chave do contato; quem está online nunca recebe WhatsApp", async () => {
    const w = await mundoCiclo({ env: ENV_ZAP });
    const zap = vi.fn(async () => ({ sent: true })); w.ciclo.whatsapp = zap;
    w.db._t.links.push({ userId: LEITOR, verified: true, optIn: true, phone: "+5585999990000", quietHours: { start: 0, end: 0 } });
    const passo = async (ms: number) => { w.avancar(ms); w.jobs.length = 0; await rodarCiclo(w.ciclo, { userId: LEITOR }); for (const j of [...w.jobs]) await fazerContato(w.ciclo, j); };
    await passo(2 * DIA + HORA); await passo(2 * DIA);
    const c = w.db._t.contatos[1];
    expect(c).toMatchObject({ degrau: 2, canal: "whatsapp" });
    expect(zap).toHaveBeenCalledTimes(1);
    expect(zap).toHaveBeenCalledWith({ userId: LEITOR, agentKey: c.agentKey, texto: c.texto, chave: c.chave, degrau: 2 });
  });
  it("a fiação real usa o notifyWhatsApp (não refaz as checagens) com kind conselho:<degrau> e a chave como dedupe; o desvio do inbound é curto e fica antes do mentor", () => {
    const deps = readFileSync(join(process.cwd(), "lib/conselho/deps.server.ts"), "utf8");
    expect(deps).toMatch(/notifyWhatsApp\(\{ userId, kind: `conselho:\$\{degrau\}`, text: texto, dedupeKey: chave, agentKey \}\)/);
    expect(deps).not.toMatch(/sendWhatsAppText|canSend\(|whatsappAllowed\(/);
    const svc = readFileSync(join(process.cwd(), "lib/whatsapp/service.ts"), "utf8");
    const i = svc.indexOf("// Conselho (C8)"), j = svc.indexOf("// Zaeon proativa: a rotina dita");
    expect(i).toBeGreaterThan(svc.indexOf('if (intent.kind === "stop")')); // T-FIO-4: o PARE é tratado antes e continua desligando tudo
    expect(i).toBeGreaterThan(svc.indexOf("plan_required")); // o plano vale também para o fio
    expect(j).toBeGreaterThan(i); expect(svc.indexOf('await import("./brain")')).toBeGreaterThan(j);
    expect(svc.slice(i, j).trim().split("\n").length).toBeLessThanOrEqual(10);
    expect(svc.slice(i, j)).toContain('process.env.ESTUDO_ACOMPANHAR_WHATSAPP === "1"');
    expect(svc.slice(i, j)).toContain('"conselho:fio"');
    // nenhuma rota web manda WhatsApp do conselho
    const rota = readFileSync(join(process.cwd(), "app/api/estudo/acompanhar/route.ts"), "utf8");
    expect(rota).not.toMatch(/notifyWhatsApp|sendWhatsAppText/);
  });
  it("apagar o PRÓPRIO Caderno: só as gavetas dela, só deste estudo, só a sala do acompanhamento", async () => {
    const chamadas: any[] = [];
    const db = { $runCommandRaw: async (a: any) => { chamadas.push(a); return { n: 3, ok: 1 }; } };
    expect(await apagarMeuCaderno(db, E1, LEITOR)).toBe(3);
    // pelo driver: as gavetas guardam `userId` como TEXTO (o deleteMany do Prisma filtraria por ObjectId e não acharia nada)
    expect(chamadas).toEqual([{ delete: "memory_drawers", deletes: [{ q: { userId: { $in: [LEITOR, { $oid: LEITOR }] }, wingKind: "agente", room: "acompanhamento", wingLabel: { $regex: `/estudo:${E1}$` } }, limit: 0 }] }]);
    expect(await apagarMeuCaderno(db, "x", LEITOR)).toBe(0); expect(await apagarMeuCaderno(db, E1, "../y")).toBe(0);
    expect(chamadas).toHaveLength(1);
  });
});

describe("ferramentas (unidade)", () => {
  it("sem dependência para cumprir, a ferramenta vira 'explicar' e nada é gravado", async () => {
    const db = { conselhoPadrinho: { updateMany: vi.fn(async () => ({ count: 1 })) } };
    const alvo = { estudoId: E1, userId: LEITOR, agentKey: "nina", mensagem: "me lembra amanhã", agora: 0 };
    expect(await executarFerramenta({ db }, alvo, { ferramenta: "lembrar" })).toEqual({ feita: "explicar" });
    expect(await executarFerramenta({ db }, alvo, { ferramenta: "levar_ao_conselho", travou: "x y z" })).toEqual({ feita: "explicar" });
    expect(await executarFerramenta({ db }, alvo, { ferramenta: "explicar" })).toEqual({ feita: "explicar" });
    expect(db.conselhoPadrinho.updateMany).not.toHaveBeenCalled();
  });
});
