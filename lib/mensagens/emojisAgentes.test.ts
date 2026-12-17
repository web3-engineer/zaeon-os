import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { EMOJIS_AGENTES, codigoNoTexto, ehEmojiAgente, emojiAgente, figurinhasSoltas, partesDoTexto, soFigurinhas, temFigurinha, textoLegivel, textoParaIA, textoDaPrevia } from "./emojisAgentes";
import { alternarReacao, ehReacao, lerReacoes, reacoesParaWire } from "./acoes";

describe("#981 — figurinhas dos agentes", () => {
  it("são 21: 5 agentes × 4 caras, mais a Zaeon brava", () => {
    expect(EMOJIS_AGENTES).toHaveLength(21);
    expect(EMOJIS_AGENTES.filter((e) => e.agente === "zaeon").map((e) => e.cara)).toEqual(["adorei", "não entendi", "pensando", "mandou bem", "brava"]);
    expect(new Set(EMOJIS_AGENTES.map((e) => e.codigo)).size).toBe(21);
    expect(emojiAgente("teo-pensando")?.rotulo).toBe("Téo: pensando");
    expect(codigoNoTexto(emojiAgente("aura-adorei")!)).toBe(":aura-adorei:");
  });

  it("as 21 imagens existem, 96×96 e com fundo transparente (geradas por scripts/emojis-agentes.mjs)", () => {
    for (const e of EMOJIS_AGENTES) {
      const b = fs.readFileSync(path.join(process.cwd(), "public", e.src));
      expect(b.subarray(0, 4).toString()).toBe("RIFF");
      expect(b.subarray(8, 12).toString()).toBe("WEBP");
      // VP8X com o bit de transparência (alpha) ligado
      expect(b.subarray(12, 16).toString()).toBe("VP8X");
      expect(b[20] & 0x10).toBe(0x10);
      expect(1 + b.readUIntLE(24, 3)).toBe(96);
      expect(1 + b.readUIntLE(27, 3)).toBe(96);
      expect(b.length).toBeLessThan(8 * 1024);
    }
  });

  it("só os códigos da lista viram figurinha; o resto continua texto", () => {
    expect(partesDoTexto("Passei! :aura-adorei: :nina-mandou-bem:")).toEqual([
      { tipo: "texto", texto: "Passei! " },
      { tipo: "figurinha", emoji: emojiAgente("aura-adorei") },
      { tipo: "texto", texto: " " },
      { tipo: "figurinha", emoji: emojiAgente("nina-mandou-bem") },
    ]);
    expect(partesDoTexto("hora 10:30: ok :aura-xyz: :pizza:")).toEqual([{ tipo: "texto", texto: "hora 10:30: ok :aura-xyz: :pizza:" }]);
    expect(temFigurinha("oi")).toBe(false);
    expect(temFigurinha("oi :zaeon-brava:")).toBe(true);
  });

  it("mensagem só com 1 a 3 figurinhas fica grande", () => {
    expect(soFigurinhas(":aura-adorei:")).toBe(true);
    expect(soFigurinhas(" :aura-adorei: :caio-pensando:\n:teo-adorei: ")).toBe(true);
    expect(soFigurinhas(":aura-adorei::aura-adorei::aura-adorei::aura-adorei:")).toBe(false);
    expect(soFigurinhas("oi :aura-adorei:")).toBe(false);
    expect(soFigurinhas("")).toBe(false);
  });

  it("onde só cabe texto, o código vira \"[Aura: adorei]\"", () => {
    expect(textoLegivel("Passei! :aura-adorei:")).toBe("Passei! [Aura: adorei]");
    expect(textoLegivel(":zaeon-brava: :nada-aqui:")).toBe("[Zaeon: brava] :nada-aqui:");
  });

  it("reação: aceita as figurinhas (sem os dois-pontos) e continua uma por pessoa", () => {
    expect(ehReacao("aura-adorei")).toBe(true);
    expect(ehReacao(":aura-adorei:")).toBe(false);
    expect(ehReacao("aura-xyz")).toBe(false);
    expect(ehEmojiAgente("👍")).toBe(false);
    let r = alternarReacao({}, "👍", "u1");
    r = alternarReacao(r, "zaeon-brava", "u1"); // troca o 👍 pela figurinha
    r = alternarReacao(r, "zaeon-brava", "u2");
    expect(reacoesParaWire(r)).toEqual([{ emoji: "zaeon-brava", quem: ["u1", "u2"] }]);
    expect(lerReacoes({ "caio-adorei": ["u1"], "pizza": ["u2"], "👍": ["u3"] })).toEqual({ "caio-adorei": ["u1"], "👍": ["u3"] });
    // a ordem: os 5 de sempre primeiro, depois as figurinhas
    expect(reacoesParaWire({ "nina-pensando": ["a"], "❓": ["b"] }).map((x) => x.emoji)).toEqual(["❓", "nina-pensando"]);
  });
});

describe("#983 — figurinhas soltas e a IA", () => {
  it("as 21 figurinhas grandes existem, 192×192, com fundo transparente e menos de 16 KB", () => {
    for (const e of EMOJIS_AGENTES) {
      expect(e.srcGrande).toBe(`/emojis/agentes/grande/${e.codigo}.webp`);
      const b = fs.readFileSync(path.join(process.cwd(), "public", e.srcGrande));
      expect(b.subarray(12, 16).toString()).toBe("VP8X");
      expect(b[20] & 0x10).toBe(0x10);
      expect(1 + b.readUIntLE(24, 3)).toBe(192);
      expect(1 + b.readUIntLE(27, 3)).toBe(192);
      expect(b.length).toBeLessThan(16 * 1024);
    }
  });

  it("figurinhasSoltas: só quando a mensagem é só figurinha (1 a 3)", () => {
    expect(figurinhasSoltas(":aura-adorei:").map((e) => e.codigo)).toEqual(["aura-adorei"]);
    expect(figurinhasSoltas(" :zaeon-brava: :teo-pensando: ").map((e) => e.codigo)).toEqual(["zaeon-brava", "teo-pensando"]);
    expect(figurinhasSoltas("passei :aura-adorei:")).toEqual([]);
    expect(figurinhasSoltas(":pizza:")).toEqual([]);
    expect(figurinhasSoltas(":aura-adorei: :aura-adorei: :aura-adorei: :aura-adorei:")).toEqual([]);
  });

  it("textoParaIA: a IA lê que é uma figurinha, com o artigo certo", () => {
    expect(textoParaIA(":aura-adorei:")).toBe("[figurinha da Aura: adorei]");
    expect(textoParaIA("oi :caio-mandou-bem: e :teo-nao-entendi:")).toBe("oi [figurinha do Caio: mandou bem] e [figurinha do Téo: não entendi]");
    expect(textoParaIA("10:30: :pizza:")).toBe("10:30: :pizza:");
    // a prévia e o copiar continuam curtos
    expect(textoLegivel(":aura-adorei:")).toBe("[Aura: adorei]");
  });
});

describe("#983 PR 2 · textoDaPrevia (achado K)", () => {
  it("só figurinha vira Figurinha; texto com figurinha no meio continua legível", () => {
    expect(textoDaPrevia(":aura-adorei:")).toBe("Figurinha");
    expect(textoDaPrevia(":aura-adorei: :caio-pensando:")).toBe("Figurinhas");
    expect(textoDaPrevia("oi :aura-adorei:")).toBe("oi [Aura: adorei]");
    expect(textoDaPrevia("oi")).toBe("oi");
  });
});
