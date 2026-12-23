import { describe, it, expect, vi } from "vitest";
import { pedirAura, lerStreamAura, interpretarFinal, visivel, temPayload } from "@/lib/chat/auraClient";
import { respostaStream, streamDe } from "@/lib/chat/test-utils";
import { serializarProgresso } from "@/lib/agent/progresso";

const P = (r: string) => serializarProgresso({ fase: "plan", rotulo: r });
const S = '@@STRUCTURED@@{"nucleo":"Luz é onda"}';

describe("lerStreamAura", () => {
  it("separa progresso de conteúdo mesmo com sentinela partida entre chunks; fase só quando muda", async () => {
    const onFase = vi.fn(); const onLimpo = vi.fn();
    const full = P("Planejando") + P("Planejando") + P("Escrevendo") + "Olá";
    const corte = full.length - 20; // parte no meio de um evento
    const limpo = await lerStreamAura(streamDe([full.slice(0, corte), full.slice(corte)]), { onFase, onLimpo });
    expect(limpo).toBe("Olá");
    expect(onFase.mock.calls.map((c) => c[0])).toEqual(["Planejando", "Escrevendo"]);
    expect(onLimpo.mock.calls.every(([l]) => !String(l).includes("@@PROGRESS"))).toBe(true);
  });
});

describe("pedirAura", () => {
  const fetchCom = (r: Response | Error) => vi.fn(async () => { if (r instanceof Error) throw r; return r; }) as any;
  it("manda agent=aura + stream e devolve o texto limpo", async () => {
    const f = fetchCom(respostaStream([P("Planejando"), S]));
    const r = await pedirAura({ prompt: "luz?", history: [] }, { fetch: f });
    expect(r).toEqual({ ok: true, limpo: S, turnId: null, modelo: null });
    expect(JSON.parse(f.mock.calls[0][1].body)).toMatchObject({ agent: "aura", stream: true, prompt: "luz?" });
  });
  // O DEFEITO QUE ISTO FECHA: o corpo trazia `agent: "aura"` LITERAL, então a escolha do seletor
  // nunca chegava ao servidor e todo turno era a Aura — o seletor trocava o rosto, não a conversa.
  it("`agente` do seletor vai pro fio como `agent` (e não vaza o campo em português)", async () => {
    const f = fetchCom(respostaStream([S]));
    await pedirAura({ prompt: "o fígado", agente: "zenita", history: [] }, { fetch: f });
    const corpo = JSON.parse(f.mock.calls[0][1].body);
    expect(corpo.agent).toBe("zenita");
    expect("agente" in corpo).toBe(false);
  });

  it("chamador antigo com `agent` cru continua valendo (não troco o agente de quem já pedia outro)", async () => {
    const f = fetchCom(respostaStream([S]));
    await pedirAura({ prompt: "x", agent: "nina" } as any, { fetch: f });
    expect(JSON.parse(f.mock.calls[0][1].body).agent).toBe("nina");
  });

  it("`agente` vence `agent` cru: a escolha do aluno é a mais nova", async () => {
    const f = fetchCom(respostaStream([S]));
    await pedirAura({ prompt: "x", agent: "nina", agente: "zenita" } as any, { fetch: f });
    expect(JSON.parse(f.mock.calls[0][1].body).agent).toBe("zenita");
  });

  it("http != 2xx e rede caída viram resultado, nunca exceção", async () => {
    expect(await pedirAura({ prompt: "x" }, { fetch: fetchCom(new Response("no", { status: 500 })) })).toEqual({ ok: false, motivo: "http", status: 500 });
    expect(await pedirAura({ prompt: "x" }, { fetch: fetchCom(new Error("offline")) })).toEqual({ ok: false, motivo: "rede" });
  });
  it("modo BG: avisa o turnId; stream fechou sem payload → espera o turno no worker", async () => {
    const onTurnId = vi.fn(); const onFase = vi.fn();
    const esperar = vi.fn(async (_id: string, o: any) => { o.onParcial(P("Revisando")); return { tipo: "pronto", acumulado: P("x") + S } as const; });
    const r = await pedirAura({ prompt: "x" }, { fetch: fetchCom(respostaStream([P("Planejando")], { headers: { "X-Chat-Turn-Id": "T1" } })), onTurnId, onFase, esperar: esperar as any });
    expect(onTurnId).toHaveBeenCalledWith("T1");
    expect(esperar.mock.calls[0][0]).toBe("T1");
    expect(onFase).toHaveBeenLastCalledWith("Revisando");
    expect(r).toEqual({ ok: true, limpo: S, turnId: "T1", modelo: null });
  });
  it("modo BG com payload no stream: não espera à toa", async () => {
    const esperar = vi.fn();
    await pedirAura({ prompt: "x" }, { fetch: fetchCom(respostaStream([S], { headers: { "X-Chat-Turn-Id": "T1" } })), esperar: esperar as any });
    expect(esperar).not.toHaveBeenCalled();
  });
  it("stream caiu no meio: sem turno = falha de rede; COM turno = recupera do worker", async () => {
    expect(await pedirAura({ prompt: "x" }, { fetch: fetchCom(respostaStream(["meio"], { erroNoFim: true })) })).toEqual({ ok: false, motivo: "rede" });
    const esperar = vi.fn(async () => ({ tipo: "pronto", acumulado: S }) as const);
    const r = await pedirAura({ prompt: "x" }, { fetch: fetchCom(respostaStream(["meio"], { erroNoFim: true, headers: { "X-Chat-Turn-Id": "T2" } })), esperar: esperar as any });
    expect(r).toEqual({ ok: true, limpo: S, turnId: "T2", modelo: null });
  });
  it("turno terminou em erro: a mensagem amigável vira o texto", async () => {
    const esperar = vi.fn(async () => ({ tipo: "erro", mensagem: "Tenta de novo." }) as const);
    const r = await pedirAura({ prompt: "x" }, { fetch: fetchCom(respostaStream([], { headers: { "X-Chat-Turn-Id": "T" } })), esperar: esperar as any });
    expect(r).toMatchObject({ ok: true, limpo: "Tenta de novo." });
  });
});

describe("interpretarFinal / visivel / temPayload", () => {
  it("estruturada, ação do Studio, texto e vazio", () => {
    expect(interpretarFinal(S)).toEqual({ tipo: "estruturada", answer: { nucleo: "Luz é onda" } });
    expect(interpretarFinal('@@STUDIO_ACTION@@{"kind":"mindmap","topic":"luz","text":"Gerando"}')).toEqual({ tipo: "acao", kind: "mindmap", topic: "luz", text: "Gerando" });
    expect(interpretarFinal('@@STUDIO_ACTION@@{"kind":"mindmap"}', "pergunta")).toMatchObject({ topic: "pergunta", text: "Gerando o artefato…" });
    expect(interpretarFinal("@@STUDIO_ACTION@@{quebrado")).toEqual({ tipo: "texto", text: "Sem resposta agora." });
    expect(interpretarFinal("oi")).toEqual({ tipo: "texto", text: "oi" });
    expect(interpretarFinal("  ")).toEqual({ tipo: "texto", text: "Sem resposta agora." });
    expect(interpretarFinal('@@STRUCTURED@@{"nucleo":"cort').tipo).toBe("texto"); // JSON cortado degrada
  });
  it("visivel corta na primeira sentinela", () => {
    expect(visivel("antes" + S)).toBe("antes");
    expect(visivel("só texto")).toBe("só texto");
  });
  it("temPayload", () => {
    expect(temPayload("")).toBe(false);
    expect(temPayload("  ")).toBe(false);
    expect(temPayload("a")).toBe(true);
    expect(temPayload(S)).toBe(true);
  });
});

describe("pedirAura — quem respondeu", () => {
  it("o evento de modelo do fio vira `modelo` (e onModelo), sem aparecer no texto", async () => {
    const { serializarModelo } = await import("@/lib/agent/progresso");
    const corpo = "Olá!" + serializarModelo("Qwen3 30B · local");
    const f = vi.fn(async () => new Response(corpo, { status: 200 }));
    const vistos: string[] = [];
    const r = await pedirAura({ prompt: "oi" }, { fetch: f as any, onModelo: (n) => vistos.push(n) });
    expect(r).toEqual({ ok: true, limpo: "Olá!", turnId: null, modelo: "Qwen3 30B · local" });
    expect(vistos).toEqual(["Qwen3 30B · local"]);
  });
});

describe("#499 Parte 3 · cliente manda anexoId depois do 1º turno (e reenvia fileData em 410)", () => {
  it("1º turno envia fileData, 2º envia só anexoId e retry após 410 reenvia fileData", async () => {
    const { limparAnexosConfirmados } = await import("@/lib/chat/anexoCliente");
    limparAnexosConfirmados();

    const pdf = { id: "pdf-1", nome: "artigo.pdf", dataUrl: "data:application/pdf;base64,JVBERi0=", hash: "b".repeat(64) };
    const envios: any[] = [];
    const f = vi.fn(async (_u: any, init: any) => {
      envios.push(JSON.parse(init.body));
      // 3ª requisição simula cache expirado (410) antes do retry (4ª requisição)
      if (envios.length === 3) {
        return new Response(JSON.stringify({ code: "anexo_cache_miss" }), { status: 410 });
      }
      return new Response("ok", { status: 200 });
    });

    await pedirAura({ prompt: "p1", anexo: pdf }, { fetch: f as any });
    await pedirAura({ prompt: "p2", anexo: pdf }, { fetch: f as any });
    const r3 = await pedirAura({ prompt: "p3", anexo: pdf }, { fetch: f as any });

    expect(envios[0].fileData).toBe(pdf.dataUrl);
    expect(envios[0].anexoId).toBeUndefined();

    // 2º turno omitiu fileData e mandou apenas o anexoId
    expect(envios[1].fileData).toBeUndefined();
    expect(envios[1].anexoId).toBe(pdf.hash);
    expect(envios[1].anexoNome).toBe("artigo.pdf");

    // 3º turno bateu 410 -> 4º turno reenviou fileData automaticamente e teve sucesso
    expect(envios[2].anexoId).toBe(pdf.hash);
    expect(envios[3].fileData).toBe(pdf.dataUrl);
    expect(r3).toEqual({ ok: true, limpo: "ok", turnId: null, modelo: null });
  });

  it("#499 Parte 6 · vários anexos usam `anexos: [...]` com protocolo por hash e retry 410", async () => {
    const { limparAnexosConfirmados } = await import("@/lib/chat/anexoCliente");
    limparAnexosConfirmados();

    const p1 = { id: "pdf-1", nome: "a.pdf", dataUrl: "data:application/pdf;base64,QQ==", hash: "1".repeat(64) };
    const p2 = { id: "pdf-2", nome: "b.pdf", dataUrl: "data:application/pdf;base64,Qg==", hash: "2".repeat(64) };
    const envios: any[] = [];
    const f = vi.fn(async (_u: any, init: any) => {
      envios.push(JSON.parse(init.body));
      if (envios.length === 3) return new Response("miss", { status: 410 });
      return new Response("ok", { status: 200 });
    });

    await pedirAura({ prompt: "comparar", anexo: [p1, p2] }, { fetch: f as any });
    await pedirAura({ prompt: "divergem?", anexo: [p1, p2] }, { fetch: f as any });
    await pedirAura({ prompt: "recheck", anexo: [p1, p2] }, { fetch: f as any });

    expect(envios[0].anexos).toEqual([
      { fileData: p1.dataUrl, anexoNome: "a.pdf" },
      { fileData: p2.dataUrl, anexoNome: "b.pdf" },
    ]);
    expect(envios[1].anexos).toEqual([
      { anexoId: p1.hash, anexoNome: "a.pdf" },
      { anexoId: p2.hash, anexoNome: "b.pdf" },
    ]);
    expect(envios[3].anexos).toEqual([
      { fileData: p1.dataUrl, anexoNome: "a.pdf" },
      { fileData: p2.dataUrl, anexoNome: "b.pdf" },
    ]);
  });
});
