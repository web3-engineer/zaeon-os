import { beforeEach, describe, expect, it, vi } from "vitest";
import { _zerarAvisos, avisarDeFora, dadosSeguros, destinoDoAmbiente, resumoDosAvisos } from "./avisosDeFora-boot";
import type { Aviso, Destino } from "./avisosDeFora";

beforeEach(() => _zerarAvisos());
const SEGREDO = "s".repeat(20), env = { AVISOS_DE_FORA_URL: "https://avisos.exemplo.test/entrada?x=1", AVISOS_DE_FORA_SEGREDO: SEGREDO };

describe("avisos para fora ligados ao servidor", () => {
  it("sem endereço ou sem segredo nada é enviado", async () => {
    expect(destinoDoAmbiente({})).toBeNull(); expect(destinoDoAmbiente({ AVISOS_DE_FORA_URL: "https://a.test" })).toBeNull();
    const entregar = vi.fn();
    expect(await avisarDeFora("turno.terminou", { ms: 1 }, { env: {}, entregar: entregar as never })).toBeNull(); expect(entregar).not.toHaveBeenCalled();
    expect(resumoDosAvisos({})).toMatchObject({ ligado: false, destino: null, tipos: [], enviados: 0 });
  });

  it("só forma e código saem: texto da conversa, nome e identificador ficam de fora", () => {
    expect(dadosSeguros({ agente: "aura", superficie: "chat", ms: 1200, ferramentas: 2, comResposta: true, prompt: "minha pergunta", userId: "u1", email: "a@b.c", modo: "texto com espaço", codigo: "x".repeat(60), extra: 1 }))
      .toEqual({ agente: "aura", superficie: "chat", ms: 1200, ferramentas: 2, comResposta: true });
  });

  it("entrega com o destino do ambiente, conta e resume sem mostrar segredo nem caminho", async () => {
    const vistos: { d: Destino; a: Aviso }[] = [];
    const entregar = vi.fn(async (d: Destino, a: Aviso) => { vistos.push({ d, a }); return { ok: true, tentativas: 1, status: 200 }; });
    await avisarDeFora("turno.terminou", { agente: "zenita", ms: 900, prompt: "segredo da pessoa" }, { env, entregar: entregar as never });
    expect(vistos[0].d.url).toBe(env.AVISOS_DE_FORA_URL); expect(vistos[0].a).toMatchObject({ tipo: "turno.terminou", dados: { agente: "zenita", ms: 900 } }); expect(JSON.stringify(vistos[0].a)).not.toContain("segredo da pessoa");
    const falha = vi.fn(async () => ({ ok: false, tentativas: 4, status: 500, motivo: "falhou" as const }));
    await avisarDeFora("turno.falhou", { agente: "aura" }, { env, entregar: falha as never });
    const r = resumoDosAvisos(env);
    expect(r).toMatchObject({ ligado: true, destino: "avisos.exemplo.test", enviados: 1, falhas: 1, ultimo: { tipo: "turno.falhou", ok: false, status: 500 } });
    expect(JSON.stringify(r)).not.toContain(SEGREDO); expect(JSON.stringify(r)).not.toContain("entrada");
  });

  it("respeita os tipos escolhidos e nunca lança", async () => {
    const soFalha = { ...env, AVISOS_DE_FORA_TIPOS: "turno.falhou, inventado" };
    expect(destinoDoAmbiente(soFalha)!.tipos).toEqual(["turno.falhou"]);
    const r = await avisarDeFora("turno.terminou", {}, { env: soFalha, entregar: (async () => ({ ok: false, tentativas: 0, status: null, motivo: "nao_quer" as const })) as never });
    expect(r?.motivo).toBe("nao_quer"); expect(resumoDosAvisos(soFalha)).toMatchObject({ enviados: 0, falhas: 0, tipos: ["turno.falhou"] });
    expect(await avisarDeFora("turno.terminou", {}, { env, entregar: (async () => { throw new Error("rede"); }) as never })).toBeNull();
    expect(resumoDosAvisos(env).falhas).toBe(1);
  });
});
