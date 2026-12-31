import { describe, expect, it, vi } from "vitest";
import { cronDe, descreverAgenda, lerAgenda, proximaVez } from "./agendaNatural";
import { avisosCruzados, cabeNoTeto, estadoDoOrcamento, estimar, precoDe, tokensDe } from "@/lib/llm/custo";
import { CABECALHO, ESPERAS, assinar, conferirAssinatura, entregar, montarAviso } from "@/lib/agent/avisosDeFora";
import { conferir, relatorio, veredito, type Fatos } from "@/lib/doutor/conferir";
import { DIAS_NA_LIXEIRA, MAX_NA_LIXEIRA, diasQueRestam, esvaziarLixeira, jogarNaLixeira, listarLixeira, tirarDaLixeira } from "@/lib/chat/lixeira";
import { ESCOPO_PESQUISA as E, type Armazem, type Thread } from "@/lib/chat/threads";

describe("agenda em palavras", () => {
  it("lê dia da semana, faixa, todo dia, mensal e intervalo", () => {
    expect(lerAgenda("toda segunda às 8h")).toEqual({ tipo: "semanal", minutos: 480, dias: [1] });
    expect(lerAgenda("seg a sex 18:30")).toEqual({ tipo: "semanal", minutos: 1110, dias: [1, 2, 3, 4, 5] });
    expect(lerAgenda("Todo dia 7h30")).toEqual({ tipo: "semanal", minutos: 450, dias: [] });
    expect(lerAgenda("terça e quinta às 9 da noite")).toEqual({ tipo: "semanal", minutos: 21 * 60, dias: [2, 4] });
    expect(lerAgenda("sexta a domingo de manhã")).toEqual({ tipo: "semanal", minutos: 480, dias: [0, 5, 6] });
    expect(lerAgenda("dia 5 de cada mês às 9h")).toEqual({ tipo: "mensal", minutos: 540, diaDoMes: 5 });
    expect(lerAgenda("a cada 2 horas")).toEqual({ tipo: "intervalo", cada: 120 });
    expect(lerAgenda("de 15 em 15 minutos")).toEqual({ tipo: "intervalo", cada: 15 });
  });
  it("não chuta quando falta a hora ou o dia", () => {
    for (const f of ["toda segunda", "às 8h", "quando der", "a cada 1 minuto", "dia 40 de cada mês às 9h", "todo dia 25h"]) expect(lerAgenda(f), f).toBeNull();
  });
  it("cron, frase de volta e próxima vez", () => {
    expect(cronDe({ tipo: "semanal", minutos: 480, dias: [1] })).toBe("0 8 * * 1");
    expect(cronDe({ tipo: "semanal", minutos: 450, dias: [] })).toBe("30 7 * * *");
    expect(cronDe({ tipo: "mensal", minutos: 540, diaDoMes: 5 })).toBe("0 9 5 * *");
    expect(cronDe({ tipo: "intervalo", cada: 120 })).toBe("0 */2 * * *");
    expect(cronDe({ tipo: "intervalo", cada: 15 })).toBe("*/15 * * * *");
    expect(descreverAgenda(lerAgenda("seg a sex 18:30")!)).toBe("de segunda a sexta, às 18h30");
    expect(descreverAgenda(lerAgenda("terça e quinta às 9h")!)).toBe("terça e quinta, às 9h");
    const qui = new Date(2026, 11, 31, 10, 0); // quinta
    expect(proximaVez({ tipo: "semanal", minutos: 480, dias: [1] }, qui)).toEqual(new Date(2027, 0, 4, 8, 0));
    expect(proximaVez({ tipo: "semanal", minutos: 660, dias: [] }, qui)).toEqual(new Date(2026, 11, 31, 11, 0));
    expect(proximaVez({ tipo: "semanal", minutos: 600, dias: [] }, qui)).toEqual(new Date(2027, 0, 1, 10, 0));
    expect(proximaVez({ tipo: "mensal", minutos: 540, diaDoMes: 5 }, qui)).toEqual(new Date(2027, 0, 5, 9, 0));
    expect(proximaVez({ tipo: "intervalo", cada: 120 }, qui)).toEqual(new Date(2026, 11, 31, 12, 0));
  });
});

describe("custo antes de rodar e teto", () => {
  it("estima uma faixa, com dinheiro só em modelo pago", () => {
    expect(tokensDe("a".repeat(320))).toBe(100);
    const e = estimar("estudo", 32_000, "claude-opus-5-6");
    expect(e.tokens[0]).toBe(10 * (10_000 + 1200 + 1800));
    expect(e.tokens[1]).toBe(24 * 13_000);
    expect(e.grande).toBe(true);
    expect(e.dolares![0]).toBeCloseTo((10 * 11_200 * 4 + 10 * 1800 * 20) / 1e6, 6);
    expect(e.frase).toMatch(/^Um estudo completo deve gastar entre 130 mil e 312 mil tokens \(US\$ 0,81 a US\$ 1,94\)\.$/);
    const l = estimar("resposta", 300, "qwen3-coder");
    expect(l.dolares).toBeNull(); expect(l.grande).toBe(false);
    expect(l.frase).toContain("sem custo em dinheiro neste modelo");
    expect(precoDe("zaeon-claude-sonnet")).toEqual({ entrada: 2, saida: 10 });
  });
  it("teto: níveis, bloqueio e avisos que tocam uma vez", () => {
    expect(estadoDoOrcamento(10, null)).toMatchObject({ nivel: "ok", bloqueia: false, recado: null });
    expect(estadoDoOrcamento(400, 1000).nivel).toBe("ok");
    expect(estadoDoOrcamento(500, 1000).nivel).toBe("metade");
    expect(estadoDoOrcamento(850, 1000)).toMatchObject({ nivel: "perto", bloqueia: false, resta: 150 });
    expect(estadoDoOrcamento(1000, 1000)).toMatchObject({ nivel: "estourou", bloqueia: true, resta: 0 });
    expect(avisosCruzados(400, 850, 1000)).toEqual([0.5, 0.8]);
    expect(avisosCruzados(850, 900, 1000)).toEqual([]);
    expect(avisosCruzados(900, 1200, 1000)).toEqual([1]);
    const e = estimar("resposta", 0);
    expect(cabeNoTeto(e, 0, e.tokens[1])).toBe(true);
    expect(cabeNoTeto(e, 1, e.tokens[1])).toBe(false);
    expect(cabeNoTeto(e, 1e9, 0)).toBe(true);
  });
});

describe("avisos para fora", () => {
  const SEG = "segredo-de-teste-0123456789";
  const d = { url: "https://exemplo.org/gancho", segredo: SEG };
  const aviso = montarAviso("turno.terminou", { conversa: "c1" }, new Date(1_800_000_000_000), "av_1");
  it("assina e confere, recusando corpo mexido, segredo errado e aviso velho", () => {
    const corpo = JSON.stringify(aviso), c = assinar(corpo, SEG, 1000);
    expect(c).toMatch(/^t=1000,v1=[0-9a-f]{64}$/);
    expect(conferirAssinatura(corpo, c, SEG, 1100)).toBe(true);
    expect(conferirAssinatura(`${corpo} `, c, SEG, 1100)).toBe(false);
    expect(conferirAssinatura(corpo, c, `${SEG}x`, 1100)).toBe(false);
    expect(conferirAssinatura(corpo, c, SEG, 1000 + 301)).toBe(false);
    expect(conferirAssinatura(corpo, "lixo", SEG, 1000)).toBe(false);
  });
  it("entrega assinada, sem seguir redirecionamento", async () => {
    const f = vi.fn(async () => new Response(null, { status: 204 }));
    const r = await entregar(d, aviso, { fetch: f as unknown as typeof fetch, agora: () => new Date(5_000_000) });
    expect(r).toEqual({ ok: true, tentativas: 1, status: 204 });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(d.url); expect(init.redirect).toBe("manual");
    expect(conferirAssinatura(init.body as string, (init.headers as Record<string, string>)[CABECALHO], SEG, 5000)).toBe(true);
  });
  it("tenta de novo em erro do servidor, desiste em erro de quem recebe e recusa endereço interno", async () => {
    const esperas: number[] = [], esperar = async (ms: number) => { esperas.push(ms); };
    let n = 0;
    const f = vi.fn(async () => new Response("", { status: ++n < 3 ? 503 : 200 }));
    expect(await entregar(d, aviso, { fetch: f as unknown as typeof fetch, esperar })).toMatchObject({ ok: true, tentativas: 3 });
    expect(esperas).toEqual([ESPERAS[0], ESPERAS[1]]);
    const f4 = vi.fn(async () => new Response("", { status: 404 }));
    expect(await entregar(d, aviso, { fetch: f4 as unknown as typeof fetch, esperar })).toMatchObject({ ok: false, tentativas: 1, status: 404 });
    const cai = vi.fn(async () => { throw new Error("rede"); });
    expect(await entregar(d, aviso, { fetch: cai as unknown as typeof fetch, esperar })).toMatchObject({ ok: false, tentativas: 4, status: null });
    const nunca = vi.fn();
    for (const url of ["http://127.0.0.1/x", "http://localhost:3000", "http://10.0.0.8/a", "file:///etc/passwd"]) expect((await entregar({ ...d, url }, aviso, { fetch: nunca as unknown as typeof fetch })).motivo).toBe("endereco_recusado");
    expect((await entregar({ ...d, segredo: "curto" }, aviso, { fetch: nunca as unknown as typeof fetch })).motivo).toBe("segredo_curto");
    expect((await entregar({ ...d, tipos: ["estudo.pronto"] }, aviso, { fetch: nunca as unknown as typeof fetch })).motivo).toBe("nao_quer");
    expect(nunca).not.toHaveBeenCalled();
  });
});

describe("doutor", () => {
  const bom: Fatos = { node: "v22.3.0", pacotes: { next: "14.2.15", react: "18.3.1", "@prisma/client": "5", mongodb: "6", vitest: "2", typescript: "5" }, env: { DATABASE_URL: true, NEXTAUTH_SECRET: true, ANTHROPIC_API_KEY: true, NEXTAUTH_URL: true, GATEWAY_URL: true }, prismaGerado: true, discoLivreGb: 40 };
  it("tudo certo quando está tudo no lugar", () => {
    const as = conferir(bom);
    expect(veredito(as)).toBe("ok");
    expect(relatorio(as).endsWith("Tudo certo.")).toBe(true);
  });
  it("aponta o que falta com o conserto, sem nunca mostrar valor de variável", () => {
    const as = conferir({ ...bom, node: "v18.1.0", pacotes: { ...bom.pacotes, next: null }, env: { ...bom.env, DATABASE_URL: false, GATEWAY_URL: false }, prismaGerado: false, discoLivreGb: 1.2, servicos: { gateway: { ok: false, detalhe: "sem resposta" } } });
    expect(veredito(as)).toBe("erro");
    const erros = as.filter((a) => a.gravidade === "erro").map((a) => a.item);
    expect(erros).toEqual(["Node", "next", "Prisma", "DATABASE_URL", "Disco"]);
    expect(as.filter((a) => a.gravidade === "aviso").map((a) => a.item)).toEqual(["GATEWAY_URL", "gateway"]);
    expect(relatorio(as)).toContain("rode npx prisma generate");
    expect(relatorio(as)).toContain("5 erro(s), 2 aviso(s).");
  });
});

describe("lixeira das conversas", () => {
  const armazem = (): Armazem => { const m = new Map<string, string>(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: (k) => { m.delete(k); } }; };
  const t = (id: string): Thread => ({ id, titulo: id, criadaEm: 1, tocadaEm: 1 });
  const DIA = 86_400_000;
  it("guarda, lista da mais nova para a mais velha, devolve e esvazia", () => {
    const a = armazem();
    expect(jogarNaLixeira(a, E, t("vazia"), [], 1)).toBe(false);
    jogarNaLixeira(a, E, t("a"), [{ text: "oi" }], 1000);
    jogarNaLixeira(a, E, t("b"), [{ text: "olá" }], 2000);
    jogarNaLixeira(a, E, t("a"), [{ text: "oi de novo" }], 3000);
    expect(listarLixeira(a, E, 4000).map((i) => i.thread.id)).toEqual(["a", "b"]);
    expect(tirarDaLixeira<{ text: string }>(a, E, "a", 4000)?.mensagens[0].text).toBe("oi de novo");
    expect(tirarDaLixeira(a, E, "a", 4000)).toBeNull();
    expect(listarLixeira(a, E, 4000)).toHaveLength(1);
    esvaziarLixeira(a, E);
    expect(listarLixeira(a, E, 4000)).toEqual([]);
  });
  it("some depois de 30 dias e não passa do limite", () => {
    const a = armazem();
    jogarNaLixeira(a, E, t("velha"), [{ text: "x" }], 0);
    expect(diasQueRestam({ apagadaEm: 0 }, DIA * 29.5)).toBe(1);
    expect(listarLixeira(a, E, DIA * (DIAS_NA_LIXEIRA - 1))).toHaveLength(1);
    expect(listarLixeira(a, E, DIA * DIAS_NA_LIXEIRA)).toEqual([]);
    for (let i = 0; i < MAX_NA_LIXEIRA + 5; i++) jogarNaLixeira(a, E, t(`c${i}`), [{ text: "x" }], DIA * 40 + i);
    const l = listarLixeira(a, E, DIA * 40 + 100);
    expect(l).toHaveLength(MAX_NA_LIXEIRA);
    expect(l[0].thread.id).toBe(`c${MAX_NA_LIXEIRA + 4}`);
  });
  it("conversa enorme não derruba as outras regras: fica só o que cabe", () => {
    const a = armazem();
    jogarNaLixeira(a, E, t("p"), [{ text: "x" }], 1);
    jogarNaLixeira(a, E, t("g"), [{ text: "y".repeat(700_000) }], 2);
    expect(listarLixeira(a, E, 3).map((i) => i.thread.id)).toEqual(["g"]);
  });
});
