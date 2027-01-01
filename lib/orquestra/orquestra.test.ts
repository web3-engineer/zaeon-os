import { describe, it, expect, vi, beforeEach } from "vitest";

const runTrajectoryTraced = vi.fn();
vi.mock("@/lib/agent/trajectory", () => ({ runTrajectoryTraced: (...a: unknown[]) => runTrajectoryTraced(...a) }));

import { criarPrazo } from "@/lib/orquestra/prazo";
import { criarCaixa } from "@/lib/orquestra/ferramentas";
import { compactar, rodarAgente } from "@/lib/orquestra/react";
import { rodarEnxame, emParalelo, lerPartes, ferramentasDaParte } from "@/lib/orquestra/enxame";
import { normalizarCitacoes, revisarGlobal, verificarCitacoes } from "@/lib/orquestra/verificador";
import { paraStructuredAnswer, renumerar, separarSecoes } from "@/lib/orquestra/formatar";
import { decidir, escolherMotor, modoOrquestra } from "@/lib/orquestra/roteador";
import { MOTORES_NATIVOS, enxameMisto, claudeEnxame, motoresHttpDoEnv, motorHttp, orquestradorMisto, trabalhadoresMistos } from "@/lib/orquestra/motores";
import { orquestrarTurno } from "@/lib/orquestra/orquestrador";
import { planoDe } from "@/lib/orquestra/plano";
import { criarTrilha, type Trilha } from "@/lib/orquestra/trilha";
import { baseConhecimentoDef, catalogoDeDatasets, contarPorArea, DONO_NEUTRO } from "@/lib/orquestra/datasets";

function trilhaFalsa(): Trilha & { fins: any[]; inicios: any[] } {
  const fins: any[] = [], inicios: any[] = [];
  const t = criarTrilha({ env: { ORQ_TRILHA: "0" } });
  return { ...t, iniciar: (i) => { inicios.push(i); t.iniciar(i); }, concluir: async (f) => { fins.push(f); }, fins, inicios };
}
import { ErroProvedor, type ChamarModelo, type PedidoModelo, type RespostaModelo } from "@/lib/orquestra/provedores";
import type { Evidencia, Execucao, Tarefa } from "@/lib/orquestra/contrato";
import type { ToolDef } from "@/lib/agent/runtime";

const USO = { promptTokens: 100, completionTokens: 50, cachedTokens: 0, totalTokens: 150, reportado: true };
const resp = (conteudo: string, chamadas: RespostaModelo["chamadas"] = [], modelo = "claude-sonnet"): RespostaModelo =>
  ({ conteudo, chamadas, uso: USO, modelo, provedor: "gateway", ms: 5, cortada: false });
const chamada = (nome: string, args: unknown, id = `c-${Math.random()}`) => ({ id, nome, args, bruto: JSON.stringify(args) });

const toolBusca: ToolDef = {
  name: "literature_search", risk: "read", runtime: "ts", minPlan: "free",
  schema: { name: "literature_search", description: "busca papers", parameters: { type: "OBJECT" as any, properties: { query: { type: "STRING" as any } } } },
  run: async () => ({ ok: true, provenance: {} }),
};
function caixaFalsa() {
  return criarCaixa({ plan: "free", execMode: "auto" } as any, {
    ferramentasDoTurno: () => [toolBusca],
    executarTool: async (_n, a: any) => ({
      ok: true, provenance: {},
      findings: [{ claim: `achado sobre ${a.query}`, source: { title: `Paper ${a.query}`, url: `https://doi.org/${encodeURIComponent(a.query)}`, year: 2025, authors: "Silva, Ana" }, confidence: "alta" as const }],
    }),
  });
}
const tarefa = (extra: Partial<Tarefa> = {}): Tarefa => ({
  id: "b".repeat(24), objetivo: "Escreva um artigo sobre edição genética em plantas", intent: "criar_trabalho", kind: "artigo",
  historico: [], plano: "max", ...extra,
});
function execucao(chamar: ChamarModelo, extra: Partial<Execucao> = {}): Execucao & { eventos: string[] } {
  const eventos: string[] = [];
  return {
    prazo: criarPrazo(120_000), caixa: caixaFalsa(), chamar, env: {}, maxSubagentes: 6,
    ledger: { agentKey: "aura", surface: "estudos" }, emitir: (e) => eventos.push(`${e.fase}|${e.rotulo}`), eventos, ...extra,
  };
}

/** o enxame inteiro roteirizado: orquestrador delega 3 partes; cada subagente busca e reporta; o orquestrador sintetiza */
function roteiroDoEnxame(): ChamarModelo & { pedidos: PedidoModelo[] } {
  const pedidos: PedidoModelo[] = [];
  const f = (async (p: PedidoModelo) => {
    pedidos.push(p);
    const ultima = p.mensagens[p.mensagens.length - 1];
    if (p.ledger.phase === "subagente") {
      if (ultima.role === "user" && !p.mensagens.some((m) => m.role === "tool")) {
        return resp("", [chamada("literature_search", { query: String((ultima as any).content).slice(0, 20) })], p.modelo);
      }
      const chave = String((ultima as any).content).match(/\[E\d+\]/)?.[0] ?? "";
      return resp(`Relatório: achei algo ${chave}.`, [], p.modelo);
    }
    // orquestrador
    if (!p.mensagens.some((m) => m.role === "tool")) {
      return resp("", [chamada("delegar", { tarefas: [
        { titulo: "Histórico", instrucao: "historico CRISPR" },
        { titulo: "Métodos", instrucao: "metodos CRISPR" },
        { titulo: "Ética", instrucao: "etica CRISPR" },
      ] })]);
    }
    return resp("Resumo do artigo com base em [E1] e [E2, E3].\n\n## Introdução\nTexto da introdução bem fundamentado [E1] e uma chave inventada [E99].\n\n## Conclusão\nFecho [E3].");
  }) as ChamarModelo & { pedidos: PedidoModelo[] };
  f.pedidos = pedidos;
  return f;
}

describe("react · um agente com function-calling nativo", () => {
  it("chama ferramenta, observa e conclui", async () => {
    let n = 0;
    const chamar: ChamarModelo = async () => (++n === 1 ? resp("", [chamada("literature_search", { query: "fotossintese" })]) : resp("Resposta final [E1]."));
    const x = execucao(chamar);
    const r = await rodarAgente({ nome: "Claude Opus", modelo: "claude-opus", sistema: "s", pedido: "p", maxPassos: 5, fase: "orquestra", taskId: "t" }, x);
    expect(r.texto).toBe("Resposta final [E1].");
    expect(r.forcado).toBe(false);
    expect(r.chamadasDeFerramenta).toBe(1);
    expect(r.uso.chamadas).toBe(2);
    expect(x.eventos).toContain("ferramenta|literature_search: fotossintese");
  });

  it("no teto de passos, conclui à força: as MESMAS ferramentas, proibidas (o histórico não muda)", async () => {
    const pedidos: PedidoModelo[] = [];
    const chamar: ChamarModelo = async (p) => { pedidos.push(p); return p.proibirFerramentas ? resp("fechei") : resp("", [chamada("literature_search", { query: `q${pedidos.length}` })]); };
    const r = await rodarAgente({ nome: "a", modelo: "claude-sonnet", sistema: "s", pedido: "p", maxPassos: 2, fase: "f", taskId: "t" }, execucao(chamar));
    expect(r.forcado).toBe(true);
    expect(r.texto).toBe("fechei");
    expect(pedidos.at(-1)!.proibirFerramentas).toBe(true);
    expect(pedidos.at(-1)!.ferramentas).toEqual(pedidos[0].ferramentas);
  });

  it("gateway que recusa tool_choice none: a conclusão sai na segunda tentativa, sem a proibição", async () => {
    const pedidos: PedidoModelo[] = [];
    const chamar: ChamarModelo = async (p) => {
      pedidos.push(p);
      if (p.proibirFerramentas) throw new ErroProvedor("requisicao", "gateway 400 tool_choice", 400);
      return pedidos.length <= 2 ? resp("", [chamada("literature_search", { query: `q${pedidos.length}` })]) : resp("fechei assim mesmo");
    };
    const r = await rodarAgente({ nome: "a", modelo: "claude-sonnet", sistema: "s", pedido: "p", maxPassos: 2, fase: "f", taskId: "t" }, execucao(chamar));
    expect(r.texto).toBe("fechei assim mesmo");
    expect(pedidos.at(-1)!.proibirFerramentas).toBeUndefined();
  });

  it("os blocos de pensamento do Claude voltam intactos na mensagem do assistente", async () => {
    const blocos = [{ type: "thinking", thinking: "", signature: "sig-1" }];
    const pedidos: PedidoModelo[] = [];
    const chamar: ChamarModelo = async (p) => {
      pedidos.push({ ...p, mensagens: [...p.mensagens] });
      return pedidos.length === 1 ? { ...resp("", [chamada("literature_search", { query: "x" })]), blocosDePensamento: blocos } : resp("pronto [E1]");
    };
    await rodarAgente({ nome: "a", modelo: "claude-opus", sistema: "s", pedido: "p", maxPassos: 5, fase: "f", taskId: "t" }, execucao(chamar));
    const assistente = pedidos[1].mensagens.find((m) => m.role === "assistant") as any;
    expect(assistente.thinking_blocks).toBe(blocos);
    expect(assistente.tool_calls).toHaveLength(1);
  });

  it("gateway recusou os blocos (semPensamento): o agente para de mandá-los", async () => {
    const blocos = [{ type: "thinking", thinking: "", signature: "sig-1" }];
    const pedidos: PedidoModelo[] = [];
    const chamar: ChamarModelo = async (p) => {
      pedidos.push({ ...p, mensagens: [...p.mensagens] });
      if (pedidos.length === 1) return { ...resp("", [chamada("literature_search", { query: "a" })]), blocosDePensamento: blocos };
      if (pedidos.length === 2) return { ...resp("", [chamada("literature_search", { query: "b" })]), blocosDePensamento: blocos, semPensamento: true };
      return resp("pronto [E1]");
    };
    await rodarAgente({ nome: "a", modelo: "claude-opus", sistema: "s", pedido: "p", maxPassos: 5, fase: "f", taskId: "t" }, execucao(chamar));
    expect(pedidos[1].mensagens.some((m: any) => m.thinking_blocks)).toBe(true);
    expect(pedidos[2].mensagens.some((m: any) => m.thinking_blocks)).toBe(false);
  });

  it("compactar mantém a estrutura e as linhas de evidência das observações antigas", () => {
    const msgs: any[] = [{ role: "system", content: "s" }, { role: "user", content: "u" }];
    for (let i = 1; i <= 6; i++) {
      msgs.push({ role: "assistant", content: null, tool_calls: [{ id: `c${i}`, type: "function", function: { name: "x", arguments: "{}" } }] });
      msgs.push({ role: "tool", tool_call_id: `c${i}`, content: `Resultados:\n[E${i}] claim ${"x".repeat(500)}\nlixo` });
    }
    const c = compactar(msgs, 2);
    expect(c).toHaveLength(msgs.length);
    expect(c[3].content).toMatch(/^\[compactado\] evidências desta consulta:\n\[E1\]/);
    expect(c[3].content).not.toContain("lixo");
    expect(c.at(-1)!.content).toContain("lixo"); // as recentes ficam inteiras
  });

  it("compactar edita o histórico: os blocos de pensamento saem TODOS (um do meio faria a API recusar)", () => {
    const msgs: any[] = [{ role: "system", content: "s" }, { role: "user", content: "u" }];
    for (let i = 1; i <= 4; i++) {
      msgs.push({ role: "assistant", content: null, thinking_blocks: [{ type: "thinking", signature: `s${i}` }], tool_calls: [{ id: `c${i}`, type: "function", function: { name: "x", arguments: "{}" } }] });
      msgs.push({ role: "tool", tool_call_id: `c${i}`, content: `[E${i}] claim` });
    }
    const c = compactar(msgs, 2);
    expect(c.some((m: any) => "thinking_blocks" in m)).toBe(false);
    expect(c.filter((m: any) => m.role === "assistant").every((m: any) => m.tool_calls.length === 1)).toBe(true);
    expect(msgs[2].thinking_blocks).toHaveLength(1); // pura
  });
});

describe("enxame · o runtime da Zaeon", () => {
  it("orquestrador delega, subagentes rodam em paralelo com rodízio de modelos, evidência é compartilhada", async () => {
    const chamar = roteiroDoEnxame();
    const x = execucao(chamar);
    const r = await rodarEnxame(tarefa(), x, { nome: "Misto", orquestrador: "claude-opus", trabalhadores: ["claude-sonnet", "claude-haiku"] });
    expect(r.subagentes).toBe(3);
    expect(r.evidencias.map((e) => e.chave)).toEqual(["E1", "E2", "E3"]);
    const modelosSub = chamar.pedidos.filter((p) => p.ledger.phase === "subagente").map((p) => p.modelo);
    expect(new Set(modelosSub)).toEqual(new Set(["claude-sonnet", "claude-haiku"]));
    // contexto ISOLADO: o subagente não recebe o pedido do aluno como mensagem, só a parte dele
    const sub = chamar.pedidos.find((p) => p.ledger.phase === "subagente")!;
    expect((sub.mensagens[1] as any).content).toMatch(/CRISPR/);
    expect(x.eventos.some((e) => e.startsWith("enxame|Misto criou 3 subagentes"))).toBe(true);
    expect(r.texto).toContain("## Introdução");
  });

  it("respeita o teto de subagentes do plano", () => {
    expect(lerPartes({ tarefas: [{ titulo: "a" }, { titulo: "b" }, { titulo: "c" }] }, 2)).toHaveLength(2);
    expect(lerPartes({ tarefas: "nada" }, 5)).toEqual([]);
  });

  it("emParalelo limita a concorrência e preserva a ordem", async () => {
    let ativos = 0, pico = 0;
    const fns = [30, 10, 20, 5].map((ms, i) => async () => { ativos++; pico = Math.max(pico, ativos); await new Promise((r) => setTimeout(r, ms)); ativos--; return i; });
    expect(await emParalelo(fns, 2)).toEqual([0, 1, 2, 3]);
    expect(pico).toBe(2);
  });
});

describe("verificador · portão de citação", () => {
  const ev: Evidencia[] = [1, 2, 3].map((i) => ({ chave: `E${i}`, claim: `c${i}`, ferramenta: "t", agente: "a", source: { title: `T${i}` } }));

  it("normaliza [E1, E2] e CORTA chave que não existe", () => {
    expect(normalizarCitacoes("x [E1, E2; E3]")).toBe("x [E1][E2][E3]");
    const v = verificarCitacoes("Afirmação [E1] e outra [E99].", ev);
    expect(v.texto).toBe("Afirmação [E1] e outra.");
    expect(v.invalidas).toEqual(["E99"]);
    expect(v.citadas).toEqual(["E1"]);
  });

  it("cobertura conta parágrafos substantivos com fonte", () => {
    const longo = "x".repeat(130);
    expect(verificarCitacoes(`${longo} [E1]\n\n${longo}`, ev).cobertura).toBe(0.5);
  });

  it("verificador global: aprovado não revisa; reprovado revisa uma vez; fora do ar não derruba", async () => {
    const x = execucao(async () => resp('{"aprovado": true, "problemas": []}'));
    expect((await revisarGlobal("t [E1]", ev, x, { modelo: "claude-haiku", taskId: "t", objetivo: "o" })).revisou).toBe(false);

    let n = 0;
    const x2 = execucao(async () => (++n === 1 ? resp('{"aprovado": false, "problemas": ["sem fonte no 2º parágrafo"]}') : resp("texto revisado e completo [E2] [E50]")));
    const g = await revisarGlobal("texto original curto [E1]", ev, x2, { modelo: "claude-haiku", taskId: "t", objetivo: "o" });
    expect(g.revisou).toBe(true);
    expect(g.veredito.invalidas).toEqual(["E50"]);

    const x3 = execucao(async () => { throw new Error("503"); });
    const g3 = await revisarGlobal("t [E1]", ev, x3, { modelo: "claude-haiku", taskId: "t", objetivo: "o" });
    expect(g3.aprovado).toBe(true);
    expect(g3.problemas[0]).toMatch(/indisponível/);
  });
});

describe("formatar · a resposta no formato da casa", () => {
  const ev: Evidencia[] = [
    { chave: "E1", claim: "c1", ferramenta: "literature_search", agente: "a", source: { title: "Paper Um", url: "https://doi.org/1", year: 2024, authors: "Silva, Ana" } },
    { chave: "E2", claim: "c2", ferramenta: "web_search", agente: "b", source: { title: "Site Dois", url: "https://x.org" } },
  ];
  it("renumera pela ordem de aparição", () => {
    expect(renumerar("b [E2] a [E1] b de novo [E2]", ev)).toMatchObject({ texto: "b [1] a [2] b de novo [1]" });
  });
  it("separa resumo e seções", () => {
    expect(separarSecoes("resumo\n\n## A\ncorpo a\n## B\ncorpo b")).toEqual({ resumo: "resumo", secoes: [{ title: "A", body: "corpo a" }, { title: "B", body: "corpo b" }] });
  });
  it("criar_trabalho vira work com seções + Referências ABNT, e provenance aponta o motor", () => {
    const a = paraStructuredAnswer("Resumo [E1].\n\n## Introdução\nTexto [E2].", ev, tarefa(), { motor: "claude-enxame", modelos: ["claude-sonnet"] });
    expect(a.nucleo).toBe("Resumo [1].");
    expect(a.work?.sections.map((s) => s.title)).toEqual(["Introdução", "Referências"]);
    expect(a.work?.sections[1].body).toContain("Paper Um");
    expect(a.referencias).toHaveLength(2);
    expect(a.provenance).toMatchObject({ by: "claude-enxame", traceId: "b".repeat(24), model: "claude-sonnet" });
  });
  it("explicação vira nucleo + desenvolvimento", () => {
    const a = paraStructuredAnswer("Direto [E1].\n\n## Mais\nDetalhe.", ev, tarefa({ intent: "explicar_conceito" }), { motor: "m", modelos: [] });
    expect(a.nucleo).toBe("Direto [1].");
    expect(a.desenvolvimento).toContain("## Mais");
    expect(a.work).toBeUndefined();
  });
});

describe("roteador · plano × formato da tarefa", () => {
  const envTodos = { GATEWAY_URL: "http://gw:4000", GATEWAY_MASTER_KEY: "k", ORQ_AUTOMATICO: "1" };
  const base = { plano: "max" as const, intent: "criar_trabalho" as const, mode: "research" as const, emSegundoPlano: true, trabalhoGeradoNoCliente: false };

  it("flag", () => {
    expect(modoOrquestra({})).toBe("off");
    expect(modoOrquestra({ ORQUESTRA: "sombra" })).toBe("sombra");
    expect(modoOrquestra({ ORQUESTRA: "on" })).toBe("on");
  });
  it("MAX + trabalho → enxame (a Equipe de pesquisa primeiro), 12 subagentes, verificador global", () => {
    expect(decidir(base, envTodos, [...MOTORES_NATIVOS])).toMatchObject({ motor: "claude-enxame", formato: "enxame", maxSubagentes: 12, verificadorGlobal: true });
  });
  it("PRO + trabalho → equipe pequena; PRO + revisar → profundo", () => {
    expect(decidir({ ...base, plano: "pro" }, envTodos, [...MOTORES_NATIVOS])).toMatchObject({ formato: "enxame", maxSubagentes: 4, verificadorGlobal: false });
    expect(decidir({ ...base, plano: "pro", intent: "revisar" }, envTodos, [...MOTORES_NATIVOS])).toMatchObject({ motor: "claude-profundo" });
  });
  it("free/plus, conversa, inline e trabalho gerado no cliente ficam com a Aura", () => {
    expect(decidir({ ...base, plano: "plus" }, envTodos, [...MOTORES_NATIVOS]).motor).toBe("aura");
    expect(decidir({ ...base, intent: "duvida_rapida" }, envTodos, [...MOTORES_NATIVOS]).motor).toBe("aura");
    expect(decidir({ ...base, emSegundoPlano: false }, envTodos, [...MOTORES_NATIVOS]).motor).toBe("aura");
    expect(decidir({ ...base, trabalhoGeradoNoCliente: true }, envTodos, [...MOTORES_NATIVOS]).motor).toBe("aura");
    expect(decidir({ ...base, intent: "explicar_conceito", plano: "pro" }, envTodos, [...MOTORES_NATIVOS]).motor).toBe("aura");
  });
  it("sem motor de enxame, tarefa ampla ganha um agente profundo; sem gateway (ou só com chave de laboratório de fora), Aura", () => {
    const semEnxame = MOTORES_NATIVOS.filter((m) => m.formato !== "enxame");
    expect(decidir(base, envTodos, semEnxame)).toMatchObject({ motor: "claude-profundo", formato: "profundo" });
    expect(decidir(base, { ORQ_AUTOMATICO: "1" }, [...MOTORES_NATIVOS]).motor).toBe("aura");
    expect(decidir(base, { ORQ_AUTOMATICO: "1", DEEPSEEK_API_KEY: "a", MOONSHOT_API_KEY: "b", OPENROUTER_API_KEY: "c", HF_TOKEN: "d" }, [...MOTORES_NATIVOS]).motor).toBe("aura");
  });
  it("sem ORQ_AUTOMATICO, com o gateway e tudo, o roteador NÃO manda sozinho — só o agente escolhido na Loja", () => {
    const { ORQ_AUTOMATICO: _a, ...semAuto } = envTodos;
    expect(decidir(base, semAuto, [...MOTORES_NATIVOS])).toMatchObject({ motor: "aura", motivo: expect.stringMatching(/automático desligado/) });
    expect(decidir({ ...base, pedido: "claude-enxame" }, semAuto, [...MOTORES_NATIVOS]).motor).toBe("claude-enxame");
  });
  it("ORQ_SORTEIO testa o mercado: sorteia entre os disponíveis do formato", () => {
    const env = { ...envTodos, ORQ_SORTEIO: "1" };
    expect(escolherMotor("enxame", env, [...MOTORES_NATIVOS], () => 0.99)?.id).toBe("enxame-misto");
    expect(escolherMotor("enxame", env, [...MOTORES_NATIVOS], () => 0)?.id).toBe("claude-enxame");
  });
  it("os cinco motores são Claude: enxame misto = Opus orquestrando Sonnet e Haiku; sem gateway, nenhum", () => {
    expect(MOTORES_NATIVOS.map((m) => m.id)).toEqual(["claude-profundo", "claude-folego", "claude-agil", "claude-enxame", "enxame-misto"]);
    expect(MOTORES_NATIVOS.every((m) => m.origem === "anthropic" || m.origem === "zaeon")).toBe(true);
    expect(MOTORES_NATIVOS.every((m) => m.disponivel(envTodos))).toBe(true);
    expect(MOTORES_NATIVOS.some((m) => m.disponivel({ MOONSHOT_API_KEY: "b", OPENROUTER_API_KEY: "c" }))).toBe(false);
    expect(orquestradorMisto(envTodos)).toBe("claude-opus");
    expect(trabalhadoresMistos(envTodos)).toEqual(["claude-sonnet", "claude-haiku"]);
    // nome de laboratório antigo no env é ignorado; com um só trabalhador válido o misto não roda
    expect(trabalhadoresMistos({ ...envTodos, ORQ_TRABALHADORES_MISTOS: "kimi-k2.6,claude-haiku,qwen" })).toEqual(["claude-haiku"]);
    expect(enxameMisto.disponivel({ ...envTodos, ORQ_TRABALHADORES_MISTOS: "kimi-k2.6,claude-haiku" })).toBe(false);
    expect(claudeEnxame.disponivel(envTodos)).toBe(true);
  });
  it("plano real da conta: pago vencido cai pra free", () => {
    expect(planoDe({ plan: "max", plusUntil: new Date(Date.now() + 864e5) })).toBe("max");
    expect(planoDe({ plan: "max", plusUntil: new Date(Date.now() - 864e5) })).toBe("free");
    expect(planoDe(null)).toBe("free");
  });
});

describe("motor HTTP · serviço Python que fala o contrato", () => {
  it("lê os motores do env", () => {
    expect(motoresHttpDoEnv({ RESEARCH_ENGINE_URL: "http://re:8002", ORQ_MOTORES_HTTP: "zaeon-sugestao:unico:zaeon,storm:profundo" }))
      .toMatchObject([{ id: "http:zaeon-sugestao", formato: "unico", origem: "zaeon" }, { id: "http:storm", formato: "profundo", origem: "outro" }]);
    expect(motoresHttpDoEnv({ ORQ_MOTORES_HTTP: "x" })).toEqual([]);
  });
  it("junta evidência antes, manda no contrato e remapeia chave nova", async () => {
    const fetchImpl = vi.fn(async (_u: string, init: any) => {
      const corpo = JSON.parse(init.body);
      expect(corpo.evidencias[0].chave).toBe("E1");
      return new Response(JSON.stringify({
        motor: "zaeon-sugestao", texto: "Sugestão [E1] e [E7].", modelos: ["gemini-3.5-flash"], passos: 1, degradado: false,
        uso: { prompt_tokens: 10, completion_tokens: 5, chamadas: 1 },
        evidencias: [...corpo.evidencias, { chave: "E7", claim: "novo", source: { title: "Novo", url: "https://n" } }],
      }), { status: 200 });
    });
    const m = motorHttp({ id: "http:zaeon-sugestao", nome: "zaeon-sugestao", origem: "zaeon", formato: "unico", url: "http://re:8002" }, fetchImpl as any);
    const r = await m.rodar(tarefa(), execucao(async () => resp("")));
    expect(r.texto).toBe("Sugestão [E1] e [E2].");
    expect(r.evidencias.map((e) => e.chave)).toEqual(["E1", "E2"]);
  });
});

describe("orquestrador · a Zaeon decide quem trabalha", () => {
  const aura = { answer: { nucleo: "da Aura" }, state: { intent: "criar_trabalho", kind: "artigo", mode: "research", artifacts: [], degraded: false } };
  const classify = vi.fn(async () => ({ intent: "criar_trabalho" as const, mode: "research" as const, academicMode: "enforced" as any, kind: "artigo" as const }));
  const deps: any = { classify };
  const entrada = (extra: Record<string, unknown> = {}) => ({
    objetivo: "Escreva um artigo sobre CRISPR", hctx: { plan: "free", execMode: "auto" } as any, deps, userId: "u".repeat(24),
    emSegundoPlano: true, trabalhoGeradoNoCliente: false, history: [], ledger: { agentKey: "aura", surface: "estudos" as const },
    narrar: vi.fn(), plano: "max" as const, trilha: trilhaFalsa(), ...extra,
  });
  beforeEach(() => { runTrajectoryTraced.mockReset().mockResolvedValue(aura); classify.mockClear(); });

  it("ORQUESTRA off: o caminho de antes, byte a byte (nem classifica)", async () => {
    const r = await orquestrarTurno(entrada({ env: {} }));
    expect(r.answer.nucleo).toBe("da Aura");
    expect(runTrajectoryTraced).toHaveBeenCalledTimes(1);
    expect(classify).not.toHaveBeenCalled();
  });

  it("sombra: decide e loga, mas a Aura responde — e o classify é reaproveitado", async () => {
    await orquestrarTurno(entrada({ env: { ORQUESTRA: "sombra", GATEWAY_URL: "http://gw:4000", GATEWAY_MASTER_KEY: "k" } }));
    expect(runTrajectoryTraced).toHaveBeenCalledTimes(1);
    const depsUsadas = runTrajectoryTraced.mock.calls[0][2];
    await depsUsadas.classify("x", {});
    expect(classify).toHaveBeenCalledTimes(1); // memo: a trajetória não paga o classify de novo
  });

  it("on + MAX + trabalho: o enxame entrega no formato da casa, com citação conferida", async () => {
    const narrar = vi.fn();
    const r = await orquestrarTurno(entrada({
      env: { ORQUESTRA: "on", ORQ_AUTOMATICO: "1", GATEWAY_URL: "http://gw:4000", GATEWAY_MASTER_KEY: "k", ORQ_VERIFICADOR: "0" },
      chamar: roteiroDoEnxame(), caixa: caixaFalsa(), narrar,
    }));
    expect(runTrajectoryTraced).not.toHaveBeenCalled();
    expect(r.relatorio).toMatchObject({ motor: "claude-enxame", subagentes: 3, evidencias: 3, invalidas: 1 });
    expect(r.answer.work?.sections.map((s) => s.title)).toEqual(["Introdução", "Conclusão", "Referências"]);
    expect(JSON.stringify(r.answer)).not.toContain("E99");
    expect(r.servidoPor).toMatch(/Equipe de pesquisa \+ 3 subagentes/);
    expect(r.state.degraded).toBe(false);
    const progresso = narrar.mock.calls.map((c) => String(c[0])).join("");
    expect(progresso).toContain("assumiu este pedido");
    expect(progresso).toContain("criou 3 subagentes");
  });

  it("a trilha registra início, eventos com tempo e o fim com evidências e texto [E#]", async () => {
    const trilha = trilhaFalsa();
    await orquestrarTurno(entrada({ env: { ORQUESTRA: "on", ORQ_AUTOMATICO: "1", GATEWAY_URL: "http://gw:4000", GATEWAY_MASTER_KEY: "k", ORQ_VERIFICADOR: "0" }, chamar: roteiroDoEnxame(), caixa: caixaFalsa(), trilha, origem: "arena", tarefaId: "c".repeat(24) }));
    expect(trilha.inicios[0]).toMatchObject({ id: "c".repeat(24), origem: "arena", motor: "claude-enxame", intent: "criar_trabalho", plano: "max" });
    expect(trilha.eventos().some((e) => e.fase === "subagente" && e.agente?.startsWith("subagente"))).toBe(true);
    expect(trilha.fins[0].status).toBe("concluida");
    expect(trilha.fins[0].texto).toContain("[E1]");
    expect(trilha.fins[0].evidencias).toHaveLength(3);
    expect(trilha.fins[0].relatorio).toMatchObject({ subagentes: 3, invalidas: 1 });
  });

  it("motor que falha: a Aura assume, com aviso no progresso — e a trilha grava fallback", async () => {
    const narrar = vi.fn();
    const trilha = trilhaFalsa();
    const r = await orquestrarTurno(entrada({ env: { ORQUESTRA: "on", ORQ_AUTOMATICO: "1", GATEWAY_URL: "http://gw:4000", GATEWAY_MASTER_KEY: "k" }, chamar: async () => { throw new Error("503 geral"); }, caixa: caixaFalsa(), narrar, trilha }));
    expect(r.answer.nucleo).toBe("da Aura");
    expect(trilha.fins[0]).toMatchObject({ status: "fallback", erro: "503 geral" });
    expect(narrar.mock.calls.map((c) => String(c[0])).join("")).toContain("não concluiu — a Aura assume");
  });

  it("aluno cancelou: não chama a Aura de consolação", async () => {
    const ctrl = new AbortController();
    ctrl.abort(new Error("saiu"));
    await expect(orquestrarTurno(entrada({ env: { ORQUESTRA: "on", ORQ_AUTOMATICO: "1", GATEWAY_URL: "http://gw:4000", GATEWAY_MASTER_KEY: "k" }, chamar: async (p: PedidoModelo) => { throw p.prazo.signal.reason; }, caixa: caixaFalsa(), signal: ctrl.signal }))).rejects.toBeTruthy();
    expect(runTrajectoryTraced).not.toHaveBeenCalled();
  });

  it("orquestra lotada (ORQ_MAX_SIMULTANEAS): a Aura responde em vez de parar a fila do chat", async () => {
    let soltar!: () => void;
    const segura = new Promise<void>((r) => { soltar = r; });
    const lento: ChamarModelo = async () => { await segura; return resp("feito [E1]"); };
    const env = { ORQUESTRA: "on", ORQ_AUTOMATICO: "1", GATEWAY_URL: "http://gw:4000", GATEWAY_MASTER_KEY: "k", ORQ_MAX_SIMULTANEAS: "1" };
    const primeiro = orquestrarTurno(entrada({ env, chamar: lento, caixa: caixaFalsa(), motorPedido: "claude-profundo" }));
    await new Promise((r) => setTimeout(r, 5));
    const segundo = await orquestrarTurno(entrada({ env, chamar: lento, caixa: caixaFalsa() }));
    expect(segundo.answer.nucleo).toBe("da Aura");
    soltar();
    expect((await primeiro).relatorio?.motor).toBe("claude-profundo");
  });

  it("agente plugado na Loja: PRO pedindo o Pesquisador profundo pra explicar um conceito — o motor dele trabalha", async () => {
    classify.mockImplementationOnce(async () => ({ intent: "explicar_conceito" as any, mode: "elaborated" as any, academicMode: "flexible" as any, kind: undefined as any }));
    let n = 0;
    const chamar: ChamarModelo = async (p) => (++n === 1 ? resp("", [chamada("literature_search", { query: "fotossintese" })], p.modelo) : resp("Explicação com fonte [E1].", [], p.modelo));
    const r = await orquestrarTurno(entrada({ env: { ORQUESTRA: "on", ORQ_AUTOMATICO: "1", GATEWAY_URL: "http://gw:4000", GATEWAY_MASTER_KEY: "k" }, plano: "pro", motorPedido: "claude-profundo", chamar, caixa: caixaFalsa() }));
    expect(r.relatorio).toMatchObject({ motor: "claude-profundo" });
    expect(r.relatorio?.decisao.motivo).toMatch(/escolhido pelo aluno/);
    expect(runTrajectoryTraced).not.toHaveBeenCalled();
  });

  it("plano free nem classifica: direto pra Aura", async () => {
    await orquestrarTurno(entrada({ env: { ORQUESTRA: "on", ORQ_AUTOMATICO: "1", GATEWAY_URL: "http://gw:4000", GATEWAY_MASTER_KEY: "k" }, plano: "free" }));
    expect(classify).not.toHaveBeenCalled();
    expect(runTrajectoryTraced).toHaveBeenCalledTimes(1);
  });
});

describe("trilha · gravação best-effort", () => {
  it("cria rodando, atualiza no fim; banco fora não lança; userId inválido vira null", async () => {
    const create = vi.fn(async () => ({})), update = vi.fn(async () => ({}));
    let t = 1_000;
    const tr = criarTrilha({ db: { orquestraTarefa: { create, update } } as any, env: {}, agora: () => t });
    tr.iniciar({ id: "d".repeat(24), origem: "chat", motor: "m", nomeMotor: "M", formato: "profundo", intent: "revisar", plano: "pro", objetivo: "o", userId: "anon", decisao: {} as any });
    t = 1_250;
    tr.evento("ferramenta", "web_search: x", "M");
    await tr.concluir({ status: "concluida", texto: "ok [E1]" });
    expect((create.mock.calls[0] as any)[0].data).toMatchObject({ status: "rodando", userId: null });
    expect((update.mock.calls[0] as any)[0].data).toMatchObject({ status: "concluida", texto: "ok [E1]", eventos: [{ t: 250, fase: "ferramenta", rotulo: "web_search: x", agente: "M" }] });

    const quebrado = criarTrilha({ db: { orquestraTarefa: { create: async () => { throw new Error("mongo fora"); }, update: async () => { throw new Error("mongo fora"); } } } as any, env: {} });
    quebrado.iniciar({ id: "e".repeat(24), origem: "chat", motor: "m", nomeMotor: "M", formato: "unico", intent: "x", plano: "max", objetivo: "o", userId: null, decisao: {} as any });
    await expect(quebrado.concluir({ status: "falhou" })).resolves.toBeUndefined();
  });
});

describe("datasets · as bases da casa pros motores de fora", () => {
  it("base_conhecimento busca com as áreas do turno e vira evidência; sem aluno usa o dono neutro", async () => {
    const buscar = vi.fn(async () => ({ status: "ok" as const, trechos: [
      { trechoId: "t1", documentoId: "d1", titulo: "Fotossíntese", texto: "A fotossíntese converte luz em energia química.", paginaIni: 0, paginaFim: 0, score: 1, similaridade: 0.8, porTexto: false, publico: true },
      { trechoId: "t2", documentoId: "d2", titulo: "Apostila da turma", texto: "Clorofila absorve luz azul e vermelha.", paginaIni: 4, paginaFim: 5, score: 1, similaridade: 0.7, porTexto: true },
    ] }));
    const def = baseConhecimentoDef({ userId: null, areas: ["area:biologia", "area:geral"] }, buscar as any);
    const r = await def.run({ query: "o que é fotossíntese" }, {} as any);
    expect(buscar).toHaveBeenCalledWith({ userId: DONO_NEUTRO, pergunta: "o que é fotossíntese", areas: ["area:biologia", "area:geral"] });
    expect(r.findings?.map((f) => f.source?.title)).toEqual(["Fotossíntese", "Apostila da turma (p. 4–5)"]);
    expect(r.findings?.[0].confidence).toBe("alta");
  });

  it("base indisponível vira falha (o laço contorna); vazia vira 'nada útil'", async () => {
    const off = baseConhecimentoDef({ userId: "u", areas: [] }, (async () => ({ status: "indisponivel", trechos: [] })) as any);
    expect(await off.run({ query: "x" }, {} as any)).toMatchObject({ ok: false, code: "skill_offline" });
    const caixa = criarCaixa({ plan: "free", execMode: "auto" } as any, { ferramentasDoTurno: () => [], extras: [baseConhecimentoDef({ userId: "u", areas: [] }, (async () => ({ status: "sem_trecho", trechos: [] })) as any)] });
    expect(caixa.visiveis().map((v) => v.name)).toEqual(["base_conhecimento"]);
    expect(await caixa.executar("base_conhecimento", { query: "x" }, "a", criarPrazo(5_000))).toMatch(/não encontrou nada/);
  });

  it("catálogo: todas as áreas + turma + pessoal, com contagem do Postgres (nada do Hugging Face)", async () => {
    const db = { query: vi.fn(async (sql: string) => ({ rowCount: 1, rows: sql.includes("rag_documentos") ? [{ area: "area:medicina", n: "12" }] : [{ area: "area:medicina", n: "340" }] })) };
    const contagem = await contarPorArea(db as any);
    const cat = catalogoDeDatasets(contagem, { RAG_PG_URL: "postgres://x", HF_DATASETS_TOKEN: "t", HF_DATASETS_ORG: "nk" }); // sobra no ambiente não muda nada
    expect(cat.find((d) => d.id === "rag:area:medicina")).toMatchObject({ documentos: 12, trechos: 340, conectado: true });
    expect(cat.find((d) => d.id === "rag:area:fisica")).toMatchObject({ trechos: 0, conectado: false });
    expect(cat.some((d) => d.id.startsWith("hf:"))).toBe(false);
    expect(await contarPorArea({ query: async () => { throw new Error("pg fora"); } } as any)).toBeNull();
    expect(catalogoDeDatasets(null, {}).find((d) => d.id === "rag:area:geral")).toMatchObject({ documentos: null, conectado: false });
  });
});

describe("enxame · ferramentas por subagente", () => {
  const toolLer: ToolDef = { ...toolBusca, name: "ler_pagina", schema: { ...toolBusca.schema, name: "ler_pagina", description: "lê uma página" } };
  const caixaDupla = () => criarCaixa({ plan: "free", execMode: "auto" } as any, { ferramentasDoTurno: () => [toolBusca, toolLer], executarTool: async () => ({ ok: true, provenance: {}, findings: [] }) });

  it("a parte fica com o que foi pedido, cortado pelo teto e pela caixa; pedido vazio ou inválido não tranca", () => {
    const caixa = ["literature_search", "ler_pagina", "calcular"];
    expect(ferramentasDaParte(["ler_pagina"], undefined, caixa)).toEqual(["ler_pagina"]);
    expect(ferramentasDaParte(["calcular", "ler_pagina"], ["literature_search", "ler_pagina"], caixa)).toEqual(["ler_pagina"]);
    expect(ferramentasDaParte(undefined, ["calcular"], caixa)).toEqual(["calcular"]);
    expect(ferramentasDaParte(["nao_existe"], undefined, caixa)).toEqual(caixa); expect(ferramentasDaParte([], ["fora_da_caixa"], caixa)).toEqual([]);
  });

  it("lerPartes guarda a lista de ferramentas de cada parte, só quando veio", () => {
    expect(lerPartes({ tarefas: [{ titulo: "a", instrucao: "i", ferramentas: ["ler_pagina", 3, " "] }, { titulo: "b", instrucao: "j" }] }, 5))
      .toEqual([{ titulo: "a", instrucao: "i", ferramentas: ["ler_pagina"] }, { titulo: "b", instrucao: "j" }]);
  });

  it("um agente restrito não vê as outras ferramentas e, se pedir uma pelo nome, a chamada é recusada sem rodar", async () => {
    const pedidos: PedidoModelo[] = []; let n = 0;
    const executarTool = vi.fn(async () => ({ ok: true, provenance: {}, findings: [] }));
    const caixa = criarCaixa({ plan: "free", execMode: "auto" } as any, { ferramentasDoTurno: () => [toolBusca, toolLer], executarTool });
    const chamar = (async (p: PedidoModelo) => { pedidos.push(p); return n++ === 0 ? resp("", [chamada("literature_search", { query: "x" })]) : resp("fim"); }) as ChamarModelo;
    const r = await rodarAgente({ nome: "a", modelo: "claude-haiku", sistema: "s", pedido: "p", maxPassos: 3, fase: "subagente", taskId: "t", soFerramentas: ["ler_pagina"] }, execucao(chamar, { caixa }));
    expect(pedidos[0].ferramentas!.map((f) => f.name)).toEqual(["ler_pagina"]);
    expect(executarTool).not.toHaveBeenCalled(); expect(r.texto).toBe("fim");
    expect((pedidos[1].mensagens.at(-1) as any).content).toContain("não está liberada para você");
  });

  it("no enxame, a parte que o orquestrador limitou roda só com aquelas ferramentas; a outra, com todas; o teto vale para as duas", async () => {
    const roteiro = (partes: unknown[]) => {
      const pedidos: PedidoModelo[] = [];
      const f = (async (p: PedidoModelo) => {
        pedidos.push(p);
        if (p.ledger.phase === "subagente") return resp("relatório", [], p.modelo);
        return p.mensagens.some((m) => m.role === "tool") ? resp("síntese") : resp("", [chamada("delegar", { tarefas: partes })]);
      }) as ChamarModelo & { pedidos: PedidoModelo[] };
      f.pedidos = pedidos; return f;
    };
    const partes = [{ titulo: "Ler", instrucao: "leia a fonte", ferramentas: ["ler_pagina"] }, { titulo: "Buscar", instrucao: "busque artigos" }];
    const nomes = (c: { pedidos: PedidoModelo[] }, trecho: string) => c.pedidos.find((p) => p.ledger.phase === "subagente" && String((p.mensagens[1] as any).content).includes(trecho))!.ferramentas!.map((f) => f.name);
    const livre = roteiro(partes);
    await rodarEnxame(tarefa(), execucao(livre, { caixa: caixaDupla() }), { nome: "E", orquestrador: "claude-opus", trabalhadores: ["claude-haiku"] });
    expect(nomes(livre, "leia a fonte")).toEqual(["ler_pagina"]); expect(nomes(livre, "busque artigos")).toEqual(["literature_search", "ler_pagina"]);
    expect(JSON.stringify(livre.pedidos[0].ferramentas!.find((f) => f.name === "delegar"))).toContain("Disponíveis: literature_search, ler_pagina");
    const comTeto = roteiro(partes);
    await rodarEnxame(tarefa(), execucao(comTeto, { caixa: caixaDupla() }), { nome: "E", orquestrador: "claude-opus", trabalhadores: ["claude-haiku"], ferramentasDoSubagente: ["literature_search"] });
    expect(nomes(comTeto, "leia a fonte")).toEqual(["literature_search"]); expect(nomes(comTeto, "busque artigos")).toEqual(["literature_search"]);
  });
});

describe("provedores · tudo local", () => {
  it("com LLM_SO_LOCAL=1 os três modelos da pesquisa apontam para o modelo local, mesmo com ORQ_MODELO_* definido", async () => {
    const { MODELOS } = await import("@/lib/orquestra/provedores");
    const env = { LLM_SO_LOCAL: "1", ORQ_MODELO_OPUS: "claude-opus-especial" };
    expect(Object.values(MODELOS).map((m) => m.rotas[0].modelo(env))).toEqual(["zaeon-local-lfm2", "zaeon-local-lfm2", "zaeon-local-lfm2"]);
    expect(MODELOS["claude-opus"].rotas[0].modelo({ ORQ_MODELO_OPUS: "claude-opus-especial" })).toBe("claude-opus-especial");
  });
});

describe("críticos em paralelo e revisão só por remendos", () => {
  const ev: Evidencia[] = [1, 2].map((i) => ({ chave: `E${i}`, claim: `c${i}`, ferramenta: "t", agente: "a", source: { title: `T${i}` } }));
  const TEXTO = "A fotossíntese ocorre nos cloroplastos [E1]. O ciclo de Calvin foi descrito em 1850 pela equipe de Calvin. A conclusão segue das evidências [E2].";

  it("puro: junta os problemas das lentes sem repetir, e só aplica troca cujo trecho aparece uma única vez", async () => {
    const { LENTES, aplicarRemendos, juntarProblemas, lentesPara, lerRemendos } = await import("@/lib/orquestra/criticos");
    expect(lentesPara(0)).toHaveLength(1); expect(lentesPara(99)).toHaveLength(3);
    const j = juntarProblemas([{ lente: LENTES[0], problemas: ["Data sem fonte.", "outro de lastro", "mais um"] }, { lente: LENTES[1], problemas: ["data sem fonte", "contradição no 2º"] }], 3);
    expect(j).toEqual(["[lastro] Data sem fonte.", "[lastro] outro de lastro", "[coerência] contradição no 2º"]);
    expect(lerRemendos({ trocas: [{ de: "curto", para: "x" }, { de: "trecho igual ao novo", para: "trecho igual ao novo" }, { de: "foi descrito em 1850", para: "foi descrito nos anos 1950" }] })).toHaveLength(1);
    expect(lerRemendos("texto solto")).toEqual([]);
    const r = aplicarRemendos("aa bb cc dd ee ff gg aa bb cc dd hh", [{ de: "aa bb cc dd", para: "X" }, { de: "ee ff gg", para: "E F G" }, { de: "não existe aqui", para: "Y" }]);
    expect(r).toEqual({ texto: "aa bb cc dd E F G aa bb cc dd hh", aplicados: 1, recusados: 2 });
    expect(aplicarRemendos("um texto razoavelmente longo para o teste", [{ de: "um texto razoavelmente longo para o", para: "" }]).aplicados).toBe(0);
  });

  it("três críticos rodam em paralelo; todos aprovam = aprovado sem revisão; um que cai não derruba", async () => {
    const sistemas: string[] = [];
    const x = execucao(async (p) => { const s = String(p.mensagens[0].content); sistemas.push(s); if (/coerência interna/.test(s)) throw new Error("503"); return resp('{"aprovado": true, "problemas": []}'); });
    const g = await revisarGlobal(TEXTO, ev, x, { modelo: "claude-haiku", taskId: "t", objetivo: "o", criticos: 3, remendos: true });
    expect(sistemas).toHaveLength(3); expect(new Set(sistemas).size).toBe(3);
    expect(g).toMatchObject({ aprovado: true, revisou: false, problemas: [] }); expect(g.uso.chamadas).toBe(2);
    const fora = execucao(async () => { throw new Error("503"); });
    const g2 = await revisarGlobal(TEXTO, ev, fora, { modelo: "claude-haiku", taskId: "t", objetivo: "o", criticos: 3 });
    expect(g2.aprovado).toBe(true); expect(g2.problemas[0]).toMatch(/indisponível/);
  });

  it("reprovado: o editor devolve só trocas e o resto do texto fica idêntico; troca que não casa não revisa", async () => {
    const critico = (p: { mensagens: { content: unknown }[] }) => /críticos de qualidade/.test(String(p.mensagens[0].content));
    const x = execucao(async (p) => critico(p)
      ? resp(/lastro/.test(String(p.mensagens[0].content)) ? '{"aprovado": false, "problemas": ["“descrito em 1850” não tem fonte e a data está errada"]}' : '{"aprovado": true, "problemas": []}')
      : resp('{"trocas": [{"de": "foi descrito em 1850 pela equipe de Calvin", "para": "foi descrito pela equipe de Calvin [E2]"}]}'));
    const g = await revisarGlobal(TEXTO, ev, x, { modelo: "claude-haiku", taskId: "t", objetivo: "o", criticos: 3, remendos: true });
    expect(g.revisou).toBe(true); expect(g.aprovado).toBe(false); expect(g.problemas[0]).toMatch(/^\[lastro\]/);
    expect(g.veredito.texto).toBe(TEXTO.replace("foi descrito em 1850 pela equipe de Calvin", "foi descrito pela equipe de Calvin [E2]"));

    const ruim = execucao(async (p) => critico(p) ? resp('{"aprovado": false, "problemas": ["algo errado no texto"]}') : resp('{"trocas": [{"de": "um trecho que não está no texto", "para": "x"}]}'));
    const g2 = await revisarGlobal(TEXTO, ev, ruim, { modelo: "claude-haiku", taskId: "t", objetivo: "o", criticos: 2, remendos: true });
    expect(g2.revisou).toBe(false); expect(g2.veredito.texto).toBe(TEXTO);
  });
});
