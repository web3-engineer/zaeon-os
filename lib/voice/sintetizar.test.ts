/**
 * A voz da Zaeon só com o motor da casa (voice-engine): sem Hugging Face, sem Google.
 */
import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { dividirTexto, sintetizarVoz, vozDoVoiceEngine, TRECHO_MAX, VOZES_LOCAIS, VOZ_PADRAO } from "@/lib/voice/sintetizar";
import { FORMATO_VOZ, pcmToWav, readWav } from "@/lib/studio/wav";
import { mensagemDeFalha } from "@/lib/studio/falhaArtefato";

const ler = (p: string) => readFileSync(path.resolve(__dirname, "../..", p), "utf8");
const wav = (rate = 24000, decimos = 1) => pcmToWav(Buffer.alloc((rate / 10) * 2 * decimos, 3), { sampleRate: rate, bitsPerSample: 16, channels: 1 });
const deps = (motor: (...a: any[]) => Promise<Buffer | null> = async () => wav(22050)) => ({ motor: vi.fn(motor) });

describe("sintetizarVoz — só o motor local", () => {
  it("fala pelo motor da casa com a voz pedida e devolve WAV no formato único (24 kHz, mono, 16-bit)", async () => {
    const d = deps();
    const r = await sintetizarVoz("Olá, turma.", "leda", 30_000, d);
    expect(r.provedor).toBe("local");
    expect(r.mime).toBe("audio/wav");
    expect(d.motor).toHaveBeenCalledWith("Olá, turma.", "aura-f", expect.any(Number));
    expect(readWav(Buffer.from(r.audio_base64, "base64")).fmt).toEqual(FORMATO_VOZ);   // o Piper devolve 22,05 kHz: é convertido
  });

  it("ids antigos continuam valendo: masculina conhecida → aura-m; o resto (ou vazio) → aura-f", () => {
    expect(vozDoVoiceEngine("leda")).toBe("aura-f");
    expect(vozDoVoiceEngine(undefined)).toBe("aura-f");
    expect(vozDoVoiceEngine("kore")).toBe("aura-f");
    expect(vozDoVoiceEngine("Charon")).toBe("aura-m");
    expect(vozDoVoiceEngine("pm_santa")).toBe("aura-m");
    expect(vozDoVoiceEngine("aura-m")).toBe("aura-m");
    expect(VOZES_LOCAIS.map((v) => v.id)).toEqual(["aura-f", "aura-m"]);
    expect(VOZ_PADRAO).toBe("aura-f");
  });

  it("texto longo vira um pedido por trecho (cortado em fim de frase) e os áudios são juntados", async () => {
    const frase = "Esta é uma frase de tamanho médio para a narração da aula. ";
    const texto = frase.repeat(20).trim();
    const trechos = dividirTexto(texto);
    expect(trechos.length).toBeGreaterThan(1);
    expect(trechos.every((t) => t.length <= TRECHO_MAX && /\.$/.test(t))).toBe(true);
    const d = deps(async () => wav(24000, 1));
    const r = await sintetizarVoz(texto, undefined, 60_000, d);
    expect(d.motor).toHaveBeenCalledTimes(trechos.length);
    const um = readWav(wav(24000, 1)).data.length;
    expect(readWav(Buffer.from(r.audio_base64, "base64")).data.length).toBe(um * trechos.length);
  });

  it("frase enorme sem ponto é cortada em vírgula ou espaço, nunca no meio da palavra", () => {
    const original = ("palavra, " + "outra ").repeat(120).trim();
    const t = dividirTexto(original, 100);
    expect(t.length).toBeGreaterThan(10);
    expect(t.every((x) => x.length <= 100)).toBe(true);
    expect(t.join(" ")).toBe(original);   // juntar os trechos devolve o texto: nenhuma palavra partida nem perdida
    expect(dividirTexto("   ")).toEqual([]);
  });

  it("motor fora do ar → 'voz indisponível' com o motivo, e o Studio mostra 'fora do ar' (não existe outro provedor)", async () => {
    const d = deps(async () => { throw new Error("fetch failed"); });
    const erro = await sintetizarVoz("x", undefined, 30_000, d).catch((e: Error) => e.message);
    expect(erro).toBe("voz indisponível (motor local: fetch failed)");
    expect(d.motor).toHaveBeenCalledTimes(1);
    expect(mensagemDeFalha("podcast", `Síntese de voz do podcast falhou: ${erro}`).texto).toBe("A geração de podcast está fora do ar agora.");
    expect(mensagemDeFalha("video", `Nenhuma cena pôde ser gerada: ${erro}`).texto).toBe("A geração de vídeo está fora do ar agora.");
  });

  it("um trecho sem áudio derruba o pedido inteiro (áudio com buraco é pior); prazo estourado vira 'demorou demais'", async () => {
    let n = 0;
    const d = deps(async () => (n++ === 0 ? wav() : null));
    await expect(sintetizarVoz("Primeira frase. ".repeat(40), undefined, 30_000, d)).rejects.toThrow("voz indisponível (motor local: sem áudio)");
    const lento = deps(async () => { throw Object.assign(new Error("The operation was aborted"), { name: "TimeoutError" }); });
    await expect(sintetizarVoz("x", undefined, 30_000, lento)).rejects.toThrow("voz indisponível (motor local: demorou demais)");
  });

  it("texto vazio não chama o motor", async () => {
    const d = deps();
    await expect(sintetizarVoz("   ", undefined, 30_000, d)).rejects.toThrow(/texto vazio/);
    expect(d.motor).not.toHaveBeenCalled();
  });
});

describe("todo lugar que fala usa o sintetizador da casa", () => {
  it("voz da Aura, podcast, vídeo, narração da aula, vídeo-doc e ciberespaço chamam sintetizarVoz", () => {
    for (const p of ["app/api/ai/voice/route.ts", "lib/studio/podcast-pipeline.ts", "lib/studio/video-pipeline.ts", "lib/aula-interativa/narracao.ts", "lib/videodoc/gerar-server.ts", "app/api/lounge3d/[id]/zaeon/voz/route.ts"]) {
      const s = ler(p);
      expect(s, p).toMatch(/sintetizarVoz/);
      expect(s, p).not.toMatch(/synthGeminiTTS\(|gerarVozHf\(/);
    }
  });

  it("o sintetizador não fala com nenhum serviço de fora", () => {
    const s = ler("lib/voice/sintetizar.ts");
    expect(s).not.toMatch(/googleapis|huggingface\.co|HF_TOKEN|vertexCredentials|fal-ai\//);
    expect(s).toMatch(/VOICE_ENGINE_URL/);
  });

  it("a voz da Aura não manda o erro cru para a tela", () => {
    const r = ler("app/api/ai/voice/route.ts");
    expect(r).toMatch(/A voz está fora do ar agora/);
  });

  it("o podcast e o vídeo levam o motivo da voz para a mensagem de erro", () => {
    expect(ler("lib/studio/podcast-pipeline.ts")).toContain("Síntese de voz do podcast falhou: ${motivoVoz");
    expect(ler("lib/studio/video-pipeline.ts")).toContain("motivoVoz");
  });
});
