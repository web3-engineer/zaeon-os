/**
 * lib/agent/aura-harness.pro.test.ts — F7 · QUAL MODELO EM QUAL FASE.
 *
 * Este arquivo existe por causa de um no-op. O desenho dizia que as fases pesadas rodavam no Pro, o
 * código tinha a expressão que faria isso, e em produção NUNCA acontecia — por dois motivos
 * somados: `opts.deepThink` não era passado por ninguém, e `opts.modelo` (que o cliente manda
 * SEMPRE, porque a pílula padrão é um id concreto) curto-circuitava o `||`.
 *
 * Nenhum teste pegou isso porque nenhum teste OLHAVA o modelo pedido por fase. Este olha: captura o
 * `model` de cada chamada do `genJson` e afirma o mapa inteiro, nos dois sentidos.
 */
import { describe, it, expect, vi } from "vitest";

const rota = vi.hoisted(() => ({ intent: "criar_trabalho", mode: "research", academicMode: "flexible", kind: "artigo" }));
vi.mock("@/lib/agent/router", () => ({ classify: vi.fn(async () => ({ ...rota }) as any) }));

import { buildHarnessDeps } from "@/lib/agent/aura-harness";
import { runTrajectoryTraced } from "@/lib/agent/trajectory";
import { MODELO_PADRAO, MODELO_PROFUNDO, MODELO_RAPIDO } from "@/lib/llm/modelos";
import type { ToolContext } from "@/lib/agent/runtime";

const ctx: ToolContext = { activeTab: "estudos", plan: "free", execMode: "auto" };
const achado = () => ({ ok: true, findings: [{ claim: "c", source: { title: "P" }, confidence: "média" }], provenance: {} }) as any;

/** roda um turno e devolve o mapa fase → modelo pedido */
async function modelosPorFase(opts: Record<string, unknown>): Promise<Record<string, string>> {
  const mapa: Record<string, string> = {};
  const genJson = vi.fn(async (system: string, _u?: string, o?: any): Promise<any> => {
    if (o?.phase && o?.model) mapa[o.phase] = o.model;
    if (/Você decide se FALTA/.test(system)) return { pronto: true };
    if (/subquestions/i.test(system)) return { subquestions: ["q"] };
    if (/reasoning/i.test(system)) return { reasoning: "R" };
    return { nucleo: "N", work: { titulo: "T" }, proximos_passos: ["p"], evidencia: [{ claim: "c" }] };
  });
  await runTrajectoryTraced("escreva um artigo sobre X", ctx, buildHarnessDeps(ctx, {
    genJson, runToolImpl: vi.fn(async () => achado()), retryDelayMs: 0, ...opts,
  }));
  // GUARDA CONTRA PASSE NO VÁCUO: metade das asserções abaixo é "toda fase no modelo X", e com o
  // mapa vazio elas passariam sem medir nada. Este turno (`criar_trabalho`, modo research) dispara
  // QUATRO fases — e a lista foi escrita errada na primeira tentativa, até a guarda corrigir: a
  // `reason` NÃO é pulada aqui (`pulaRaciocinio` só vale no `elaborated`), e a `acao` roda porque
  // `HARNESS_ACAO` é ligada por padrão. `sintese` fica fora: precisa de 2+ documentos.
  expect(Object.keys(mapa).sort(), "as fases esperadas não rodaram — asserção vazia")
    .toEqual(["acao", "draft", "plan", "reason"]);
  return mapa;
}

/*
 * DEZ/2026 — só Claude, três degraus (lib/llm/modelos): rápido (haiku) · padrão (sonnet) · profundo (opus).
 * O mapa mudou de "Flash × Pro" para "qual degrau em qual fase"; a regra e os porquês moram no `modelFor`.
 */
describe("F7 · qual degrau do Claude em qual fase", () => {
  it("pílula PADRÃO + conta com direito: o `plan` sobe um degrau (sonnet); as fases curtas ficam no rápido", async () => {
    // é o caso de quase todo mundo: o cliente manda o id padrão, que não expressa preferência
    const m = await modelosPorFase({ modelo: MODELO_PADRAO, modeloEhPadrao: true, proNasPesadas: true });
    expect(m.plan).toBe(MODELO_PADRAO);      // decidir O QUE buscar: raciocinar aqui muda o turno todo
    expect(m.draft).toBe(MODELO_PADRAO);     // o que a pessoa lê
    expect(m.acao).toBe(MODELO_RAPIDO);      // escolher tool num menu curto, com prazo de 12 s
    expect(m.reason).toBe(MODELO_RAPIDO);    // 2–4 frases de raciocínio
  });

  it("O NO-OP DE ANTES: mandar `modelo` (o cliente SEMPRE manda) não pode anular a subida do `plan`", async () => {
    const com = await modelosPorFase({ modelo: MODELO_PADRAO, modeloEhPadrao: true, proNasPesadas: true });
    const sem = await modelosPorFase({ modelo: MODELO_PADRAO, modeloEhPadrao: true, proNasPesadas: false });
    expect(com.plan).not.toBe(sem.plan);
  });

  it("conta SEM direito (free): o rascunho no padrão, todo o resto no rápido", async () => {
    const m = await modelosPorFase({ modelo: MODELO_PADRAO, modeloEhPadrao: true, proNasPesadas: false });
    expect(m).toEqual({ acao: MODELO_RAPIDO, plan: MODELO_RAPIDO, reason: MODELO_RAPIDO, draft: MODELO_PADRAO });
  });

  it("sem passar nada (canal, WhatsApp, testes): o mesmo mapa da conta sem direito", async () => {
    const m = await modelosPorFase({});
    expect(m).toEqual({ acao: MODELO_RAPIDO, plan: MODELO_RAPIDO, reason: MODELO_RAPIDO, draft: MODELO_PADRAO });
  });

  it("quem escolheu o modelo RÁPIDO pediu velocidade: rápido em TODAS as fases — inclusive contra a política", async () => {
    const m = await modelosPorFase({ modelo: MODELO_RAPIDO, modeloEhPadrao: false, proNasPesadas: true });
    for (const [fase, modelo] of Object.entries(m)) expect(modelo, fase).toBe(MODELO_RAPIDO);
  });

  it("quem escolhe o Opus recebe Opus no que LÊ; o menu de ferramentas e o raciocínio curto não esperam o modelo mais lento", async () => {
    const m = await modelosPorFase({ modelo: MODELO_PROFUNDO, modeloEhPadrao: false, proNasPesadas: false });
    expect(m.draft).toBe(MODELO_PROFUNDO);
    expect(m.plan).toBe(MODELO_PADRAO);
    expect(m.acao).toBe(MODELO_RAPIDO);
    expect(m.reason).toBe(MODELO_RAPIDO);
  });

  it("nenhuma fase pede modelo do Google", async () => {
    for (const opts of [{}, { proNasPesadas: true }, { modelo: MODELO_PROFUNDO, modeloEhPadrao: false }]) {
      for (const modelo of Object.values(await modelosPorFase(opts))) expect(modelo).toMatch(/^claude-/);
    }
  });
});
