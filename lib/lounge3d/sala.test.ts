import { describe, it, expect } from "vitest";
import { sanitizarTexto, sanitizarNota, sanitizarArtefato, lerConteudo, aplicarOps, admitir, moverRelativoCamera, interpolar, sanitizarPresenca, notaDoPonto, MAPA } from "@/lib/lounge3d/sala";
import { lerPontos, empurrarPontos, removerPonto, pontosDaResposta, MAX_PONTOS } from "@/lib/lounge3d/pontos";
import { LIMITE_SALA, MAX_NOTAS, MAX_TEXTO_CHAT, corDoUsuario, salaIdDeCanal, canalSala } from "@/lib/lounge3d/tipos";

const OID = "0123456789abcdef01234567";

describe("sanitização (XSS/lixo nunca chega ao DOM)", () => {
  it("texto: tira controle e zero-width, apara, teto", () => {
    expect(sanitizarTexto("  olá\u0000​ mundo    ", 50)).toBe("olá mundo");
    expect(sanitizarTexto("x".repeat(600), MAX_TEXTO_CHAT).length).toBe(MAX_TEXTO_CHAT);
    expect(sanitizarTexto(42, 10)).toBe("");
  });
  it("nota: id/coords válidos obrigatórios; kind default; autorId só ObjectId; texto cortado", () => {
    expect(sanitizarNota({ id: "n1", x: 1, z: 2, text: "<img onerror=alert(1)>" })).toMatchObject({ kind: "nota", src: "Você", text: "<img onerror=alert(1)>" }); // guardado como TEXTO; a UI usa textContent
    expect(sanitizarNota({ id: "bad id", x: 1, z: 2 })).toBeNull();
    expect(sanitizarNota({ id: "n1", x: "1", z: 2 })).toBeNull();
    expect(sanitizarNota({ id: "n1", x: 9999, z: 0, autorId: "zz", kind: "do chat" })!).toMatchObject({ x: 400, kind: "do chat" });
    expect(sanitizarNota({ id: "n1", x: 0, z: 0, autorId: OID })!.autorId).toBe(OID);
  });
  it("artefato: só tipos conhecidos; url só http(s)", () => {
    expect(sanitizarArtefato({ id: "a", type: "bomba", x: 0, z: 0 })).toBeNull();
    expect(sanitizarArtefato({ id: "a", type: "imagem", x: 0, z: 0, data: { url: "javascript:alert(1)", titulo: "t" } })!.data).toEqual({ titulo: "t" });
    expect(sanitizarArtefato({ id: "a", type: "imagem", x: 0, z: 0, data: { url: "https://x.y/z.png" } })!.data!.url).toBe("https://x.y/z.png");
  });
  it("lerConteudo: string JSON, objeto ou lixo → sala válida", () => {
    expect(lerConteudo("{nope")).toEqual({ notes: [], artifacts: [] });
    // o som da NAVE e o RITUAL do dono (lib/cyber/ritual) vivem no conteúdo também — e sobrevivem às edições de notas
    const c = lerConteudo({ notes: [], artifacts: [], somNave: { faixas: [{ id: "f1aaaaaa", nome: "n", arq: "lm_00000000000000000000.mp3", dur: 5, deId: "d" }], estado: { i: 0, tocando: true, desde: 1, pos: 0 } }, ritual: { tempestade: 1700000000000, droids: true } });
    expect(c.somNave?.faixas).toHaveLength(1); expect(c.ritual).toEqual({ tempestade: 1700000000000, droids: true, veu: 0, nave: false });
    expect(lerConteudo({ ritual: { tempestade: 0, droids: false } }).ritual).toBeUndefined();
    const dep = aplicarOps(c, { upsertNotes: [{ id: "z", x: 0, z: 0, text: "z" }] }); expect(dep.somNave).toEqual(c.somNave); expect(dep.ritual).toEqual(c.ritual);
    expect(lerConteudo(JSON.stringify({ notes: [{ id: "n", x: 0, z: 0, text: "a" }, null], artifacts: [{ id: "m", type: "molecula", x: 1, z: 1 }] })).notes).toHaveLength(1);
  });
});

describe("aplicarOps (por item, tetos)", () => {
  const base = lerConteudo({ notes: [{ id: "a", x: 0, z: 0, text: "A" }, { id: "b", x: 0, z: 0, text: "B" }], artifacts: [] });
  it("upsert do mesmo id substitui; novo entra no fim; remove sai; ids de outros não são tocados", () => {
    const r = aplicarOps(base, { upsertNotes: [{ id: "b", x: 1, z: 1, text: "B2" }, { id: "c", x: 2, z: 2, text: "C" }], removeNotes: ["a"] });
    expect(r.notes.map((n) => [n.id, n.text])).toEqual([["b", "B2"], ["c", "C"]]);
  });
  it("remover e inserir o mesmo id na mesma op → removido vence; teto de notas", () => {
    expect(aplicarOps(base, { upsertNotes: [{ id: "z", x: 0, z: 0, text: "z" }], removeNotes: ["z"] }).notes.some((n) => n.id === "z")).toBe(false);
    const muitas = [...Array(MAX_NOTAS + 20)].map((_, i) => ({ id: `n${i}`, x: 0, z: 0, text: "x" }));
    expect(aplicarOps({ notes: [], artifacts: [] }, { upsertNotes: muitas }).notes).toHaveLength(MAX_NOTAS);
  });
});

describe("admissão ≤ LIMITE_SALA", () => {
  it("cheia → o próximo é recusado; quem já está dentro reconecta", () => {
    const cheia = Array.from({ length: LIMITE_SALA }, (_, i) => String(i + 1));
    expect(admitir(cheia, "novo")).toEqual({ ok: false, motivo: "cheia" });
    expect(admitir(cheia, "3")).toEqual({ ok: true });
    expect(admitir(cheia.slice(0, LIMITE_SALA - 1), "novo")).toEqual({ ok: true });
    expect(LIMITE_SALA).toBe(40);   // (o MUNDO: todo mundo na mesma sala)
  });
});

describe("movimento e interpolação", () => {
  it("WASD relativo à câmera: com az=0, W (iz=-1) anda em -z; az=π/2 gira", () => {
    expect(moverRelativoCamera(0, 0, 0)).toBeNull();
    const w = moverRelativoCamera(0, -1, 0)!; expect(w.wx).toBeCloseTo(0); expect(w.wz).toBeCloseTo(-1);
    const w2 = moverRelativoCamera(0, -1, Math.PI / 2)!; expect(w2.wx).toBeCloseTo(-1); expect(Math.abs(w2.wz)).toBeLessThan(1e-9);
    const d = moverRelativoCamera(1, -1, 0)!; expect(Math.hypot(d.wx, d.wz)).toBeCloseTo(1);
  });
  it("interpolar aproxima sem passar do alvo e gira pelo menor arco", () => {
    const r = interpolar({ x: 0, z: 0, facing: 3 }, { x: 1, z: 0, facing: -3 }, 0.05);
    expect(r.x).toBeGreaterThan(0); expect(r.x).toBeLessThan(1); expect(r.moving).toBe(true);
    expect(r.facing).toBeGreaterThan(3); // vai por 3 → π → -3 (menor arco), não por zero
    const parado = interpolar({ x: 1, z: 1, facing: 0 }, { x: 1, z: 1, facing: 0 }, 0.05);
    expect(parado.moving).toBe(false);
  });
  it("presença da rede: só userId ObjectId + números; cor validada", () => {
    expect(sanitizarPresenca({ userId: "x", x: 0, z: 0, facing: 0 })).toBeNull();
    { const u = "a".repeat(24), ok = sanitizarPresenca({ userId: u, x: 0, z: 0, facing: 0, carro: { c: 0, y: 451, yaw: 0.5 }, carroLargado: { c: 0, x: 5, y: 450, z: -500, yaw: 0 } });   // (o carro 0 = o da praça — o único, sem os da Zaeon)
      expect(ok?.carro).toEqual({ c: 0, y: 451, yaw: 0.5 }); expect(ok?.carroLargado).toEqual({ c: 0, x: 5, y: 450, z: -500, yaw: 0 });
      const lixo = sanitizarPresenca({ userId: u, x: 0, z: 0, facing: 0, carro: { c: 999, y: 1, yaw: 0 }, carroLargado: "x" });
      expect(lixo?.carro).toBeUndefined(); expect(lixo?.carroLargado).toBeUndefined(); }   // (o CARRO voador: só índice que existe)
    expect(sanitizarPresenca({ userId: OID, x: 1, z: 2, facing: 0.5, color: "red", name: "<b>" })).toMatchObject({ color: "#4aa3ff", name: "<b>" });
  });
});

describe("ponte chat → nota", () => {
  const mem = () => { const d: Record<string, string> = {}; return { getItem: (k: string) => d[k] ?? null, setItem: (k: string, v: string) => { d[k] = v; } }; };
  it("pontosDaResposta: até 4 (2 conceitos + 2 passos), com scopeId e ids estáveis", () => {
    const ps = pontosDaResposta("t1", "m1", { nucleo: "n", conceitos: ["A", "B", "C"], proximos_passos: ["p1", "p2", "p3"] });
    expect(ps).toHaveLength(4); expect(ps[0]).toMatchObject({ id: "m1:k:0", scopeId: "t1", titulo: "A", texto: "n" }); expect(ps[2]!.titulo).toBe("Próximo passo");
    expect(pontosDaResposta("t1", "m2", { nucleo: "" })).toEqual([]);
  });
  it("fila local: empurra sem duplicar, remove, teto", () => {
    const a = mem();
    empurrarPontos([{ id: "1", scopeId: "t", texto: "x", ts: 1 }], a);
    empurrarPontos([{ id: "1", scopeId: "t", texto: "x", ts: 1 }, { id: "2", scopeId: "t", texto: "y", ts: 2 }], a);
    expect(lerPontos(a).map((p) => p.id)).toEqual(["1", "2"]);
    expect(removerPonto("1", a).map((p) => p.id)).toEqual(["2"]);
    empurrarPontos([...Array(MAX_PONTOS + 5)].map((_, i) => ({ id: `z${i}`, scopeId: "t", texto: "x", ts: i })), a);
    expect(lerPontos(a)).toHaveLength(MAX_PONTOS);
    expect(lerPontos({ getItem: () => "{broken" })).toEqual([]);
  });
  it("notaDoPonto nasce perto do avatar como 'do chat' com scopeId", () => {
    const n = notaDoPonto({ id: "m1:k:0", scopeId: "t1", titulo: "pH", texto: "medir em CaCl2", ts: 1 }, { x: 2, z: 3 }, OID);
    expect(n).toMatchObject({ id: "c_m1:k:0", kind: "do chat", src: "Aura", scopeId: "t1", autorId: OID, x: 2.7, z: 2.5 });
    expect(n.text).toBe("pH\nmedir em CaCl2");
  });
});

describe("canal e cor", () => {
  it("nome do canal e parse; cor determinística", () => {
    expect(salaIdDeCanal(canalSala(OID))).toBe(OID);
    expect(salaIdDeCanal("presence-lounge3d-zzz")).toBeNull();
    expect(corDoUsuario(OID)).toBe(corDoUsuario(OID)); expect(corDoUsuario(OID)).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("presença: `sit` só é true quando é exatamente true (cyberespaço)", () => {
    const base = { userId: "a".repeat(24), name: "Ana", color: "#4aa3ff", x: 1, z: 2, facing: 0 };
    expect(sanitizarPresenca({ ...base, sit: true })?.sit).toBe(true);
    expect(sanitizarPresenca({ ...base, sit: "true" })?.sit).toBe(false);
    expect(sanitizarPresenca(base)?.sit).toBe(false);
  });

  it("presença: ceu/voo (cidade e nave) só com valores válidos", () => {
    const base = { userId: "a".repeat(24), name: "Ana", color: "#4aa3ff", x: 1, z: 2, facing: 0 };
    expect(sanitizarPresenca({ ...base, ceu: true })?.ceu).toBe(true);
    expect(sanitizarPresenca({ ...base, ceu: 1 })?.ceu).toBe(false);
    expect(sanitizarPresenca({ ...base, voo: { y: 120, yaw: 1 } })?.voo).toEqual({ y: 120, yaw: 1 });
    expect(sanitizarPresenca({ ...base, voo: { y: 9999, yaw: 1 } })?.voo).toEqual({ y: MAPA.alt, yaw: 1 });   // teto
    expect(sanitizarPresenca({ ...base, voo: { y: "alto" } })?.voo).toBeUndefined();
    expect(sanitizarPresenca({ ...base, voo: "x" })?.voo).toBeUndefined();
    // moto voadora (qualquer um): vaga válida passa; lixo some
    expect(sanitizarPresenca({ ...base, moto: { s: 5, y: 231, yaw: 0.5 } })?.moto).toEqual({ s: 5, y: 231, yaw: 0.5 });
    expect(sanitizarPresenca({ ...base, moto: { s: 99, y: 1, yaw: 0 } })?.moto).toBeUndefined();
  });

  it("presença: jet (voando de mochila a jato) só número, com teto", () => {
    const base = { userId: "a".repeat(24), name: "Ana", color: "#4aa3ff", x: 1, z: 2, facing: 0 };
    expect(sanitizarPresenca({ ...base, jet: 12.5 })?.jet).toBe(12.5);
    expect(sanitizarPresenca({ ...base, jet: 9999 })?.jet).toBe(MAPA.alt);
    expect(sanitizarPresenca({ ...base, jet: "alto" })?.jet).toBeUndefined();
    expect(sanitizarPresenca(base)?.jet).toBeUndefined();
    expect(sanitizarPresenca({ ...base, alt: 193.2 })?.alt).toBe(193.2);   // em pé no dorso da nave
    expect(sanitizarPresenca({ ...base, alt: "x" })?.alt).toBeUndefined();
  });

  it("presença: naveParada (nave pousada fora do hangar) só com números válidos, com limites", () => {
    const base = { userId: "a".repeat(24), name: "Ana", color: "#4aa3ff", x: 1, z: 2, facing: 0 };
    expect(sanitizarPresenca({ ...base, naveParada: { x: 24, y: 0, z: 24, yaw: 1 } })?.naveParada).toEqual({ x: 24, y: 0, z: 24, yaw: 1 });
    expect(sanitizarPresenca({ ...base, naveParada: { x: 99999, y: 99999, z: -99999, yaw: 0 } })?.naveParada).toEqual({ x: MAPA.coord, y: MAPA.alt, z: -MAPA.coord, yaw: 0 });
    // a nave na doca da Zaeon mega (z ≈ −300…−800, y ≈ 450): não pode ser puxada pro mapa antigo
    expect(sanitizarPresenca({ ...base, naveParada: { x: 40, y: 452.5, z: -790, yaw: 1 } })?.naveParada).toEqual({ x: 40, y: 452.5, z: -790, yaw: 1 });
    expect(sanitizarPresenca({ ...base, x: -394, z: -790, alt: 550, moto: { s: 4, y: 452, yaw: 0 } })).toMatchObject({ x: -394, z: -790, alt: 550, moto: { s: 4, y: 452 } });
    expect(sanitizarPresenca({ ...base, naveParada: { x: 1, y: 0, z: "a", yaw: 0 } })?.naveParada).toBeUndefined();
    expect(sanitizarPresenca({ ...base, naveParada: true })?.naveParada).toBeUndefined();
  });
});

describe("skin da nave (coworking vivo)", () => {
  it("lerConteudo: só skin que existe; lixo some", () => {
    expect(lerConteudo(JSON.stringify({ skinNave: "agradavel" })).skinNave).toBe("agradavel");
    expect(lerConteudo(JSON.stringify({ skinNave: "rosa" })).skinNave).toBeUndefined();
    expect(lerConteudo(JSON.stringify({ skinNave: 3 })).skinNave).toBeUndefined();
    expect("skinNave" in lerConteudo("{}")).toBe(false);
  });
  it("aplicarOps: editar notas não apaga a skin; a operação com skin válida troca; inválida mantém", () => {
    const base = lerConteudo(JSON.stringify({ skinNave: "agradavel" }));
    expect(aplicarOps(base, {}).skinNave).toBe("agradavel");
    expect(aplicarOps(base, { skinNave: "tron" }).skinNave).toBe("tron");
    expect(aplicarOps(base, { skinNave: "<script>" }).skinNave).toBe("agradavel");
    expect("skinNave" in aplicarOps(lerConteudo("{}"), {})).toBe(false);
  });
});
