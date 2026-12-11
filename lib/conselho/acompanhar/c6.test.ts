import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { validarContato, comporContato, moldeDoContato, chaveDoContato, mencaoDeConsequencia, CONTATO_MAX, PALAVRAS_BANIDAS, type DadosDoContato } from "./contato";
import { escolherPadrinho, afinidade } from "./padrinho";
import { rodarCiclo, fazerContato, garantirPadrinhos, marcarVisto, faseDaLicao } from "./ciclo";
import { gatilhosDoGrupo, gatilhosDoIndividuo, licoesDaFase2, reavaliarGatilhos, conferirGatilhos } from "../gatilhos";
import { EV_CONSELHO_RECADO } from "../wire";
import { idDoJob } from "@/lib/queue/estudoConselho";
import { validarArvore } from "@/lib/estudo/arvore";
import { mundoCiclo, mundo, E1, DONO, EDITOR, LEITOR, ARVORE } from "../fakes";
import { montar } from "../orquestrador";

const DIA = 24 * 3600_000, HORA = 3600_000;
const D: DadosDoContato = { degrau: 1, ritmo: "devagar", diasSemSinal: 2.4, nomePessoa: "Bia Lima", nomePadrinho: "Nina", papelPadrinho: "Estrategista de Produto", tituloEstudo: "App de caronas", licaoAtual: "Lição 2" };

describe("T-CON: o validador do texto do contato", () => {
  it("T-CON-1: ≤ 600 caracteres", () => {
    expect(validarContato("Oi? " + "a".repeat(CONTATO_MAX))).toEqual({ ok: false, motivo: "longo" });
    expect(validarContato("Vi que você parou na lição 2. O que travou?")).toEqual({ ok: true });
    expect(validarContato("   ")).toEqual({ ok: false, motivo: "vazio" });
  });
  it("T-CON-2: tem que ter uma pergunta", () => {
    expect(validarContato("Vi que você parou na lição 2. Volte quando puder.")).toEqual({ ok: false, motivo: "sem_pergunta" });
  });
  it("T-CON-3: sem palavra banida (culpa, ameaça), com ou sem acento; sem emoji demais", () => {
    for (const t of ["Que VERGONHA, hein? Volta?", "Você está atrasada de novo, o que houve?", "É sua última chance, tudo bem?", "Sem preguiça: vamos?", "Você vai perder a vaga, ok?", "Todo mundo já fez, e você?"])
      expect([t, validarContato(t)]).toEqual([t, { ok: false, motivo: "banida" }]);
    expect(validarContato("Bora? 🙂🙂🙂")).toEqual({ ok: false, motivo: "emoji" });
    expect(validarContato("Bora? 🙂")).toEqual({ ok: true });
    expect(PALAVRAS_BANIDAS.length).toBeGreaterThan(10);
  });
  it("T-CON-4: sem o nome de outra pessoa do estudo (A6)", () => {
    expect(validarContato("A Ana já terminou a parte dela. E você, travou em quê?", { outros: ["Ana Souza", "Caio"] })).toEqual({ ok: false, motivo: "nome_de_outro" });
    expect(validarContato("O CAIO comentou. Quer ajuda?", { outros: ["Ana Souza", "Caio"] })).toEqual({ ok: false, motivo: "nome_de_outro" });
    expect(validarContato("Vamos analisar o caso juntos? O que travou?", { outros: ["Ana Souza", "Caio"] })).toEqual({ ok: true }); // "analisar"/"caso" não é "Ana"/"Caio"
    expect(validarContato("Oi! O que travou?", { outros: [null, "Jô"] })).toEqual({ ok: true });
  });
  it("os moldes de TODOS os degraus passam no validador e trazem os dados reais", () => {
    for (const degrau of [1, 2, 4] as const) {
      const t = moldeDoContato({ ...D, degrau, tarefa: degrau === 2 ? "Montar o banco" : null, passoCombinado: "Escrever o resumo (lição 1)" });
      expect([degrau, validarContato(t, { outros: ["Ana Souza", "Caio"] })]).toEqual([degrau, { ok: true }]);
      expect(t).toContain("App de caronas");
    }
    const t3 = moldeDoContato({ ...D, degrau: 3, diasSemSinal: 7.2, sumido: { nome: "Bia Lima" } });
    expect(t3).toBe('Bia está há 7 dias sem aparecer no estudo "App de caronas". Quer que eu proponha dividir a tarefa dessa pessoa?');
    expect(moldeDoContato({ ...D, licaoAtual: "L".repeat(900) }).length).toBeLessThanOrEqual(CONTATO_MAX);
  });
  it("comporContato: texto bom do modelo passa; inválido ou modelo fora → o molde; degraus 3 e 4 nunca chamam o modelo", async () => {
    let n = 0;
    const deps = (texto: string | Error) => ({ persona: "P", agentKey: "nina", userId: EDITOR, outros: ["Ana Souza"], modelo: { texto: async () => { n++; if (texto instanceof Error) throw texto; return texto; } } });
    expect(await comporContato(D, deps('"Oi, Bia! Vi que parou na Lição 2. Travou no conteúdo ou no tempo?"'))).toEqual({ texto: "Oi, Bia! Vi que parou na Lição 2. Travou no conteúdo ou no tempo?", origem: "modelo" });
    expect(await comporContato(D, deps("A Ana já fez. E você?"))).toMatchObject({ origem: "molde", motivo: "nome_de_outro" });
    expect(await comporContato(D, deps(new Error("fora")))).toMatchObject({ origem: "molde", motivo: "modelo" });
    n = 0;
    expect((await comporContato({ ...D, degrau: 3, sumido: { nome: "Bia" } }, deps("x?"))).origem).toBe("molde");
    expect((await comporContato({ ...D, degrau: 4 }, deps("x?"))).origem).toBe("molde");
    expect(n).toBe(0);
  });
  it("a chave é única por estudo, pessoa, dia local e degrau; sem o Fiscal 3b não há consequência a mencionar", () => {
    expect(chaveDoContato("e", "u", "2026-12-10", 1)).toBe("e:u:2026-12-10:1");
    expect(idDoJob({ tipo: "contato", estudoId: "e", userId: "u", degrau: 1, chave: "e:u:2026-12-10:1" })).toBe("cont_e_u_2026-12-10_1");
    expect(mencaoDeConsequencia({ titulo: "X", pegaEm: new Date() }, Date.now())).toBeNull();
  });
});

describe("T-PAD: escolherPadrinho", () => {
  const membros = [
    { papel: "estrategista_produto", agentKey: "nina", tier: "barato" }, { papel: "design", agentKey: "eiffel", tier: "barato" },
    { papel: "front", agentKey: "eng-computacao", tier: "barato" }, { papel: "back", agentKey: "software", tier: "barato" },
    { papel: "qa", agentKey: "examiner", tier: "barato" }, { papel: "seguranca", agentKey: "seguranca", tier: "barato" },
  ] as any[];
  it("T-PAD-1: pela tarefa que a pessoa pegou (a parte → o papel mais próximo)", () => {
    expect(afinidade("back", "Modelar os dados e as regras do servidor")).toBeGreaterThan(afinidade("design", "Modelar os dados e as regras do servidor"));
    expect(escolherPadrinho({ membros, tarefa: { parte: "Banco de dados", titulo: "Modelar os dados e as regras do servidor" } })).toBe("software");
    expect(escolherPadrinho({ membros, tarefa: { titulo: "Desenhar as telas e os estados do fluxo responsivo" } })).toBe("eng-computacao");
  });
  it("T-PAD-2: sem tarefa, pela fase da lição em que ela está", () => {
    expect(escolherPadrinho({ membros, fase: 0 })).toBe("nina");
    expect(escolherPadrinho({ membros, fase: 2 })).toBe("eiffel"); // 1º do conselho entre os papéis da fase Produto
    expect(escolherPadrinho({ membros, fase: 3 })).toBe("examiner");
    expect(escolherPadrinho({ membros, fase: 1, tarefa: { titulo: "zzz qqq" } })).toBe("eng-computacao"); // tarefa sem afinidade cai na fase
    expect(escolherPadrinho({ membros: [], fase: 0 })).toBeNull();
  });
  it("T-PAD-3: empate → quem tem MENOS afilhados; e é estável em chamadas repetidas", () => {
    expect(escolherPadrinho({ membros, fase: 2, afilhados: { eiffel: 2, "eng-computacao": 1, software: 0 } })).toBe("software");
    expect(escolherPadrinho({ membros, fase: 2, afilhados: { eiffel: 1, "eng-computacao": 1, software: 1, examiner: 1 } })).toBe("eiffel");
    const a = { membros, fase: 2, afilhados: { eiffel: 3 } };
    expect(escolherPadrinho(a)).toBe(escolherPadrinho(a));
    expect(escolherPadrinho({ membros, fase: 0, atual: "seguranca", afilhados: { seguranca: 9 } })).toBe("seguranca"); // quem já tem padrinho fica com ele
    expect(escolherPadrinho({ membros, fase: 0, atual: "saiu-do-conselho" })).toBe("nina");
  });
});

describe("T-GAT: os gatilhos da árvore", () => {
  const arvore = validarArvore(ARVORE);
  const mapa = { partes: [{ nome: "API", fase: 2 }, { nome: "Tela", fase: 3 }] };
  const t = (estado: string, parte: string, final = false) => ({ estado, parte, final });
  it("puro (grupo): fase 2 pela 1ª lição de 'Prova de conceito'; produto pela 1ª tarefa provada da fase 3; quase final; concluído", () => {
    expect(licoesDaFase2(arvore)).toEqual(["l3", "l4"]);
    const base = { arvore, mapa, tarefas: [t("pega", "API"), t("aberta", "Tela"), t("aberta", "", true)], feitasPorAlguem: ["l1"], concluido: false };
    expect(gatilhosDoGrupo(base)).toEqual([]);
    expect(gatilhosDoGrupo({ ...base, feitasPorAlguem: ["l1", "l3"] })).toEqual(["fase2"]);
    expect(gatilhosDoGrupo({ ...base, tarefas: [t("provada", "API"), t("aberta", "Tela"), t("aberta", "", true)] })).toEqual([]); // provada da fase 2 não é "produto"
    expect(gatilhosDoGrupo({ ...base, tarefas: [t("pega", "API"), t("provada", "Tela"), t("aberta", "", true)] })).toEqual(["produto_provada"]);
    expect(gatilhosDoGrupo({ ...base, tarefas: [t("provada", "API"), t("provada", "Tela"), t("aberta", "", true)] })).toEqual(["produto_provada", "quase_final"]);
    expect(gatilhosDoGrupo({ ...base, concluido: true })).toEqual(["concluido"]);
  });
  it("puro (individual): 25 / 50 / 80 / 100% — cumulativo", () => {
    expect(gatilhosDoIndividuo(4, 0)).toEqual([]);
    expect(gatilhosDoIndividuo(4, 1)).toEqual(["fase2"]);
    expect(gatilhosDoIndividuo(4, 2)).toEqual(["fase2", "produto_provada"]);
    expect(gatilhosDoIndividuo(5, 4)).toEqual(["fase2", "produto_provada", "quase_final"]);
    expect(gatilhosDoIndividuo(4, 4)).toEqual(["fase2", "produto_provada", "quase_final", "concluido"]);
    expect(gatilhosDoIndividuo(0, 0)).toEqual([]);
  });
  it("T-GAT-1: tarefa provada da fase 3 → o nível 5 só abre depois do 4 (nunca pula); com o 4 decidido, abre", async () => {
    const w = await mundoCiclo();
    w.db._t.estudos[0].mapa = mapa;
    w.db._t.tarefas.push({ id: "t1", estudoId: E1, estado: "provada", parte: "Tela", final: false, donoId: EDITOR }, { id: "t2", estudoId: E1, estado: "aberta", parte: "API", final: false, donoId: null });
    expect(await reavaliarGatilhos(w.deps, E1)).toEqual([]); // produto_provada chegou antes do fase2: espera
    w.db._t.users.find((u: any) => u.id === LEITOR)!.progressoEstudos = { [E1]: { feitas: ["l3"], em: w.agora() } };
    expect(await reavaliarGatilhos(w.deps, E1)).toEqual([4]);
    await w.rodarFila(); // o nó 4 decide → aoDecidir reavalia → abre o 5 sozinho
    expect(w.db._t.nos.map((n: any) => [n.nivel, n.estado])).toEqual([[1, "decidido"], [2, "decidido"], [3, "decidido"], [4, "decidido"], [5, "decidido"]]);
  });
  it("T-GAT-2: concluidoEm → concluido (níveis até o 7, um de cada vez)", async () => {
    const w = await mundoCiclo();
    w.db._t.estudos[0].mapa = mapa; w.db._t.estudos[0].concluidoEm = new Date(w.agora());
    w.db._t.tarefas.push({ id: "t1", estudoId: E1, estado: "provada", parte: "Tela", final: false, donoId: EDITOR }, { id: "tf", estudoId: E1, estado: "provada", parte: null, final: true, donoId: DONO });
    w.db._t.users.find((u: any) => u.id === DONO)!.progressoEstudos = { [E1]: { feitas: ["l3"], em: w.agora() } };
    await reavaliarGatilhos(w.deps, E1);
    await w.rodarFila(60);
    expect(w.db._t.nos.filter((n: any) => n.ciclo === 1).map((n: any) => n.nivel)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(w.db._t.nos.filter((n: any) => n.ciclo === 1).every((n: any) => n.estado === "decidido" || n.estado === "aberto")).toBe(true);
  });
  it("T-GAT-3: estudo individual a 50% → produto_provada (abre o 4 e, decidido, o 5)", async () => {
    const w = await mundoCiclo();
    w.db._t.users.find((u: any) => u.id === DONO)!.progressoEstudos = { [E1]: { feitas: ["l1", "l2"], em: w.agora() } };
    expect(await reavaliarGatilhos(w.deps, E1)).toEqual([4]);
    await w.rodarFila();
    expect(w.db._t.nos.map((n: any) => n.nivel)).toEqual([1, 2, 3, 4, 5]);
    // o progresso de OUTRA pessoa não conta no estudo individual
    const w2 = await mundoCiclo();
    w2.db._t.users.find((u: any) => u.id === LEITOR)!.progressoEstudos = { [E1]: { feitas: ["l1", "l2", "l3", "l4"], em: w2.agora() } };
    expect(await reavaliarGatilhos(w2.deps, E1)).toEqual([]);
  });
  it("T-GAT-4: gatilho repetido não duplica nó; flag desligada não faz nada", async () => {
    const w = await mundoCiclo();
    w.db._t.users.find((u: any) => u.id === DONO)!.progressoEstudos = { [E1]: { feitas: ["l1"], em: w.agora() } };
    await reavaliarGatilhos(w.deps, E1); await reavaliarGatilhos(w.deps, E1);
    await w.rodarFila();
    await reavaliarGatilhos(w.deps, E1);
    expect(w.db._t.nos.filter((n: any) => n.nivel === 4)).toHaveLength(1);
    expect(w.fila).toEqual([]);
    expect(await reavaliarGatilhos({ ...w.deps, env: {} }, E1)).toEqual([]);
    expect(await conferirGatilhos(E1, {})).toEqual([]);
  });
  it("os 2 ganchos da Sala são de 1 linha, sem await e com .catch (teste de fonte)", () => {
    const tarefas = readFileSync(join(process.cwd(), "lib/estudo/tarefas/server.ts"), "utf8");
    const progresso = readFileSync(join(process.cwd(), "app/api/estudo/[id]/progresso/route.ts"), "utf8");
    for (const f of [tarefas, progresso]) expect(f).toMatch(/void import\("@\/lib\/conselho\/gatilhos"\)\.then\(\(m\) => m\.conferirGatilhos\([^)]+\)\)\.catch\(\(\) => undefined\);/);
  });
});

describe("T-ORQ-1 (C6): o conselho ativo adota cada pessoa do estudo", () => {
  it("1 padrinho para o dono e para cada membro, sempre alguém do conselho; idempotente", async () => {
    const w = await mundoCiclo();
    const p = w.db._t.padrinhos;
    expect(p.map((x: any) => x.userId).sort()).toEqual([DONO, EDITOR, LEITOR].sort());
    const doConselho = w.db._t.conselhos[0].membros.map((m: any) => m.agentKey);
    expect(p.every((x: any) => doConselho.includes(x.agentKey))).toBe(true);
    expect(p.map((x: any) => x.agentKey)).toEqual(["nina", "nina", "nina"]); // todos na fase Fundamento → quem cuida do problema
    await garantirPadrinhos(w.db as never, E1); await garantirPadrinhos(w.db as never, E1);
    expect(w.db._t.padrinhos).toHaveLength(3);
    expect(faseDaLicao(validarArvore(ARVORE), "l3")).toBe(1);
  });
  it("vistoEm: no máximo 1 gravação por hora", async () => {
    const w = await mundoCiclo();
    expect(await marcarVisto(w.db as never, E1, LEITOR, w.agora())).toBe(true);
    expect(await marcarVisto(w.db as never, E1, LEITOR, w.agora() + 30 * 60_000)).toBe(false);
    expect(await marcarVisto(w.db as never, E1, LEITOR, w.agora() + 61 * 60_000)).toBe(true);
    expect(await marcarVisto(w.db as never, E1, "f".repeat(24), w.agora())).toBe(false); // sem padrinho: nada
  });
});

describe("T-CIC: o tick do acompanhante", () => {
  it("T-CIC-1: flag desligada → nada; só estudos com conselho ATIVO entram", async () => {
    const w = await mundoCiclo();
    w.avancar(3 * DIA);
    expect(await rodarCiclo({ ...w.ciclo, env: { ESTUDO_ARTEFATO: "1", ESTUDO_CONSELHO: "1" } })).toMatchObject({ ligado: false, estudos: 0, pessoas: 0 });
    expect(await fazerContato({ ...w.ciclo, env: {} }, { tipo: "contato", estudoId: E1, userId: LEITOR, degrau: 1, chave: "k" })).toBe("desligado");
    w.db._t.conselhos[0].estado = "montando";
    expect(await rodarCiclo(w.ciclo)).toMatchObject({ ligado: true, estudos: 0, pessoas: 0 });
    expect(w.jobs).toEqual([]);
  });
  it("T-CIC-2: 3 dias sem sinal → degrau 1 para cada pessoa, 1 job por pessoa; o job grava o contato e manda a DM do padrinho", async () => {
    const w = await mundoCiclo();
    expect((await rodarCiclo(w.ciclo)).degraus).toEqual({ 1: 0, 2: 0, 3: 0, 4: 0 }); // acabou de entrar: ativo
    w.avancar(2 * DIA + HORA);
    const r = await rodarCiclo(w.ciclo);
    expect(r).toMatchObject({ estudos: 1, pessoas: 3, degraus: { 1: 3, 2: 0, 3: 0, 4: 0 } });
    expect(w.jobs.map((j) => [j.userId, j.degrau]).sort()).toEqual([[DONO, 1], [EDITOR, 1], [LEITOR, 1]].sort());
    expect(w.db._t.contatos).toEqual([]); // o tick só enfileira
    const job = w.jobs.find((j) => j.userId === LEITOR)!;
    expect(job.chave).toBe(`${E1}:${LEITOR}:2026-12-12:1`);
    expect(await fazerContato(w.ciclo, job)).toBe("enviado");
    expect(await fazerContato(w.ciclo, job)).toBe("ja"); // idempotente
    const c = w.db._t.contatos[0];
    const padrinho = w.db._t.padrinhos.find((p: any) => p.userId === LEITOR)!.agentKey;
    expect(c).toMatchObject({ estudoId: E1, userId: LEITOR, agentKey: padrinho, degrau: 1, canal: "dm", chave: job.chave });
    expect(new Date(c.fioAbertoAte).getTime()).toBe(w.agora() + 48 * HORA);
    expect(w.dms).toEqual([{ userId: LEITOR, agentKey: padrinho, nome: padrinho.toUpperCase(), avatar: null, texto: c.texto }]);
    // o modelo recebeu DADOS REAIS: a lição onde ela parou e o passo dela no registro do conselho
    expect(w.compostos[0].texto).toContain("Parou na lição: Lição 1");
    expect(w.compostos[0].texto).toContain("Passo dela no último registro do conselho: Escrever o resumo do problema (lição 1 do estudo)");
    expect(w.compostos[0].system).toContain(`PERSONA(${padrinho})`);
    // o tick seguinte não repete (espera a resposta)
    w.jobs.length = 0;
    await rodarCiclo(w.ciclo);
    expect(w.jobs.some((j) => j.userId === LEITOR)).toBe(false);
  });
  it("T-CIC-3: respeita o orçamento (1 por dia somando a Zaeon), o silenciado e conta os pulados por motivo", async () => {
    const w = await mundoCiclo();
    w.avancar(2 * DIA + HORA);
    w.db._t.whats.push({ userId: EDITOR, dir: "out", kind: "zaeon:bom_dia", at: new Date(w.agora() - HORA) });
    w.db._t.padrinhos.find((p: any) => p.userId === DONO)!.silenciado = true;
    const r = await rodarCiclo(w.ciclo);
    expect(r.degraus[1]).toBe(1); expect(w.jobs.map((j) => j.userId)).toEqual([LEITOR]);
    expect(r.pulados).toEqual({ orcamento: 1, quiet: 0, silenciado: 1, online: 0 });
  });
  it("T-CIC-4: quem está ONLINE recebe o recado no board (K5), nunca WhatsApp — mesmo com WhatsApp ligado", async () => {
    const w = await mundoCiclo({ online: [LEITOR], env: { ESTUDO_ACOMPANHAR_WHATSAPP: "1" } });
    let zap = 0; w.ciclo.whatsapp = async () => { zap++; return { sent: true }; };
    w.db._t.links.push({ userId: LEITOR, verified: true, optIn: true, phone: "+5585999990000", quietHours: null });
    w.avancar(5 * DIA);
    await rodarCiclo(w.ciclo);
    expect(await fazerContato(w.ciclo, w.jobs.find((j) => j.userId === LEITOR)!)).toBe("enviado");
    const recados = w.publicados.filter(([, ev]) => ev === EV_CONSELHO_RECADO);
    expect(recados).toHaveLength(1);
    expect(recados[0][2]).toEqual({ paraUserId: LEITOR, agentKey: w.db._t.contatos[0].agentKey }); // A6: o canal é de todos — sem o texto
    expect(w.db._t.contatos[0].canal).toBe("board"); expect(zap).toBe(0); expect(w.dms).toEqual([]);
  });
  it("T-CIC-5: ?seco não grava nem manda — devolve o TEXTO; sem degrau agora, mostra o recado leve como hipotético", async () => {
    const w = await mundoCiclo();
    const antes = w.db._escritas.length;
    const r = await rodarCiclo(w.ciclo, { seco: true, userId: LEITOR });
    expect(r.seco).toHaveLength(1);
    expect(r.seco![0]).toMatchObject({ estudoId: E1, userId: LEITOR, degrau: 1, canal: "dm", hipotetico: true });
    expect(r.seco![0].texto).toContain("?");
    expect(w.db._escritas.length).toBe(antes); expect(w.jobs).toEqual([]); expect(w.dms).toEqual([]);
    w.avancar(3 * DIA);
    const r2 = await rodarCiclo(w.ciclo, { seco: true });
    expect(r2.seco!.map((s) => s.hipotetico)).toEqual([false, false, false]);
    expect(w.db._escritas.length).toBe(antes); expect(w.db._t.contatos).toEqual([]);
  });
  it("T-CIC-6: a escada no banco de verdade — responde pela DM (zera e vai para o Caderno DELA); some → pausa; e o dono é avisado em privado", async () => {
    const w = await mundoCiclo();
    const anotados: any[] = [];
    w.ciclo.memoria = { anotarContato: async (a: any) => { anotados.push(a); }, lerParaPadrinho: async () => "" } as never;
    const passo = async (ms: number) => { w.avancar(ms); w.jobs.length = 0; const r = await rodarCiclo(w.ciclo); for (const j of [...w.jobs]) await fazerContato(w.ciclo, j); return r; };
    await passo(2 * DIA + HORA);
    expect(w.db._t.contatos.map((c: any) => c.degrau)).toEqual([1, 1, 1]);
    // a Bia (EDITOR) responde na DM do padrinho dela
    const pad = w.db._t.padrinhos.find((p: any) => p.userId === EDITOR)!.agentKey;
    w.db._t.canais.push({ id: "c1", ownerId: EDITOR, dmAgente: pad, createdAt: new Date(w.agora()) });
    w.db._t.mensagens.push({ id: "m1", canalId: "c1", autorTipo: "humano", autorId: EDITOR, texto: "Travei no banco, volto sábado.", createdAt: new Date(w.agora() + HORA) });
    await passo(2 * HORA);
    expect(w.db._t.contatos.find((c: any) => c.userId === EDITOR)!.respondidoEm).toBeTruthy();
    expect(anotados).toEqual([{ estudoId: E1, pessoaId: EDITOR, padrinhoKey: pad, texto: "Travei no banco, volto sábado." }]);
    // sem WhatsApp (flag desligada): o 2º recado in-app sai quando a pessoa vira "parada"; nunca passa disso até a pausa
    await passo(2 * DIA);
    await passo(3 * DIA); await passo(3 * DIA); await passo(4 * DIA + HORA);
    const doLeitor = w.db._t.contatos.filter((c: any) => c.userId === LEITOR).map((c: any) => [c.degrau, c.canal]);
    expect(doLeitor).toEqual([[1, "dm"], [1, "dm"], [4, "dm"]]);
    expect(w.db._t.contatos.find((c: any) => c.userId === LEITOR && c.degrau === 4)!.fioAbertoAte).toBeNull();
    const total = w.db._t.contatos.length;
    await passo(5 * DIA); await passo(5 * DIA);
    expect(w.db._t.contatos.filter((c: any) => c.userId === LEITOR)).toHaveLength(3); // nada depois do 4
    expect(w.db._t.contatos.length).toBeGreaterThanOrEqual(total);
    // nunca mais de 1 contato por pessoa por dia
    const porDia = new Map<string, number>();
    for (const c of w.db._t.contatos) porDia.set(c.chave.split(":").slice(1, 3).join(":"), (porDia.get(c.chave.split(":").slice(1, 3).join(":")) ?? 0) + 1);
    expect(Math.max(...porDia.values())).toBe(1);
  });
  it("degrau 3: o aviso vai por DM para o DONO (A6), fala só de quem sumiu e conta no dia do dono", async () => {
    const w = await mundoCiclo({ env: { ESTUDO_ACOMPANHAR_WHATSAPP: "1" } });
    w.ciclo.whatsapp = async () => ({ sent: true });
    w.db._t.links.push({ userId: LEITOR, verified: true, optIn: true, phone: "+5585999990000", quietHours: { start: 0, end: 0 } });
    // o dono e a editora seguem ativos
    const vivos = () => { for (const u of [DONO, EDITOR]) w.db._t.padrinhos.find((p: any) => p.userId === u)!.vistoEm = new Date(w.agora()); };
    const passo = async (ms: number) => { w.avancar(ms); vivos(); w.jobs.length = 0; await rodarCiclo(w.ciclo); for (const j of [...w.jobs]) await fazerContato(w.ciclo, j); };
    await passo(2 * DIA + HORA); await passo(2 * DIA); await passo(3 * DIA);
    expect(w.db._t.contatos.map((c: any) => [c.userId, c.degrau, c.canal])).toEqual([[LEITOR, 1, "dm"], [LEITOR, 2, "whatsapp"], [LEITOR, 3, "dono"]]);
    const aviso = w.dms[w.dms.length - 1];
    expect(aviso.userId).toBe(DONO);
    expect(aviso.texto).toMatch(/^Caio está há 7 dias sem aparecer no estudo "App de caronas"\. Quer que eu proponha/);
    expect(w.publicados.filter(([, ev]) => ev === EV_CONSELHO_RECADO)).toEqual([]); // nada no board compartilhado
    expect(w.db._t.contatos[2].fioAbertoAte).toBeNull();
  });
  it("o WhatsApp recusou (silêncio, plano, sem vínculo) → o recado não se perde: vai por DM", async () => {
    const w = await mundoCiclo({ env: { ESTUDO_ACOMPANHAR_WHATSAPP: "1" } });
    w.ciclo.whatsapp = async () => ({ sent: false, reason: "plan_required" });
    w.db._t.links.push({ userId: LEITOR, verified: true, optIn: true, phone: "+5585999990000", quietHours: { start: 0, end: 0 } });
    const passo = async (ms: number) => { w.avancar(ms); w.jobs.length = 0; await rodarCiclo(w.ciclo, { userId: LEITOR }); for (const j of [...w.jobs]) await fazerContato(w.ciclo, j); };
    await passo(2 * DIA + HORA); await passo(2 * DIA);
    expect(w.db._t.contatos.map((c: any) => [c.degrau, c.canal])).toEqual([[1, "dm"], [1, "dm"]]); // sem WhatsApp entregue o contato é um recado pelo app: a escada não sobe para "avisar o dono"
    expect(w.dms).toHaveLength(2);
  });
  it("o job confere de novo: a pessoa voltou entre o tick e o job → 'mudou', nada é mandado", async () => {
    const w = await mundoCiclo();
    w.avancar(2 * DIA + HORA);
    await rodarCiclo(w.ciclo);
    w.db._t.padrinhos.find((p: any) => p.userId === LEITOR)!.vistoEm = new Date(w.agora());
    expect(await fazerContato(w.ciclo, w.jobs.find((j) => j.userId === LEITOR)!)).toBe("mudou");
    expect(w.db._t.contatos).toEqual([]); expect(w.dms).toEqual([]);
  });
});

describe("o tick do server.js e as flags (teste de fonte)", () => {
  const src = readFileSync(join(process.cwd(), "server.js"), "utf8");
  it("flag desligada → o tick não liga: sem ESTUDO_ACOMPANHAR=1 (e as flags de que depende) não há timer", () => {
    const f = src.slice(src.indexOf("function startAcompanhante"), src.indexOf("// ── Chips da Zaeon"));
    expect(f).toMatch(/process\.env\.ESTUDO_ACOMPANHAR === "1" && process\.env\.ESTUDO_CONSELHO === "1" && process\.env\.ESTUDO_ARTEFATO === "1"/);
    expect(f.indexOf("if (!ligado || !token) return;")).toBeLessThan(f.indexOf("setInterval"));
    expect(f).toContain("/api/estudo/acompanhar"); expect(f).toContain('"x-internal-token": token');
    expect(f).toContain("EH_WORKER_DEDICADO");
    expect(src).toMatch(/startChipsListener\(port\);\s+startAcompanhante\(port\);/);
  });
  it("a presença grava o vistoEm atrás da flag", () => {
    const auth = readFileSync(join(process.cwd(), "app/api/estudo/[id]/pusher-auth/route.ts"), "utf8");
    expect(auth).toMatch(/if \(conselhoOn\(\)\) void marcarVisto\(/);
  });
  it("L1: o acompanhante não tem como escrever em tarefa nem em progresso", async () => {
    const w = await mundoCiclo();
    const antes = w.db._escritas.length;
    w.avancar(5 * DIA); await rodarCiclo(w.ciclo); for (const j of [...w.jobs]) await fazerContato(w.ciclo, j);
    const novas = w.db._escritas.slice(antes).map((e) => e.modelo);
    expect(new Set(novas)).toEqual(new Set(["conselhoContato"]));
    const fonte = readFileSync(join(process.cwd(), "lib/conselho/acompanhar/ciclo.ts"), "utf8");
    expect(fonte).not.toMatch(/estudoTarefa\.(update|create|delete)|user\.update|estudoArquivo\.(create|update)/);
  });
});
