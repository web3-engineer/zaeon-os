/**
 * #883 (parte 1) · o que o teste de 27/11 achou no pedido de imagem (hoje a geração está desligada: lib/studio/imagen):
 *  - "faça uma imagem do coração humano" com o Osler virava o cartão 3D;
 *  - a falha do gerador dizia "Pode tentar de novo", e o próximo clique falhava igual;
 *  - com a base ligada, a bolha dizia "Nenhum dos documentos disponíveis contém instruções para criar uma imagem…".
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { artefatosComAnatomia, pediuOutroArtefato } from "@/lib/agent/anatomiaDoTurno";
import { mensagemDeFalha } from "@/lib/studio/falhaArtefato";
import { pickStudioKind } from "@/lib/agent/aura-harness";

const ler = (p: string) => readFileSync(path.resolve(__dirname, "../..", p), "utf8");
const coracao = { nome: "heart" };

describe("#883 · pedir IMAGEM pelo nome não vira o 3D", () => {
  it("imagem, ilustração, figura e foto são pedidos pelo nome", () => {
    for (const p of ["faça uma imagem do coração humano", "crie uma ilustração do pulmão", "quero uma figura do fêmur", "me manda uma foto do rim"]) {
      expect(pediuOutroArtefato(p), p).toBe(true);
    }
  });

  it("a imagem pedida fica; o 3D não entra no lugar", () => {
    const r = artefatosComAnatomia({ artefatos: [{ studioKind: "image", title: "coração" } as never], objetivo: "faça uma imagem do coração humano", estrutura: coracao });
    expect(r).toEqual([{ studioKind: "image", title: "coração" }]);
  });

  it("sem pedir imagem, a peça do atlas continua: 'desenhe o pulmão', 'como funciona o coração?', 'fotossíntese' não é foto", () => {
    expect(pediuOutroArtefato("desenhe o pulmão")).toBe(false);
    expect(pediuOutroArtefato("desenhe a anatomia do coração humano")).toBe(false);
    expect(pediuOutroArtefato("me explica a fotossíntese")).toBe(false);
    const r = artefatosComAnatomia({ artefatos: [{ studioKind: "image", title: "x" } as never], objetivo: "como funciona o coração?", estrutura: coracao });
    expect(r).toEqual([{ studioKind: "anatomia", title: "heart" }]);
  });
});

describe("#883 · gerador fora do ar: o aluno sabe, e não é mandado tentar de novo", () => {
  it("gerador recusando ou indisponível vira 'fora do ar', com uma alternativa; desligado de propósito vira 'desligada'", () => {
    for (const motivo of [
      "Não consegui gerar a imagem: 403: This API method requires billing to be enabled.",
      "Geração de imagem indisponível agora.",
    ]) {
      const r = mensagemDeFalha("image", motivo);
      expect(r.texto, motivo).toBe("A geração de imagem está fora do ar agora. Se quiser, peça um diagrama ou um mapa mental do mesmo assunto.");
      expect(r.texto).not.toMatch(/tentar de novo|403/);
      expect(r.tecnico).toBeTruthy();
    }
    const d = mensagemDeFalha("image", "Não consegui gerar a imagem: a geração de imagem está desligada");
    expect(d.texto).toBe("A geração de imagem está desligada. Se quiser, peça um diagrama ou um mapa mental do mesmo assunto.");
    // voz fora do ar citando "desligado" continua "fora do ar": o motor de voz volta, não foi desligado de propósito
    expect(mensagemDeFalha("podcast", "Síntese de voz do podcast falhou: voz indisponível (motor local: desligado)").texto).toBe("A geração de podcast está fora do ar agora.");
  });

  it("podcast e vídeo também; um erro passageiro continua com 'tentar de novo'", () => {
    expect(mensagemDeFalha("podcast", "403 billing").texto).toBe("A geração de podcast está fora do ar agora.");
    expect(mensagemDeFalha("image", "fetch failed").texto).toBe("Não consegui desenhar essa imagem agora. Pode tentar de novo.");
    expect(mensagemDeFalha("diagram", "403 billing").texto).toBe("Não consegui desenhar esse diagrama agora. Pode tentar de novo.");
  });
});

describe("#883 · o texto do pedido de imagem não fala de 'instruções nos documentos'", () => {
  it("o prompt do turno explica que a imagem é feita por outra ferramenta", () => {
    const h = ler("lib/agent/aura-harness.ts");
    expect(h).toMatch(/A imagem é desenhada por outra ferramenta, depois deste texto/);
    expect(h).toMatch(/Nunca diga que os documentos não têm instruções para criar a imagem/);
  });

  it("com a geração desligada, o prompt do turno avisa que sai um diagrama no lugar", () => {
    const h = ler("lib/agent/aura-harness.ts");
    expect(h).toMatch(/a Zaeon não gera imagens: no lugar sai um DIAGRAMA/);
    expect(ler("app/api/studio/image/route.ts")).toMatch(/A geração de imagem está desligada/);
  });
});

describe("#883 · revisão do PR #884", () => {
  it("plurais (figuras, fotos, fotografias) também são pedido de imagem e não viram o 3D", () => {
    for (const p of ["quero figuras do coração", "me manda fotos do rim", "fotografias do pulmão"]) {
      expect(pediuOutroArtefato(p), p).toBe(true);
      expect(artefatosComAnatomia({ artefatos: [{ studioKind: "image", title: "x" } as never], objetivo: p, estrutura: coracao }).map((a) => a.studioKind), p).toEqual(["image"]);
    }
  });

  it("'foto' é pedido de imagem (hoje vira diagrama: a geração está desligada); 'fotossíntese' não", () => {
    expect(pickStudioKind("me manda uma foto do rim")).toBe("diagram");
    expect(pickStudioKind("fotos de vulcões")).toBe("diagram");
    expect(pickStudioKind("resuma a fotossíntese")).toBe("guide");
  });

  it("vídeo sem nenhuma cena por causa da imagem mostra 'desligada', não 'tente de novo'", () => {
    const m = mensagemDeFalha("video", "Nenhuma cena pôde ser gerada: a geração de imagem está desligada");
    expect(m.texto).toBe("A geração de vídeo está desligada.");
    expect(ler("lib/studio/video-pipeline.ts")).toContain("Nenhuma cena pôde ser gerada: ${motivo}");
    expect(ler("app/api/studio/video/route.ts")).toMatch(/A geração de vídeo está desligada/);
  });

  it("o diagnóstico do Studio testa a voz da casa e diz que a imagem está desligada, sem falar com provedor de fora", () => {
    const diag = ler("app/api/studio/diag/route.ts");
    expect(diag).toContain("sintetizarVoz");
    expect(diag).toContain("IMAGEM_DESLIGADA");
    expect(diag).not.toMatch(/google-auth-library|vertexCredentials|hf-image|gemini/i);
  });
});
