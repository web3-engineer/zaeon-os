import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ALCANCE_VOZ, criarDetectorDeFala, escolherPares, LIMIAR_FALA, nivelDaOnda, quemFala, vozAtiva } from "./vozProximidade";
import { DISTANCIA } from "@/lib/cyber/audio";

const eu = { x: 0, y: 0, z: 0 };
const em = (id: string, x: number, y = 0, z = 0) => ({ id, x, y, z });

describe("com quem conectar a voz", () => {
  it("só quem está dentro do alcance, do mais perto pro mais longe", () => {
    expect(escolherPares(eu, [em("longe", 80), em("b", 12), em("a", 4)], [])).toEqual(["a", "b"]);
  });
  it("a altura conta: no andar de cima, longe", () => {
    expect(escolherPares(eu, [em("cima", 2, 40)], [])).toEqual([]);
  });
  it("folga na borda: quem já está conectado só sai depois de `sai`", () => {
    const naFolga = (ALCANCE_VOZ.entra + ALCANCE_VOZ.sai) / 2;
    expect(escolherPares(eu, [em("a", naFolga)], [])).toEqual([]);          // não entra
    expect(escolherPares(eu, [em("a", naFolga)], ["a"])).toEqual(["a"]);    // mas quem estava fica
    expect(escolherPares(eu, [em("a", ALCANCE_VOZ.sai + 1)], ["a"])).toEqual([]);
  });
  it("teto: abro no máximo `max`, os mais próximos", () => {
    const muitos = Array.from({ length: 12 }, (_, i) => em(`p${String(i).padStart(2, "0")}`, 2 + i));
    const r = escolherPares(eu, muitos, []);
    expect(r).toHaveLength(ALCANCE_VOZ.max);
    expect(r).toEqual(muitos.slice(0, ALCANCE_VOZ.max).map((m) => m.id));
  });
  it("o teto não derruba quem já está conectado (o outro lado me escolheu)", () => {
    const muitos = Array.from({ length: 8 }, (_, i) => em(`p${i}`, 2 + i));
    const r = escolherPares(eu, muitos, muitos.map((m) => m.id));
    expect(r).toHaveLength(8);
  });
  it("com o teto cheio de conectados, ninguém novo entra", () => {
    const conectados = Array.from({ length: ALCANCE_VOZ.max }, (_, i) => em(`c${i}`, 10 + i));
    const r = escolherPares(eu, [...conectados, em("novo", 1)], conectados.map((c) => c.id));
    expect(r).not.toContain("novo");
  });
  it("empate de distância: ordem estável pelo id; posição quebrada fica de fora", () => {
    expect(escolherPares(eu, [em("b", 5), em("a", 5), { id: "x", x: NaN, y: 0, z: 0 }], [])).toEqual(["a", "b"]);
  });
  it("a conexão abre antes de dar pra ouvir (o áudio posicional some aos 28 m)", () => {
    expect(ALCANCE_VOZ.entra).toBeGreaterThanOrEqual(DISTANCIA.voz.max);
    expect(ALCANCE_VOZ.sai).toBeGreaterThan(ALCANCE_VOZ.entra);
  });
});

describe("está falando?", () => {
  it("nível da onda: silêncio = 0, onda cheia = 1", () => {
    expect(nivelDaOnda(new Uint8Array(64).fill(128))).toBe(0);
    expect(nivelDaOnda(Uint8Array.from({ length: 64 }, (_, i) => (i % 2 ? 255 : 0)))).toBeGreaterThan(0.98);
    expect(nivelDaOnda([])).toBe(0);
  });
  it("liga na hora, e só desliga depois de ficar quieto por `segura`", () => {
    const d = criarDetectorDeFala();
    expect(d.passo(0.01, 0)).toBe(false);
    expect(d.passo(LIMIAR_FALA.liga + 0.01, 100)).toBe(true);
    expect(d.passo(0, 100 + LIMIAR_FALA.segura - 1)).toBe(true);     // pausa entre palavras
    expect(d.passo(0, 100 + LIMIAR_FALA.segura)).toBe(false);
  });
  it("som fraco (entre os limiares) mantém, mas não começa", () => {
    const meio = (LIMIAR_FALA.liga + LIMIAR_FALA.desliga) / 2, d = criarDetectorDeFala();
    expect(d.passo(meio, 0)).toBe(false);
    d.passo(0.2, 10);
    expect(d.passo(meio, 5000)).toBe(true);
    d.zerar();
    expect(d.passo(meio, 5001)).toBe(false);
  });
});

describe("o indicador", () => {
  it("só quem fala e está perto, até 4, do mais perto", () => {
    const v = [{ id: "a", nome: "Ana", d: 20, falando: true }, { id: "b", nome: "Bia", d: 5, falando: true }, { id: "c", nome: "Caio", d: 3, falando: false }, { id: "d", nome: "Davi", d: 90, falando: true }];
    expect(quemFala(v)).toEqual([{ id: "b", nome: "Bia" }, { id: "a", nome: "Ana" }]);
  });
  it("mudo ainda é voz ativa (ouve); desligada não", () => {
    expect(vozAtiva("muda")).toBe(true); expect(vozAtiva("aberta")).toBe(true);
    expect(vozAtiva("desligada")).toBe(false); expect(vozAtiva("pedindo")).toBe(false); expect(vozAtiva("sem-microfone")).toBe(false);
  });
});

describe("nada é gravado", () => {
  it("o módulo de voz não usa gravador nem manda áudio pra servidor", () => {
    const voz = readFileSync("components/cyber/Voz.ts", "utf8");
    expect(voz).not.toMatch(/MediaRecorder|captureStream|new Blob|fetch\(/);
  });
});
