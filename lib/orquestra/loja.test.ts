import { describe, it, expect, vi } from "vitest";
import { AGENTES_ORQUESTRA, motorDoAgenteChat, planoMinimoDoMotor, ehAgenteOrquestra } from "@/lib/orquestra/catalogo";
import { estadoNaLoja } from "@/lib/orquestra/loja";
import { decidir } from "@/lib/orquestra/roteador";
import { MOTORES_NATIVOS } from "@/lib/orquestra/motores";
import { agentesDisponiveis, agenteValido, AGENTES_CHAT } from "@/lib/agents/chatAgentes";
import { agenteDoChat } from "@/lib/agents/agenteEscolhido";
import { personaDoAgente } from "@/lib/research/zaeonEventos";

const CHAVES = { GATEWAY_URL: "http://gw:4000", GATEWAY_MASTER_KEY: "k" };
const motores = [...MOTORES_NATIVOS];

describe("catálogo · todo agente da Loja é um motor que existe", () => {
  it("cada id aponta pra um motor nativo e tem plano mínimo", () => {
    for (const a of AGENTES_ORQUESTRA) {
      expect(motores.some((m) => m.id === a.motor), a.id).toBe(true);
      expect(planoMinimoDoMotor(a.motor)).toBe(a.minPlan);
    }
  });
  it("id do seletor → motor (tolera caixa/espaço); agente comum → null", () => {
    expect(motorDoAgenteChat(" ORQ-KIMI ")).toBe("claude-enxame");
    expect(motorDoAgenteChat("aura")).toBeNull();
    expect(motorDoAgenteChat(undefined)).toBeNull();
  });
});

describe("loja · o estado do cartão pra este aluno", () => {
  it("pausado > aguardando o servidor de modelos > exige plano > liberado", () => {
    const pausado = estadoNaLoja("max", "off", motores, CHAVES);
    expect(new Set(pausado.map((a) => a.estado))).toEqual(new Set(["pausado"]));
    const semChave = estadoNaLoja("max", "on", motores, {});
    expect(semChave.find((a) => a.id === "orq-deepseek")).toMatchObject({ estado: "aguardando_chave" });
    expect(semChave.find((a) => a.id === "orq-deepseek")!.aviso).not.toMatch(/API_KEY|GATEWAY/); // nunca expõe nome de env
    const free = estadoNaLoja("free", "on", motores, CHAVES);
    expect(free.find((a) => a.id === "orq-kimi")).toMatchObject({ estado: "exige_plano" });
    const pro = estadoNaLoja("pro", "on", motores, CHAVES);
    expect(pro.every((a) => a.estado === "liberado")).toBe(true);
  });
});

describe("roteador · o agente que o aluno plugou", () => {
  const base = { plano: "pro" as const, intent: "pesquisar_fontes" as const, mode: "research" as const, emSegundoPlano: true, trabalhoGeradoNoCliente: false };
  it("PRO pedindo o Pesquisador de fôlego pra uma revisão (que sem pedido também seria profundo, mas aqui é ESTE motor)", () => {
    expect(decidir({ ...base, intent: "revisar", pedido: "claude-folego" }, CHAVES, motores)).toMatchObject({ motor: "claude-folego", formato: "profundo" });
  });
  it("pedido vale também pra explicar conceito (que sem pedido ficaria com a Aura no PRO)", () => {
    expect(decidir({ ...base, intent: "explicar_conceito", pedido: "claude-profundo" }, CHAVES, motores).motor).toBe("claude-profundo");
  });
  it("enxame pedido por PRO: até 4 subagentes; por MAX: até 12", () => {
    expect(decidir({ ...base, pedido: "claude-enxame" }, CHAVES, motores)).toMatchObject({ motor: "claude-enxame", maxSubagentes: 4 });
    expect(decidir({ ...base, plano: "max", pedido: "claude-enxame" }, CHAVES, motores)).toMatchObject({ maxSubagentes: 12, verificadorGlobal: true });
  });
  it("conversa rápida, turno inline, plano baixo, sem gateway e motor fora do catálogo → Aura", () => {
    expect(decidir({ ...base, intent: "duvida_rapida", pedido: "claude-enxame" }, CHAVES, motores).motor).toBe("aura");
    expect(decidir({ ...base, emSegundoPlano: false, pedido: "claude-enxame" }, CHAVES, motores).motor).toBe("aura");
    expect(decidir({ ...base, plano: "plus", pedido: "claude-enxame" }, CHAVES, motores).motivo).toMatch(/exige o plano pro/);
    expect(decidir({ ...base, pedido: "claude-enxame" }, {}, motores).motivo).toMatch(/indisponível/);
    expect(decidir({ ...base, pedido: "http:qualquer" }, CHAVES, motores).motivo).toMatch(/desconhecido/);
  });
});

describe("chat · o agente plugado aparece no seletor e fala como a Aura", () => {
  it("só depois de plugado; desplugado volta pra Aura", () => {
    expect(agentesDisponiveis([]).some((a) => ehAgenteOrquestra(a.id))).toBe(false);
    expect(agentesDisponiveis(["orq-kimi"]).map((a) => a.id)).toContain("orq-kimi");
    expect(agenteValido("orq-kimi", [])).toBe("aura");
    expect(agenteValido("orq-kimi", ["orq-kimi"])).toBe("orq-kimi");
  });
  it("é agente de CONVERSA (entra pelo harness), e o painel mostra o avatar da Aura", () => {
    expect(AGENTES_CHAT.find((a) => a.id === "orq-deepseek")?.tela).toBe("chat");
    expect(agenteDoChat("orq-deepseek")).toBe("orq-deepseek");
    expect(personaDoAgente("orq-deepseek")).toBe(personaDoAgente("aura"));
    expect(personaDoAgente("ninguem")).toBeNull();
  });
});

describe("só o gateway da casa (chave de laboratório de fora não liga nada)", () => {
  it("com o gateway, os cinco agentes ficam liberados; só com chaves de fora, nenhum", () => {
    expect(estadoNaLoja("pro", "on", motores, CHAVES).map((a) => a.estado)).toEqual(Array(5).fill("liberado"));
    const fora = { DEEPSEEK_API_KEY: "a", MOONSHOT_API_KEY: "b", OPENROUTER_API_KEY: "c", DASHSCOPE_API_KEY: "d", HF_TOKEN: "hf_x" };
    expect(estadoNaLoja("pro", "on", motores, fora).map((a) => a.estado)).toEqual(Array(5).fill("aguardando_chave"));
  });
  it("o catálogo diz o que cada agente é hoje: nenhum nome de laboratório de fora", () => {
    const texto = JSON.stringify(AGENTES_ORQUESTRA.map(({ id: _id, ...resto }) => resto));
    expect(texto).not.toMatch(/deepseek|kimi|moonshot|tongyi|qwen|alibaba|hugging|openrouter|gemini|google/i);
    expect(AGENTES_ORQUESTRA.map((a) => a.id)).toEqual(["orq-deepseek", "orq-tongyi", "orq-qwen", "orq-kimi", "orq-enxame"]); // ids gravados em quem já plugou
    expect(AGENTES_ORQUESTRA.every((a) => /Claude/.test(a.laboratorio))).toBe(true);
  });
  it("a chamada vai pro gateway com o grupo do Claude e a key do agente", async () => {
    const { criarChamarModelo } = await import("@/lib/orquestra/provedores");
    const { criarPrazo } = await import("@/lib/orquestra/prazo");
    const f = vi.fn(async () => new Response(JSON.stringify({ model: "claude-sonnet", choices: [{ message: { content: "oi" } }], usage: { prompt_tokens: 1, completion_tokens: 1 } }), { status: 200 }));
    const r = await criarChamarModelo({ env: { ...CHAVES, GATEWAY_KEY_A: "sk-a" }, fetchImpl: f as any })({ modelo: "claude-sonnet", mensagens: [{ role: "user", content: "oi" }], prazo: criarPrazo(5_000), ledger: { agentKey: "a", surface: "estudos", taskId: "t", phase: "p" } });
    expect(r.provedor).toBe("gateway");
    const [url, init] = (f.mock.calls[0] as any);
    expect(url).toBe("http://gw:4000/v1/chat/completions");
    expect(JSON.parse(init.body).model).toBe("claude-sonnet");
    expect(init.headers.Authorization).toBe("Bearer sk-a");
  });
  it("preço: os três degraus do Claude são conhecidos; os laboratórios de fora saíram da tabela", async () => {
    const { precoDe } = await import("@/lib/ai/preco");
    for (const m of ["claude-haiku", "claude-sonnet", "claude-opus"]) expect(precoDe(m).conhecido, m).toBe(true);
    expect(precoDe("moonshotai/Kimi-K2.6").conhecido).toBe(false);
    expect(precoDe("deepseek-ai/DeepSeek-V4-Pro").conhecido).toBe(false);
  });
});
