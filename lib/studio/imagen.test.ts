import { describe, it, expect, vi, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { generateImage, generateImageResult, imagenAvailable, IMAGEM_DESLIGADA } from "@/lib/studio/imagen";
import { mensagemDeFalha } from "@/lib/studio/falhaArtefato";

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("geração de imagem — desligada (só modelos da casa e o Claude; nenhum desenha)", () => {
  it("nunca está disponível, nem com chave de provedor de fora no ambiente", () => {
    vi.stubEnv("HF_TOKEN", "hf_x");
    vi.stubEnv("GOOGLE_CLIENT_EMAIL", "sa@x");
    vi.stubEnv("GOOGLE_PRIVATE_KEY", "k");
    expect(imagenAvailable()).toBe(false);
  });

  it("gerar devolve o motivo e NÃO toca a rede", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    expect(await generateImageResult("um vulcão em erupção", { aspectRatio: "16:9" })).toEqual({ error: IMAGEM_DESLIGADA });
    expect(await generateImage("um vulcão")).toBeNull();
    expect(await generateImageResult("   ")).toEqual({ error: "prompt vazio" });
    expect(f).not.toHaveBeenCalled();
  });

  it("o aluno lê 'desligada' (não 'tente de novo'), com a alternativa; o vídeo também", () => {
    expect(mensagemDeFalha("image", `Não consegui gerar a imagem: ${IMAGEM_DESLIGADA}`).texto)
      .toBe("A geração de imagem está desligada. Se quiser, peça um diagrama ou um mapa mental do mesmo assunto.");
    expect(mensagemDeFalha("video", `Nenhuma cena pôde ser gerada: ${IMAGEM_DESLIGADA}`).texto).toBe("A geração de vídeo está desligada.");
  });

  it("o módulo não importa nenhum provedor", () => {
    const s = readFileSync(path.resolve(__dirname, "imagen.ts"), "utf8");
    expect(s).not.toMatch(/^import /m);
  });
});
