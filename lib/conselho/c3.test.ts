import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { niveisParaAbrir, gatilhoDoProgresso, garantirNoDoConselho, pautaDoNo, NO_ATAS, normalizarOpcoes } from "./arvore";
import { avancarArvore, montar, rodarNo, retomarPendentes, iniciarConselho, RETOMAR_FALHA_MS } from "./orquestrador";
import { lerConselho, lerNo, vetar, decidirComoDono, registroDe } from "./server";
import { cortar, wireFala, FALA_MAX, EV_CONSELHO_NO, EV_CONSELHO_FALA, EV_CONSELHO_ESTADO, EV_CONSELHO_VOTO } from "./wire";
import { conselhoOn, rodadasDoConselho, tetoPorNo, acompanharOn, acompanharWhatsAppOn } from "./flag";
import { LEIS_DO_CONSELHO } from "./leis";
import { REFERENCIAS } from "./referencias";
import { normalizarFicha } from "./ficha";
import { idDoJob, enfileirarNaFilaConselho } from "@/lib/queue/estudoConselho";
import { validarArvore, idsDosNos } from "@/lib/estudo/arvore";
import { licoesEmOrdem } from "@/lib/estudo/progressoAluno";
import { messageForError } from "@/lib/agent/errors";
import { mundo, E1, DONO, EDITOR, LEITOR, ESTRANHO, ARVORE, FICHA_FAKE, ENV_ON } from "./fakes";

describe("Árvore (K4)", () => {
  const s = (ciclo: number, nosDecididos: number[], nivelAtual = 0) => ({ ciclo, nivelAtual, nosDecididos });
  it("T-ARV-1: criado → [1,2,3]; já decididos saem", () => {
    expect(niveisParaAbrir("criado", s(1, []))).toEqual({ ciclo: 1, niveis: [1, 2, 3] });
    expect(niveisParaAbrir("criado", s(1, [1]))).toEqual({ ciclo: 1, niveis: [2, 3] });
    expect(niveisParaAbrir("criado", s(1, [1, 2, 3])).niveis).toEqual([]);
  });
  it("T-ARV-2: fase2 → [4], produto_provada → [5], quase_final → [6], concluido → [7]", () => {
    expect(niveisParaAbrir("fase2", s(1, [1, 2, 3])).niveis).toEqual([4]);
    expect(niveisParaAbrir("produto_provada", s(1, [1, 2, 3, 4])).niveis).toEqual([5]);
    expect(niveisParaAbrir("quase_final", s(1, [1, 2, 3, 4, 5])).niveis).toEqual([6]);
    expect(niveisParaAbrir("concluido", s(1, [1, 2, 3, 4, 5, 6])).niveis).toEqual([7]);
  });
  it("T-ARV-3: NUNCA pula nível — abrir 5 sem 4 decidido → [] (espera)", () => {
    expect(niveisParaAbrir("produto_provada", s(1, [1, 2, 3])).niveis).toEqual([]);
    expect(niveisParaAbrir("fase2", s(1, [1, 2])).niveis).toEqual([]);
    expect(niveisParaAbrir("concluido", s(1, [1, 2, 3, 4])).niveis).toEqual([]);
  });
  it("T-ARV-4: NUNCA reabre nó decidido", () => {
    expect(niveisParaAbrir("fase2", s(1, [1, 2, 3, 4])).niveis).toEqual([]);
    expect(niveisParaAbrir("produto_provada", s(1, [1, 2, 3, 4, 5])).niveis).toEqual([]);
  });
  it("T-ARV-5: veto reabre o MESMO nível, mesmo decidido", () => {
    expect(niveisParaAbrir("veto", s(1, [1, 2, 3], 2))).toEqual({ ciclo: 1, niveis: [2] });
    expect(niveisParaAbrir("veto", s(1, [], 0)).niveis).toEqual([]);
  });
  it("T-ARV-6: concluido com o 7 decidido → ciclo+1 com [4]; no ciclo 2 o 4 não precisa do 3", () => {
    expect(niveisParaAbrir("concluido", s(1, [1, 2, 3, 4, 5, 6, 7]))).toEqual({ ciclo: 2, niveis: [4] });
    expect(niveisParaAbrir("fase2", s(2, [])).niveis).toEqual([4]);
    expect(niveisParaAbrir("criado", s(2, [])).niveis).toEqual([]);
    expect(niveisParaAbrir("produto_provada", s(2, [4])).niveis).toEqual([5]);
  });
  it("T-ARV-7: manual → o próximo nível livre", () => {
    expect(niveisParaAbrir("manual", s(1, [1, 2])).niveis).toEqual([3]);
    expect(niveisParaAbrir("manual", s(2, [])).niveis).toEqual([4]);
    expect(niveisParaAbrir("manual", s(1, [1, 2, 3, 4, 5, 6, 7])).niveis).toEqual([]);
  });
  it("T-ARV-8: gatilhoDoProgresso 25/50/80/100%", () => {
    expect([0, 0.2, 0.25, 0.49, 0.5, 0.79, 0.8, 0.99, 1].map(gatilhoDoProgresso))
      .toEqual([null, null, "fase2", "fase2", "produto_provada", "produto_provada", "quase_final", "quase_final", "concluido"]);
  });
  it("garantirNoDoConselho: idempotente, não mexe nos outros nós, não cria lição nova, não quebra estudo antigo", () => {
    const g = garantirNoDoConselho(ARVORE);
    expect(g.mudou).toBe(true); expect(g.noId).toBe(NO_ATAS);
    expect(licoesEmOrdem(g.arvore).map((l) => l.no.id)).toEqual(["l1", "l2", "l3", "l4"]); // o progresso da pessoa não muda
    const sem = (a: any[]): any[] => a.map((n) => ({ ...n, filhos: sem(n.filhos.filter((f: any) => f.id !== NO_ATAS)) }));
    expect(sem(g.arvore)).toEqual(validarArvore(ARVORE));
    const de_novo = garantirNoDoConselho(g.arvore);
    expect(de_novo.mudou).toBe(false); expect(de_novo.arvore).toEqual(g.arvore);
    const vazio = garantirNoDoConselho([]);
    expect(idsDosNos(vazio.arvore).has(NO_ATAS)).toBe(true);
    expect(garantirNoDoConselho("lixo").noId).toBe(NO_ATAS);
    const cheia = Array.from({ length: 12 }, (_, i) => ({ id: "m" + i, tipo: "modulo", titulo: "M", filhos: [] }));
    expect(garantirNoDoConselho(cheia)).toMatchObject({ mudou: false, noId: null });
  });
  it("pautaDoNo: molde da referência + Ficha + livro; o veto entra na pauta", () => {
    const ficha = normalizarFicha(FICHA_FAKE, [])!;
    const p = pautaDoNo(REFERENCIAS[0], 4, ficha, ["nível 3: decidiu X"], "não cabe no semestre");
    expect(p.titulo).toMatch(/^Nível 4 — Decidir/);
    expect(p.contexto[0]).toContain("Falta transporte");
    expect(p.resumosAnteriores).toEqual(["nível 3: decidiu X"]);
    expect(p.perguntas.join(" ")).toContain("não cabe no semestre");
    expect(normalizarOpcoes({ opcoes: [{ titulo: "só uma", racional: "r" }] })).toEqual([]);
  });
});

describe("Flags, fio e fila", () => {
  it("flags: desligadas por padrão e encadeadas", () => {
    expect(conselhoOn({})).toBe(false);
    expect(conselhoOn({ ESTUDO_CONSELHO: "1" })).toBe(false); // só vale com ESTUDO_ARTEFATO
    expect(conselhoOn(ENV_ON)).toBe(true);
    expect(acompanharOn({ ESTUDO_ACOMPANHAR: "1", ESTUDO_ARTEFATO: "1" })).toBe(false);
    expect(acompanharWhatsAppOn({ ...ENV_ON, ESTUDO_ACOMPANHAR_WHATSAPP: "1" })).toBe(false);
    expect(acompanharWhatsAppOn({ ...ENV_ON, ESTUDO_ACOMPANHAR: "1", ESTUDO_ACOMPANHAR_WHATSAPP: "1" })).toBe(true);
    expect(rodadasDoConselho({})).toBe(2); expect(rodadasDoConselho({ CONSELHO_RODADAS: "9" })).toBe(3);
    expect(tetoPorNo({})).toBe(30);
  });
  it("T-WIRE: fala longa vai cortada e o payload cabe no Pusher (10 KB)", () => {
    const longa = "ã".repeat(9000);
    const w = wireFala("n".repeat(24), 3, { quem: "nina", papel: "membro", rodada: 1, texto: longa });
    expect(w.texto.length).toBe(FALA_MAX); expect(w.texto.endsWith("…")).toBe(true); expect(w.cortada).toBe(true);
    expect(Buffer.byteLength(JSON.stringify(w), "utf8")).toBeLessThan(10_000);
    expect(cortar("curta")).toEqual({ texto: "curta", cortada: false });
  });
  it("T-FIL: jobId sem ':'; job pendente não duplica; concluído/falho é reposto; 2 tentativas, 60 s", async () => {
    expect(idDoJob({ estudoId: E1, tipo: "montar" })).toBe(`cons_${E1}_montar`);
    expect(idDoJob({ estudoId: E1, tipo: "no", ciclo: 1, nivel: 3 })).toBe(`cons_${E1}_1_3`);
    const adds: any[] = []; let estado = "waiting"; let removido = 0;
    const q = { getJob: async () => (adds.length ? { getState: async () => estado, remove: async () => { removido++; } } : null), add: async (...a: any[]) => { adds.push(a); } };
    const job = { estudoId: E1, tipo: "no" as const, ciclo: 1, nivel: 1 };
    expect(await enfileirarNaFilaConselho(q, job)).toBe(true);
    expect(await enfileirarNaFilaConselho(q, job)).toBe(false);
    estado = "failed";
    expect(await enfileirarNaFilaConselho(q, job)).toBe(true);
    expect(removido).toBe(1);
    expect(adds[0][2]).toMatchObject({ jobId: `cons_${E1}_1_1`, attempts: 2, backoff: { type: "fixed", delay: 60_000 } });
    expect(adds[0][2].jobId).not.toContain(":");
  });
  it("as mensagens de erro novas existem", () => {
    for (const code of ["conselho_teto", "conselho_estagnado", "conselho_bloqueado", "acompanhar_orcamento", "acompanhar_silenciado"])
      expect(messageForError({ code })).not.toBe(messageForError({ code: "unknown" }));
  });
});

describe("Orquestrador (§6.A)", () => {
  it("T-ORQ-1: criar o conselho → ativo + 3 nós decididos + 3 atas (origem conselho) + a ordem dos eventos", async () => {
    const w = mundo();
    await montar(w.deps, E1);
    expect(await w.rodarFila()).toEqual([]);
    const c = w.db._t.conselhos[0];
    expect(c).toMatchObject({ estado: "ativo", refIds: ["produto-web"], nivelAtual: 3, ciclo: 1 });
    expect(c.membros.map((m: any) => m.papel)).toEqual(["estrategista_produto", "design", "front", "back", "qa", "seguranca", "plataforma"]);
    expect(w.db._t.nos.map((n: any) => [n.nivel, n.estado, n.encerradaPor])).toEqual([[1, "decidido", "fim"], [2, "decidido", "fim"], [3, "decidido", "fim"]]);
    const atas = w.db._t.arquivos;
    expect(atas.map((a: any) => [a.origem, a.autorId, a.noId, a.chave])).toEqual([1, 2, 3].map((n) => ["conselho", DONO, NO_ATAS, `conselho:1:${n}`]));
    expect(atas[0].conteudo).toContain("## Próximo passo de cada pessoa");
    expect(atas[0].conteudo).toContain("**Ana**: Escrever o resumo do problema");
    expect(w.db._t.nos.every((n: any) => n.ataArquivoId)).toBe(true);
    // L3: 1 passo para cada pessoa do estudo (dono + 2 membros)
    expect(registroDe(w.db._t.nos[0] as any)!.passos.map((p) => p.userId)).toEqual([DONO, EDITOR, LEITOR]);
    // o nível 3 saiu do brainstorm: opções rotuladas e uma escolhida
    expect(w.db._t.nos[2].opcoes).toHaveLength(3);
    expect(registroDe(w.db._t.nos[2] as any)!.escolhida).toBeTruthy();
    // eventos do nó 1: abre debatendo, estado antes de cada fala, votos, fecha decidido
    const n1 = w.db._t.nos[0].id;
    const doNo = w.publicados.filter(([, , p]) => p.noId === n1).map(([, ev, p]) => (ev === EV_CONSELHO_NO ? `no:${p.estado}` : ev === EV_CONSELHO_ESTADO ? `${p.agentKey}:${p.estado}` : ev === EV_CONSELHO_FALA ? `fala:${p.quem}` : `voto:${p.agentKey}`));
    expect(doNo.slice(0, 4)).toEqual(["no:debatendo", "zaeon:redigindo", "zaeon:ocioso", "fala:zaeon"]);
    expect(doNo[doNo.length - 1]).toBe("no:decidido");
    expect(doNo.filter((x) => x.startsWith("voto:"))).toHaveLength(7);
    expect(w.publicados.some(([, ev]) => ev === EV_CONSELHO_VOTO)).toBe(true);
    expect(w.publicados.every(([estudoId]) => estudoId === E1)).toBe(true);
    // as falas ficam no banco, na ordem
    const falas = w.db._t.falas.filter((f: any) => f.noId === n1);
    expect(falas.map((f: any) => f.quem)).toEqual(["zaeon", ...c.membros.map((m: any) => m.agentKey), "zaeon"]);
  });

  it("T-LEI-1: o texto das leis entra INTEIRO no system de todo membro e do PI", async () => {
    const w = mundo();
    await montar(w.deps, E1); await w.rodarFila();
    const falas = w.chamadas.filter((c) => c.fase === "conselho-fala" || c.fase === "conselho-pi" || c.fase === "conselho-ideia");
    expect(falas.length).toBeGreaterThan(20);
    expect(falas.every((c) => c.system.includes(LEIS_DO_CONSELHO))).toBe(true);
    // membros no modelo barato; PI e registro no forte
    expect(w.chamadas.filter((c) => c.fase === "conselho-fala").every((c) => c.tier === "barato")).toBe(true);
    expect(w.chamadas.filter((c) => c.fase === "conselho-pi").every((c) => c.tier === "forte" && c.agentKey === "zaeon")).toBe(true);
  });

  it("T-ORQ-2: o mesmo job 2× → 1 nó, 1 ata", async () => {
    const w = mundo();
    await montar(w.deps, E1); await w.rodarFila();
    const antes = w.chamadas.length;
    expect(await rodarNo(w.deps, E1, 1, 1)).toBe("ja");
    await montar(w.deps, E1); await w.rodarFila();
    expect(w.chamadas.length).toBe(antes);
    expect(w.db._t.nos).toHaveLength(3); expect(w.db._t.arquivos).toHaveLength(3); expect(w.db._t.conselhos).toHaveLength(1);
  });

  it("T-ORQ-3: o modelo cai no meio do nó 2 → nó 2 'falhou' com motivo, o nó 3 NÃO roda, e a retomada fecha", async () => {
    const w = mundo({ modelo: { cairNa: 1 + 18 + 5 } }); // ficha + nó 1 inteiro (9 falas + 1 ledger + 7 votos + 1 registro) + 5 chamadas do nó 2
    await montar(w.deps, E1);
    const erros = await w.rodarFila();
    expect(erros.map((e) => e.message)).toEqual(["modelo caiu"]);
    expect(w.db._t.nos.map((n: any) => [n.nivel, n.estado])).toEqual([[1, "decidido"], [2, "falhou"], [3, "aberto"]]);
    expect(w.db._t.nos[1].encerradaPor).toBe("erro: modelo caiu");
    expect(await rodarNo(w.deps, E1, 1, 3)).toBe("espera"); // não pula
    expect(await retomarPendentes(w.deps, E1)).toBe(0); // falha recente: espera
    w.avancar(RETOMAR_FALHA_MS + 1);
    expect(await retomarPendentes(w.deps, E1)).toBe(1);
    expect(await w.rodarFila()).toEqual([]);
    expect(w.db._t.nos.map((n: any) => n.estado)).toEqual(["decidido", "decidido", "decidido"]);
    const n2 = w.db._t.nos[1].id;
    expect(w.db._t.falas.filter((f: any) => f.noId === n2).map((f: any) => f.quem)[0]).toBe("zaeon"); // o debate recomeçou limpo
    expect(w.db._t.falas.filter((f: any) => f.noId === n2)).toHaveLength(9);
  });

  it("T-ORQ-4: teto do estudo no dia → os nós seguintes esperam o dia seguinte", async () => {
    const w = mundo({ env: { ...ENV_ON, CONSELHO_TETO_ESTUDO_DIA: "25" } });
    await montar(w.deps, E1); await w.rodarFila();
    expect(w.db._t.nos.map((n: any) => n.estado)).toEqual(["decidido", "decidido", "aberto"]);
    expect(w.db._t.nos[1].encerradaPor).toBe("teto"); // o nó 2 fechou com o que tinha, e o registro diz isso
    expect(registroDe(w.db._t.nos[1] as any)!.encerradaPor).toBe("teto");
    expect(await rodarNo(w.deps, E1, 1, 3)).toBe("teto_dia");
    w.avancar(24 * 3600_000);
    expect(await retomarPendentes(w.deps, E1)).toBe(1);
    await w.rodarFila();
    expect(w.db._t.nos[2].estado).toBe("decidido");
  });

  it("T-ORQ-5: veto do dono → o mesmo nível reabre com o veto na pauta; o registro antigo fica guardado", async () => {
    const w = mundo();
    await montar(w.deps, E1); await w.rodarFila();
    const n2 = w.db._t.nos[1];
    expect(await vetar(w.db, E1, EDITOR, n2.id, "não cabe no semestre", w.agora())).toEqual({ ok: false, motivo: "sem_permissao" });
    expect(await vetar(w.db, E1, ESTRANHO, n2.id, "não cabe no semestre", w.agora())).toEqual({ ok: false, motivo: "nao_existe" });
    expect(await vetar(w.db, E1, DONO, n2.id, "x", w.agora())).toEqual({ ok: false, motivo: "invalida" });
    expect(await vetar(w.db, E1, DONO, n2.id, "não cabe no semestre", w.agora())).toEqual({ ok: true, ciclo: 1, nivel: 2 });
    expect(w.db._t.nos[1].estado).toBe("vetado");
    expect(registroDe(w.db._t.nos[1] as any)!.vetados![0].registro!.motivo).toBe("é o caminho mais curto");
    expect((await avancarArvore(w.deps, E1, "veto", { nivel: 2 })).niveis).toEqual([2]);
    await w.rodarFila();
    const depois = w.db._t.nos[1];
    expect(depois.estado).toBe("decidido");
    expect(JSON.stringify(depois.pauta)).toContain("não cabe no semestre");
    expect(registroDe(depois as any)!.vetados).toHaveLength(1);
    expect(w.db._t.nos).toHaveLength(3);
    expect(w.db._t.arquivos).toHaveLength(3); // a ata do nível é a mesma chave
  });

  it("L5: bloqueio que persiste → nó 'humano'; o conselho espera; o dono decide e o próximo nível anda", async () => {
    const w = mundo({ modelo: { voto: (k) => (k === "seguranca" ? { valor: "bloqueia", justificativa: "expõe o endereço de menores sem consentimento" } : { valor: "aprova", justificativa: "atende aos meus critérios" }) } });
    await montar(w.deps, E1); await w.rodarFila();
    expect(w.db._t.nos.map((n: any) => [n.nivel, n.estado])).toEqual([[1, "humano"], [2, "aberto"], [3, "aberto"]]);
    expect(w.db._t.nos[0].encerradaPor).toBe("bloqueio");
    expect(w.db._t.arquivos[0].conteudo).toContain("fica com quem é dono do estudo");
    expect(await decidirComoDono(w.db, E1, LEITOR, w.db._t.nos[0].id, { motivo: "seguimos assim" }, w.agora())).toMatchObject({ ok: false, motivo: "sem_permissao" });
    expect(await decidirComoDono(w.db, E1, DONO, w.db._t.nos[0].id, { motivo: "seguimos com cuidado" }, w.agora())).toMatchObject({ ok: true, nivel: 1 });
    expect(w.db._t.nos[0].estado).toBe("decidido");
    expect(await retomarPendentes(w.deps, E1)).toBe(1);
    expect(w.fila[0]).toMatchObject({ tipo: "no", nivel: 2 });
  });

  it("T-ORQ-6 (L1): o conselho não escreve em tarefa, progresso nem arquivo de outro autor", async () => {
    const w = mundo();
    await montar(w.deps, E1); await w.rodarFila();
    const escritas = w.db._escritas;
    expect(escritas.filter((e) => e.modelo === "estudoTarefa" || e.modelo === "user")).toEqual([]);
    const arquivos = escritas.filter((e) => e.modelo === "estudoArquivo");
    expect(arquivos.every((e) => e.op === "create" && e.data!.origem === "conselho" && e.data!.autorId === DONO)).toBe(true);
    // a única mudança no estudo é o nó das atas, uma vez
    const noEstudo = escritas.filter((e) => e.modelo === "estudo");
    expect(noEstudo).toHaveLength(1);
    expect(Object.keys(noEstudo[0].data!).sort()).toEqual(["arvore", "rev"]);
    expect(new Set(escritas.map((e) => e.modelo))).toEqual(new Set(["conselhoEstudo", "conselhoNo", "conselhoFala", "estudo", "estudoArquivo"]));
  });

  it("flag desligada = ZERO escrita e zero chamada", async () => {
    const w = mundo({ env: { ESTUDO_ARTEFATO: "1" } });
    expect(await montar(w.deps, E1)).toBe("desligado");
    expect(await rodarNo(w.deps, E1, 1, 1)).toBe("desligado");
    expect((await avancarArvore(w.deps, E1, "criado")).niveis).toEqual([]);
    expect(await retomarPendentes(w.deps, E1)).toBe(0);
    expect(await iniciarConselho(E1, {})).toBe("desligado");
    expect(w.db._escritas).toEqual([]); expect(w.chamadas).toEqual([]); expect(w.publicados).toEqual([]); expect(w.fila).toEqual([]);
  });

  it("Ficha inválida → conselho 'falhou' e nenhum nó abre; a retomada tenta de novo", async () => {
    const w = mundo({ modelo: { cairNa: 1 } });
    await expect(montar(w.deps, E1)).rejects.toThrow("modelo caiu");
    expect(w.db._t.conselhos[0].estado).toBe("falhou"); expect(w.db._t.nos).toEqual([]);
    w.avancar(RETOMAR_FALHA_MS + 1);
    expect(await retomarPendentes(w.deps, E1)).toBe(1);
    await w.rodarFila();
    expect(w.db._t.conselhos[0].estado).toBe("ativo");
  });

  it("leitura: quem não é do estudo não vê nada (IDOR); as falas vêm inteiras e paginadas", async () => {
    const w = mundo();
    await montar(w.deps, E1); await w.rodarFila();
    expect(await lerConselho(w.db, E1, ESTRANHO)).toBeNull();
    expect(await lerNo(w.db, E1, ESTRANHO, w.db._t.nos[0].id)).toBeNull();
    const visto = (await lerConselho(w.db, E1, LEITOR))!;
    expect(visto.papel).toBe("leitor");
    expect(visto.nos.map((n) => [n.nivel, n.estado])).toEqual([[1, "decidido"], [2, "decidido"], [3, "decidido"]]);
    expect(visto.conselho!.ficha!.pratico.problema).toBe("Falta transporte");
    const p1 = (await lerNo(w.db, E1, LEITOR, w.db._t.nos[0].id, { limite: 4 }))!;
    expect(p1.falas).toHaveLength(4); expect(p1.proximo).toBe(4);
    const p3 = (await lerNo(w.db, E1, LEITOR, w.db._t.nos[0].id, { pular: 8, limite: 4 }))!;
    expect(p3.falas).toHaveLength(1); expect(p3.proximo).toBeNull();
    expect(await lerNo(w.db, "f".repeat(24), LEITOR, w.db._t.nos[0].id)).toBeNull();
  });
});

describe("T-ESC-1: só a Sala chama o conselho (teste de fonte)", () => {
  const raiz = process.cwd();
  const arquivos = (dir: string): string[] => readdirSync(join(raiz, dir)).flatMap((n) => {
    const p = join(dir, n);
    if (n === "node_modules" || n.startsWith(".")) return [];
    return statSync(join(raiz, p)).isDirectory() ? arquivos(p) : /\.(ts|tsx)$/.test(n) && !/\.test\.tsx?$/.test(n) ? [p] : [];
  });
  it("`iniciarConselho` só aparece nas 2 rotas da Sala e em lib/conselho/**", () => {
    const permitido = (p: string) => p === join("app", "api", "estudo", "gerar", "route.ts") || p === join("app", "api", "estudo", "route.ts") || p.startsWith(join("lib", "conselho") + "/");
    const fora = ["app", "lib", "components", "src"].filter((d) => { try { return statSync(join(raiz, d)).isDirectory(); } catch { return false; } })
      .flatMap(arquivos).filter((p) => readFileSync(join(raiz, p), "utf8").includes("iniciarConselho") && !permitido(p));
    expect(fora).toEqual([]);
  });
  it("as 2 rotas chamam depois da criação, sem await (não atrasa nem derruba a resposta)", () => {
    const gerar = readFileSync(join(raiz, "app/api/estudo/gerar/route.ts"), "utf8");
    const criar = readFileSync(join(raiz, "app/api/estudo/route.ts"), "utf8");
    expect(gerar).toMatch(/void iniciarConselho\(id\)\.catch/);
    expect(gerar.indexOf("iniciarConselho(id)")).toBeGreaterThan(gerar.indexOf("criarEstudoGerado(gdb"));
    expect(criar).toMatch(/void iniciarConselho\(id\)\.catch/);
    expect(criar.match(/conselho\((r|e)\.id\)/g)).toHaveLength(2);
    expect(gerar).not.toMatch(/await iniciarConselho/); expect(criar).not.toMatch(/await iniciarConselho/);
  });
});
