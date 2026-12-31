import { describe, it, expect, vi } from "vitest";
import { descreverImagem, modeloDaVisao, visaoDisponivel, MIMES_IMAGEM, PERGUNTA_PADRAO, type GenMultimodal } from "@/lib/ai/descreverImagem";

const gerarMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/llm/envelope", () => ({ gerar: gerarMock }));

const img = { dataB64: "AAAA", mime: "image/png" };
const genOk: GenMultimodal = async () => "uma placa escrita PARE";

describe("descreverImagem · validação (falha fechado, nunca chama o modelo à toa)", () => {
  it("mime não-imagem, vazio, grande demais", async () => {
    expect(await descreverImagem({ dataB64: "x", mime: "application/pdf" }, undefined, genOk)).toMatchObject({ ok: false, erro: "mime_nao_imagem" });
    expect(await descreverImagem({ dataB64: "", mime: "image/png" }, undefined, genOk)).toMatchObject({ ok: false, erro: "imagem_vazia" });
    expect(await descreverImagem({ dataB64: "a".repeat(18_000_001), mime: "image/png" }, undefined, genOk)).toMatchObject({ ok: false, erro: "imagem_grande_demais" });
  });
  it("todos os mimes de imagem declarados são aceitos", async () => {
    for (const mime of MIMES_IMAGEM) expect((await descreverImagem({ dataB64: "AAAA", mime }, "x", genOk)).ok).toBe(true);
  });
});

describe("descreverImagem · chamada", () => {
  it("devolve o texto do gen", async () => {
    expect(await descreverImagem(img, "que diz a placa?", genOk)).toEqual({ ok: true, texto: "uma placa escrita PARE" });
  });
  it("sem pergunta usa a padrão (o gen recebe PERGUNTA_PADRAO no part de texto)", async () => {
    let visto = "";
    await descreverImagem(img, undefined, async (_s, parts) => { visto = (parts[1] as { text: string }).text; return "ok"; });
    expect(visto).toBe(PERGUNTA_PADRAO);
  });
  it("manda inlineData com o mime certo + o texto como parts", async () => {
    let parts: unknown[] = [];
    await descreverImagem(img, "oi", async (_s, p) => { parts = p; return "x"; });
    expect(parts[0]).toEqual({ inlineData: { data: "AAAA", mimeType: "image/png" } });
    expect(parts[1]).toEqual({ text: "oi" });
  });
  it("gen vazio → sem_resposta; gen que lança → visao_falhou (NUNCA propaga exceção)", async () => {
    expect(await descreverImagem(img, "x", async () => "")).toMatchObject({ ok: false, erro: "sem_resposta" });
    expect(await descreverImagem(img, "x", async () => { throw new Error("502"); })).toMatchObject({ ok: false, erro: expect.stringContaining("visao_falhou") });
  });
});

describe("visaoDisponivel", () => {
  it("depende só do gateway (o Claude lê a imagem); credencial do Google ou do HF não conta mais", () => {
    expect(visaoDisponivel({ GATEWAY_URL: "http://gw:4000" })).toBe(true);
    expect(visaoDisponivel({ GATEWAY_URL: "http://gw:4000", VISAO: "0" })).toBe(false);
    expect(visaoDisponivel({ GOOGLE_CREDENTIALS: "{}" })).toBe(false);
    expect(visaoDisponivel({ GOOGLE_PROJECT_ID: "p", GOOGLE_CLIENT_EMAIL: "e", GOOGLE_PRIVATE_KEY: "k" })).toBe(false);
    expect(visaoDisponivel({ HF_TOKEN: "hf_teste" })).toBe(false);
    expect(visaoDisponivel({})).toBe(false);
  });

  it("o modelo que olha: Claude padrão; quadro de câmera usa o rápido; VISAO_MODELO troca os dois", () => {
    expect(modeloDaVisao({}, {})).toBe("claude-sonnet");
    expect(modeloDaVisao({ rapido: true }, {})).toBe("claude-haiku");
    expect(modeloDaVisao({ rapido: true }, { VISAO_MODELO: "claude-opus" })).toBe("claude-opus");
  });
});

describe("descreverImagem · a chamada real vai ao Claude pelo envelope", () => {
  it("a imagem vira ANEXO do pedido (nada de Hugging Face nem Vertex) e o texto volta como resposta", async () => {
    gerarMock.mockResolvedValueOnce({ texto: "Gráfico com pico em 42%" });
    const out = await descreverImagem({ dataB64: "AAAA", mime: "image/png" }, "leia o gráfico");
    expect(out).toEqual({ ok: true, texto: "Gráfico com pico em 42%" });
    const req = gerarMock.mock.calls.at(-1)![0];
    expect(req.model).toBe("claude-sonnet");
    expect(req.user).toBe("leia o gráfico");
    expect(req.anexos).toEqual([{ tipo: "imagem", mime: "image/png", base64: "AAAA" }]);
    expect(req.ctx).toMatchObject({ agentKey: "aura", phase: "visao" });
  });

  it("quadro de câmera pede o degrau rápido; falha do envelope vira { ok:false } (nunca lança)", async () => {
    gerarMock.mockResolvedValueOnce({ texto: "uma mão" });
    await descreverImagem({ dataB64: "AAAA", mime: "image/jpeg" }, undefined, undefined, { rapido: true });
    expect(gerarMock.mock.calls.at(-1)![0]).toMatchObject({ model: "claude-haiku", ctx: { phase: "visao-camera" } });
    gerarMock.mockRejectedValueOnce(new Error("provedor_fora"));
    expect(await descreverImagem({ dataB64: "AAAA", mime: "image/png" })).toMatchObject({ ok: false, erro: expect.stringContaining("visao_falhou") });
  });

  it("HEIC/HEIF saíram da lista: o Claude não lê, então recusa antes de chamar", async () => {
    const antes = gerarMock.mock.calls.length;
    expect(await descreverImagem({ dataB64: "AAAA", mime: "image/heic" })).toMatchObject({ ok: false, erro: "mime_nao_imagem" });
    expect(gerarMock.mock.calls.length).toBe(antes);
  });
});
