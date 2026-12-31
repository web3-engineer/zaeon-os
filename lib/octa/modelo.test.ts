import { describe, it, expect, beforeEach } from "vitest";
import { escolhaModeloOcta, criarChamadorOcta, nomeDoModelo, _resetPausaOcta, type ChamarGateway, type EscolhaOcta } from "./modelo";
import { rodarAgenteOcta, type MsgModelo } from "./agente";

// Um GEMINI_MODEL que sobrou no ambiente NÃO muda nada: o Octa só conhece o Claude e o modelo local.
const PROD = { GEMINI_MODEL: "gemini-3.5-flash" };
const msgs: MsgModelo[] = [{ role: "user", content: "conserta a soma" }];
const resp = (content: string) => ({ content, usage: { prompt_tokens: 10, completion_tokens: 5 } });

/** gateway falso: por modelo, uma função que responde (ou explode). Registra quem foi chamado. */
const gateway = (porModelo: Record<string, (signal?: AbortSignal) => Promise<any>>) => {
  const chamados: string[] = [];
  const g: ChamarGateway = async (modelo, _m, signal) => {
    chamados.push(modelo);
    const h = porModelo[modelo];
    if (!h) throw new Error(`modelo inesperado ${modelo}`);
    return h(signal);
  };
  return { g, chamados };
};
const ligado = (over: Partial<EscolhaOcta> = {}): EscolhaOcta => ({ ...escolhaModeloOcta({ ...PROD, OCTA_MODELO_LOCAL: "1" }), ...over });

beforeEach(() => _resetPausaOcta());

describe("octa · escolha do modelo", () => {
  it("flag desligada: nada de local, o Claude 'forte' de sempre", () => {
    const e = escolhaModeloOcta(PROD);
    expect(e.local).toBeNull();
    expect(e.reserva).toBe("claude-opus");
    // env do Google que sobrou é ignorada; OCTA_MODELO_FORTE troca, mas só por nome do Claude ou local
    expect(escolhaModeloOcta({ ...PROD, GEMINI_MODEL_PRO: "gemini-x-pro" }).reserva).toBe("claude-opus");
    expect(escolhaModeloOcta({ OCTA_MODELO_FORTE: "claude-sonnet" }).reserva).toBe("claude-sonnet");
    expect(escolhaModeloOcta({ OCTA_MODELO_FORTE: "vertex_ai/gemini-2.5-pro" }).reserva).toBe("claude-opus");
  });

  it("flag ligada: qwen3-coder da Contabo, reserva = Claude padrão, tetos default", () => {
    const e = escolhaModeloOcta({ ...PROD, OCTA_MODELO_LOCAL: "1" });
    expect(e).toMatchObject({ local: "zaeon-local-coder", reserva: "claude-sonnet", timeoutMs: 120_000, orcamentoMs: 240_000, maxPromptTok: 3000 });
  });

  it("tudo sobrescrevível por env; valor inválido volta pro default", () => {
    const e = escolhaModeloOcta({ ...PROD, OCTA_MODELO_LOCAL: "1", OCTA_MODELO_LOCAL_NOME: "zaeon-local-geral", OCTA_MODELO_RESERVA: "claude-opus", OCTA_LOCAL_TIMEOUT_MS: "5000", OCTA_LOCAL_PAUSA_MS: "abc" });
    expect(e).toMatchObject({ local: "zaeon-local-geral", reserva: "claude-opus", timeoutMs: 5000, pausaMs: 120_000 });
    expect(escolhaModeloOcta({ OCTA_MODELO_LOCAL: "0" }).local).toBeNull();
  });

  it("nome pra tela", () => {
    expect(nomeDoModelo("zaeon-local-coder")).toBe("qwen3-coder");
    expect(nomeDoModelo("claude-sonnet")).toBe("claude-sonnet");
    expect(nomeDoModelo("anthropic/claude-sonnet-5-5")).toBe("claude-sonnet-5-5");
  });
});

describe("octa · modelo premium (o Claude escolhido pelo aluno)", () => {
  it("claude: primário = o grupo pedido, reserva = Claude forte, sem teto, lê imagem", () => {
    const e = escolhaModeloOcta(PROD, undefined, { grupo: "claude-sonnet", multimodal: true });
    expect(e).toMatchObject({ local: "claude-sonnet", reserva: "claude-opus", maxPromptTok: Number.MAX_SAFE_INTEGER, orcamentoMs: Number.MAX_SAFE_INTEGER, localSemImagem: false });
  });

  it("primário que não lê imagem → localSemImagem liga", () => {
    expect(escolhaModeloOcta(PROD, undefined, { grupo: "zaeon-local-coder", multimodal: false })).toMatchObject({ local: "zaeon-local-coder", localSemImagem: true });
  });

  it("premium responde → a reserva nem é chamada; rótulo amigável", async () => {
    const { g, chamados } = gateway({ "claude-sonnet": async () => ({ ...resp("claude"), modeloId: "anthropic-sonnet-chat" }) });
    const c = criarChamadorOcta(g, escolhaModeloOcta(PROD, undefined, { grupo: "claude-sonnet", multimodal: true }));
    expect((await c(msgs)).content).toBe("claude");
    expect(chamados).toEqual(["claude-sonnet"]);
    expect(nomeDoModelo("zaeon-claude")).toBe("claude");
  });

  it("premium cai → termina no Claude forte, e o servidoPor mostra o motivo", async () => {
    const { g, chamados } = gateway({
      "claude-sonnet": async () => { throw new Error("anthropic 529"); },
      "claude-opus": async () => resp("opus"),
    });
    const c = criarChamadorOcta(g, escolhaModeloOcta(PROD, undefined, { grupo: "claude-sonnet", multimodal: true }));
    expect((await c(msgs)).content).toBe("opus");
    expect(chamados).toEqual(["claude-sonnet", "claude-opus"]);
    expect(c.servidos.at(-1)?.motivo).toMatch(/anthropic 529/);
  });

  it("primário sem visão: a captura (imagem) vira texto ANTES de ir pra ele", async () => {
    let viuImagem = false;
    const g: ChamarGateway = async (modelo, m) => {
      if (modelo === "zaeon-local-coder") viuImagem = m.some((x) => x.role === "user" && Array.isArray(x.content) && x.content.some((p: any) => p.type === "image_url"));
      return resp("coder");
    };
    const comImg: MsgModelo[] = [{ role: "user", content: [{ type: "text", text: "olha" }, { type: "image_url", image_url: { url: "data:image/jpeg;base64,/9j/AAA" } }] }];
    await criarChamadorOcta(g, escolhaModeloOcta(PROD, undefined, { grupo: "zaeon-local-coder", multimodal: false }))(comImg);
    expect(viuImagem).toBe(false);
  });
});

describe("octa · blocos de pensamento do Claude no laço de ferramentas", () => {
  const bloco = [{ type: "thinking", thinking: "vou ler o arquivo", signature: "sig" }];
  const comPensamento: MsgModelo[] = [
    { role: "user", content: "conserta" },
    { role: "assistant", content: null, tool_calls: [{ id: "c1", type: "function", function: { name: "octa_ler", arguments: "{}" } }], thinking_blocks: bloco },
    { role: "tool", tool_call_id: "c1", content: "conteúdo" },
  ];
  it("voltam intactos para o Claude (sem eles a Anthropic recusa o turno); o coder local recebe sem o campo", async () => {
    const vistos: Record<string, MsgModelo[]> = {};
    const g: ChamarGateway = async (modelo, m) => { vistos[modelo] = m; if (modelo === "zaeon-local-coder") throw new Error("503"); return resp("ok"); };
    await criarChamadorOcta(g, ligado())(comPensamento);
    expect((vistos["zaeon-local-coder"][1] as any).thinking_blocks).toBeUndefined();
    expect((vistos["zaeon-local-coder"][1] as any).tool_calls).toHaveLength(1);        // só o campo do pensamento sai
    expect((vistos["claude-sonnet"][1] as any).thinking_blocks).toEqual(bloco);
  });
  it("o agente guarda os blocos que a resposta trouxe na mensagem do assistente do passo seguinte", async () => {
    const vistos: MsgModelo[][] = [];
    let n = 0;
    const r = await rodarAgenteOcta(
      { historico: [], pedido: "leia", workspace: { "src/soma.ts": "export const soma = (a, b) => a - b;" }, modo: "review", liberados: [] },
      async (m) => { vistos.push([...m]); return n++ === 0 ? { content: null, tool_calls: [{ id: "c1", type: "function", function: { name: "octa_ler", arguments: JSON.stringify({ path: "src/soma.ts" }) } }], thinking_blocks: bloco } : { content: "pronto" }; },
      { sessionId: "tb1" },
    );
    expect(r.resposta).toBe("pronto");
    expect(vistos[1].find((m) => m.role === "assistant")).toMatchObject({ thinking_blocks: bloco });
  });
});

describe("octa · modelo LOCAL escolhido (qwen3-coder, plano plus+)", () => {
  it("força o coder como primário, reserva Claude padrão, COM os tetos de CPU; coder não lê imagem → localSemImagem", () => {
    const e = escolhaModeloOcta(PROD, undefined, { grupo: "zaeon-local-coder", multimodal: false, tipo: "local" });
    expect(e).toMatchObject({
      local: "zaeon-local-coder", reserva: "claude-sonnet",
      timeoutMs: 120_000, orcamentoMs: 240_000, maxPromptTok: 3000, localSemImagem: true,
    });
  });
  it("vale mesmo com OCTA_MODELO_LOCAL desligado — a escolha do aluno não depende do flag global do dono", () => {
    const e = escolhaModeloOcta({ ...PROD, OCTA_MODELO_LOCAL: "0" }, undefined, { grupo: "zaeon-local-coder", multimodal: false, tipo: "local" });
    expect(e.local).toBe("zaeon-local-coder");
  });
  it("coder responde → a reserva nem é chamada", async () => {
    const { g, chamados } = gateway({ "zaeon-local-coder": async () => resp("ok do coder") });
    const c = criarChamadorOcta(g, escolhaModeloOcta(PROD, undefined, { grupo: "zaeon-local-coder", multimodal: false, tipo: "local" }));
    const r = await c(msgs);
    expect(r.content).toBe("ok do coder");
    expect(chamados).toEqual(["zaeon-local-coder"]);
  });
});

describe("octa · chamador com reserva", () => {
  it("flag desligada: só o Claude, nunca toca o local", async () => {
    const { g, chamados } = gateway({ "claude-opus": async () => resp("ok") });
    const c = criarChamadorOcta(g, escolhaModeloOcta(PROD));
    await c(msgs);
    expect(chamados).toEqual(["claude-opus"]);
    expect(c.servidos[0].motivo).toBeUndefined();
  });

  it("local responde → o Claude nem é chamado", async () => {
    const { g, chamados } = gateway({ "zaeon-local-coder": async () => ({ ...resp("feito"), modeloId: "contabo-coder" }) });
    const c = criarChamadorOcta(g, ligado());
    expect((await c(msgs)).content).toBe("feito");
    expect(chamados).toEqual(["zaeon-local-coder"]);
    expect(c.servidos).toMatchObject([{ modelo: "zaeon-local-coder", modeloId: "contabo-coder" }]);
  });

  it("local com erro → Claude, e o resto do turno fica no Claude", async () => {
    const { g, chamados } = gateway({
      "zaeon-local-coder": async () => { throw new Error("gateway 500"); },
      "claude-sonnet": async () => resp("reserva"),
    });
    const c = criarChamadorOcta(g, ligado());
    expect((await c(msgs)).content).toBe("reserva");
    await c(msgs);
    expect(chamados).toEqual(["zaeon-local-coder", "claude-sonnet", "claude-sonnet"]);
    expect(c.servidos[0].motivo).toMatch(/erro: gateway 500/);
  });

  it("local lento → timeout de verdade (AbortSignal) e cai no Claude", async () => {
    const lento = (signal?: AbortSignal) => new Promise((_, rej) => signal?.addEventListener("abort", () => rej(signal.reason)));
    const { g } = gateway({ "zaeon-local-coder": lento, "claude-sonnet": async () => resp("reserva") });
    const c = criarChamadorOcta(g, ligado({ timeoutMs: 20 }));
    expect((await c(msgs)).content).toBe("reserva");
    expect(c.servidos[0].motivo).toBe("timeout");
  });

  it("resposta vazia do local → Claude", async () => {
    const { g } = gateway({ "zaeon-local-coder": async () => resp("  "), "claude-sonnet": async () => resp("reserva") });
    const c = criarChamadorOcta(g, ligado());
    expect((await c(msgs)).content).toBe("reserva");
    expect(c.servidos[0].motivo).toBe("resposta_vazia");
  });

  it("tool_call sem texto NÃO é vazia (fica no local)", async () => {
    const { g, chamados } = gateway({ "zaeon-local-coder": async () => ({ content: "", tool_calls: [{ id: "1", type: "function", function: { name: "octa_listar", arguments: "{}" } }] }) });
    await criarChamadorOcta(g, ligado())(msgs);
    expect(chamados).toEqual(["zaeon-local-coder"]);
  });

  it("prompt maior que o contexto do local → direto pro Claude", async () => {
    const { g, chamados } = gateway({ "claude-sonnet": async () => resp("reserva") });
    const c = criarChamadorOcta(g, ligado({ maxPromptTok: 10 }));
    await c([{ role: "user", content: "x".repeat(200) }]);
    expect(chamados).toEqual(["claude-sonnet"]);
    expect(c.servidos[0].motivo).toBe("prompt_grande");
  });

  it("orçamento de tempo do turno no local estourado → o resto vai pro Claude", async () => {
    let t = 0;
    const { g, chamados } = gateway({
      "zaeon-local-coder": async () => { t += 300; return resp("passo"); },
      "claude-sonnet": async () => resp("reserva"),
    });
    const c = criarChamadorOcta(g, ligado({ orcamentoMs: 500 }), () => t);
    await c(msgs); await c(msgs); await c(msgs);
    expect(chamados).toEqual(["zaeon-local-coder", "zaeon-local-coder", "claude-sonnet"]);
    expect(c.servidos[2].motivo).toBe("orcamento_local");
  });

  it("falha do local pausa ele pros PRÓXIMOS turnos (Contabo fora não custa um timeout por turno)", async () => {
    let t = 1000;
    const { g, chamados } = gateway({
      "zaeon-local-coder": async () => { throw new Error("ECONNREFUSED"); },
      "claude-sonnet": async () => resp("reserva"),
    });
    const e = ligado({ pausaMs: 60_000 });
    await criarChamadorOcta(g, e, () => t)(msgs);
    const c2 = criarChamadorOcta(g, e, () => t);
    await c2(msgs);
    expect(c2.servidos[0].motivo).toBe("local_em_pausa");
    t += 61_000;
    await criarChamadorOcta(g, e, () => t)(msgs);
    expect(chamados.filter((m) => m === "zaeon-local-coder")).toHaveLength(2);
  });

  it("orçamento da virtual key estourado não vira reserva (é recusa)", async () => {
    const { g, chamados } = gateway({ "zaeon-local-coder": async () => { throw new Error("orçamento da sessão esgotado"); } });
    await expect(criarChamadorOcta(g, ligado())(msgs)).rejects.toThrow(/orçamento/);
    expect(chamados).toEqual(["zaeon-local-coder"]);
  });

  it("no laço do agente: local lê, cai no meio, o Claude termina com o histórico do local", async () => {
    let n = 0;
    const vistoPelaReserva: MsgModelo[][] = [];
    const g: ChamarGateway = async (modelo, m) => {
      if (modelo === "zaeon-local-coder") {
        if (n++ === 0) return { content: null, tool_calls: [{ id: "q1", type: "function", function: { name: "octa_ler", arguments: JSON.stringify({ path: "src/soma.ts" }) } }] };
        throw new Error("gateway 502");
      }
      vistoPelaReserva.push(m);
      return resp("O bug está em src/soma.ts:1.");
    };
    const c = criarChamadorOcta(g, ligado());
    const r = await rodarAgenteOcta({ historico: [], pedido: "revisa", workspace: { "src/soma.ts": "export const soma = (a, b) => a - b;" }, modo: "review", liberados: [] }, c, { sessionId: "m1" });
    expect(r.resposta).toMatch(/soma\.ts:1/);
    expect(c.servidos.map((s) => s.modelo)).toEqual(["zaeon-local-coder", "claude-sonnet"]);
    expect(vistoPelaReserva[0].some((m) => m.role === "tool")).toBe(true);
  });
});

describe("octa · escolha do modelo no fluxo landing", () => {
  it("Claude primeiro, Contabo de reserva", () => {
    const e = escolhaModeloOcta({ ...PROD, OCTA_MODELO_LOCAL: "1" }, "landing");
    expect(e.local).toBe("claude-sonnet");
    expect(e.reserva).toBe("zaeon-local-coder");
    // o Claude aguenta o prompt inteiro: sem teto de prompt; o orçamento de tempo vale pra reserva (CPU)
    expect(e.maxPromptTok).toBeGreaterThan(1_000_000);
    expect(e).toMatchObject({ orcamentoMs: 240_000, timeoutMs: 120_000, landing: true });
  });

  it("o primário é o Claude padrão também sem a flag do local", () => {
    expect(escolhaModeloOcta(PROD, "landing").local).toBe("claude-sonnet");
  });

  it("flag do local desligada: a reserva não aponta pra Contabo (kill switch respeitado)", () => {
    expect(escolhaModeloOcta(PROD, "landing").reserva).toBe("claude-opus");
  });

  it("no chamador: o Claude responde e a Contabo nem é tocada; o Claude falha → Contabo", async () => {
    const e = escolhaModeloOcta({ ...PROD, OCTA_MODELO_LOCAL: "1" }, "landing");
    const ok = gateway({ "claude-sonnet": async () => resp("claude") });
    expect((await criarChamadorOcta(ok.g, e)([{ role: "user", content: "x".repeat(50_000) }])).content).toBe("claude");
    expect(ok.chamados).toEqual(["claude-sonnet"]);
    _resetPausaOcta();
    const falha = gateway({ "claude-sonnet": async () => { throw new Error("429"); }, "zaeon-local-coder": async () => resp("contabo") });
    expect((await criarChamadorOcta(falha.g, e)(msgs)).content).toBe("contabo");
  });

  it("captura de tela: o Claude recebe a imagem; a reserva da Contabo (qwen3-coder, sem visão) recebe só o texto", async () => {
    const url = "data:image/jpeg;base64,/9j/QUJD";
    const comImg: MsgModelo[] = [{ role: "user", content: "faz a landing" }, { role: "user", content: [{ type: "text", text: "olhe" }, { type: "image_url", image_url: { url } }] }];
    const vistos: Record<string, MsgModelo[]> = {};
    const g: ChamarGateway = async (modelo, m) => {
      vistos[modelo] = m;
      if (modelo.startsWith("claude-")) throw new Error("429");
      return resp("contabo");
    };
    const e = escolhaModeloOcta({ ...PROD, OCTA_MODELO_LOCAL: "1" }, "landing");
    expect(e.reservaSemImagem).toBe(true);
    expect((await criarChamadorOcta(g, e)(comImg)).content).toBe("contabo");
    expect(JSON.stringify(vistos["claude-sonnet"])).toContain(url);
    expect(JSON.stringify(vistos["zaeon-local-coder"])).not.toContain("base64");
    expect(vistos["zaeon-local-coder"][1]).toEqual({ role: "user", content: "(captura de tela vista antes; imagem não guardada)" });
    // sem a flag do local, a reserva é o Claude "forte" (lê imagem): vai inteira
    _resetPausaOcta();
    const e2 = escolhaModeloOcta(PROD, "landing");
    expect(e2.reservaSemImagem).toBe(false);
    await criarChamadorOcta(g, e2)(comImg).catch(() => undefined);
    expect(JSON.stringify(vistos["claude-opus"])).toContain(url);
  });

  it("Claude caindo no landing não pausa a Contabo dos turnos normais", async () => {
    const env = { ...PROD, OCTA_MODELO_LOCAL: "1" };
    const { g, chamados } = gateway({
      "claude-sonnet": async () => { throw new Error("503"); },
      "zaeon-local-coder": async () => resp("contabo"),
    });
    await criarChamadorOcta(g, escolhaModeloOcta(env, "landing"))(msgs);
    const normal = criarChamadorOcta(g, escolhaModeloOcta(env));
    expect((await normal(msgs)).content).toBe("contabo");
    expect(normal.servidos[0].motivo).toBeUndefined();
    expect(chamados).toEqual(["claude-sonnet", "zaeon-local-coder", "zaeon-local-coder"]);
  });

  it("não gruda na reserva: o Claude falha num passo e volta no seguinte (fora da pausa)", async () => {
    let t = 0;
    let n = 0;
    const { g, chamados } = gateway({
      "claude-sonnet": async () => { if (n++ === 0) throw new Error("503"); return resp("claude"); },
      "zaeon-local-coder": async () => resp("contabo"),
    });
    const c = criarChamadorOcta(g, { ...escolhaModeloOcta({ ...PROD, OCTA_MODELO_LOCAL: "1" }, "landing"), pausaMs: 10 }, () => t);
    expect((await c(msgs)).content).toBe("contabo");
    t += 20;
    expect((await c(msgs)).content).toBe("claude");
    expect(chamados).toEqual(["claude-sonnet", "zaeon-local-coder", "claude-sonnet"]);
  });

  it("Claude em pausa → reserva no passo, sem tocar o Claude", async () => {
    let t = 0;
    const { g, chamados } = gateway({
      "claude-sonnet": async () => { throw new Error("503"); },
      "zaeon-local-coder": async () => resp("contabo"),
    });
    const c = criarChamadorOcta(g, escolhaModeloOcta({ ...PROD, OCTA_MODELO_LOCAL: "1" }, "landing"), () => t);
    await c(msgs); await c(msgs);
    expect(chamados).toEqual(["claude-sonnet", "zaeon-local-coder", "zaeon-local-coder"]);
    expect(c.servidos[1].motivo).toBe("local_em_pausa");
  });

  it("reserva lenta é abortada pelo teto por passo", async () => {
    const lento = (signal?: AbortSignal) => new Promise((_, rej) => signal?.addEventListener("abort", () => rej(signal.reason)));
    const { g } = gateway({ "claude-sonnet": async () => { throw new Error("503"); }, "zaeon-local-coder": lento });
    const c = criarChamadorOcta(g, { ...escolhaModeloOcta({ ...PROD, OCTA_MODELO_LOCAL: "1" }, "landing"), timeoutMs: 20 });
    await expect(c(msgs)).rejects.toMatchObject({ name: "TimeoutError" });
  });

  it("tempo da reserva gasto no turno → o passo falha com erro claro e a reserva não é chamada de novo", async () => {
    let t = 0;
    const { g, chamados } = gateway({
      "claude-sonnet": async () => { throw new Error("503"); },
      "zaeon-local-coder": async () => { t += 300; return resp("contabo"); },
    });
    const c = criarChamadorOcta(g, { ...escolhaModeloOcta({ ...PROD, OCTA_MODELO_LOCAL: "1" }, "landing"), orcamentoMs: 500 }, () => t);
    await c(msgs); await c(msgs);
    const erro = await c(msgs).catch((e) => e);
    expect(String(erro?.message)).toMatch(/reserva esgotada/);
    expect(String(erro?.message)).not.toMatch(/orçamento/);
    expect(chamados.filter((m) => m === "zaeon-local-coder")).toHaveLength(2);
  });
});
