import { describe, expect, it } from "vitest";
import { BANCADA_DO_LED } from "@/lib/estudo/exemploLed";
import { arrumar, fio } from "./arranjo";
import { acharPino, catalogoParaOPedido, ehTipo, NOMES, pinosDe, tamanhoDe } from "./catalogo";
import pacote from "@wokwi/elements/package.json";
import gerado from "./catalogo.gerado.json";
import { TAGS, type TipoDePeca } from "./pecas";
import { ehDadosDaMontagem, rotuloDaPeca } from "./tipos";
import { falaDeMontagem, montagemLigada, validarMontagem } from "./validar";

const TIPOS = Object.keys(TAGS) as TipoDePeca[];
const SEMAFORO = {
  pecas: [{ id: "uno", tipo: "arduino-uno" }, { id: "R1", tipo: "resistor", valor: 220 }, { id: "led1", tipo: "led", cor: "Vermelho", nome: "LED vermelho" }],
  ligacoes: [{ de: "uno:D13", para: "r1:1" }, { de: "r1:2", para: "led1:a", cor: "amarelo" }, { de: "led1:C", para: "uno:GND" }],
  explica: "Veja o resistor antes do LED.",
};

describe("o catálogo fechado", () => {
  it("toda peça tem desenho, nome, pinos e tamanho, e o arquivo gerado é da versão instalada do pacote", () => {
    expect(gerado.versao).toBe(pacote.version);
    expect(Object.keys(gerado.pecas).sort()).toEqual([...TIPOS].sort());
    for (const t of TIPOS) {
      expect(ehTipo(t), t).toBe(true);
      expect(TAGS[t]).toMatch(/^wokwi-[a-z0-9-]+$/);
      expect(NOMES[t], t).toBeTruthy();
      expect(pinosDe(t).length, t).toBeGreaterThan(0);
      expect(new Set(pinosDe(t)).size, t).toBe(pinosDe(t).length);
      expect(tamanhoDe(t).largura * tamanhoDe(t).altura, t).toBeGreaterThan(100);
    }
    expect(ehTipo("bomba")).toBe(false);
    expect(ehTipo("constructor")).toBe(false);
  });
  it("acha o pino como a IA costuma escrever, e não inventa", () => {
    expect(acharPino("arduino-uno", "13")).toBe("13");
    expect(acharPino("arduino-uno", "D13")).toBe("13");
    expect(acharPino("arduino-uno", "gnd")).toBe("GND.1");
    expect(acharPino("arduino-uno", "a0")).toBe("A0");
    expect(acharPino("esp32", "2")).toBe("D2");
    expect(acharPino("esp32", "3.3V")).toBe("3V3");
    expect(acharPino("led", "a")).toBe("A");
    expect(acharPino("botao", "1")).toBe("1.l");
    expect(acharPino("servo", "VCC")).toBe("V+");
    expect(acharPino("arduino-uno", "D99")).toBeUndefined();
    expect(acharPino("led", "anodo")).toBeUndefined();
  });
  it("o pedido à IA lista todas as peças com os pinos", () => {
    const c = catalogoParaOPedido();
    expect(c.split("\n")).toHaveLength(TIPOS.length);
    expect(c).toContain("- led (LED): A C");
    expect(c).toContain("- arduino-uno (Arduino Uno): ");
  });
});

describe("a validação da montagem", () => {
  it("aceita o circuito, acerta os pinos e dá cor aos fios", () => {
    const r = validarMontagem(SEMAFORO);
    if (!r.ok) throw new Error(r.motivo);
    expect(r.dados.pecas).toEqual([{ id: "uno", tipo: "arduino-uno", nome: "Arduino Uno" }, { id: "r1", tipo: "resistor", nome: "Resistor", valor: 220 }, { id: "led1", tipo: "led", nome: "LED vermelho", cor: "red" }]);
    expect(r.dados.ligacoes).toEqual([{ de: "uno:13", para: "r1:1", cor: "#f2c744" }, { de: "r1:2", para: "led1:A", cor: "#f2c744" }, { de: "led1:C", para: "uno:GND.1", cor: "#3a3f47" }]);
    expect(r.dados.explica).toBe("Veja o resistor antes do LED.");
    expect(r.escrito).toContain("LED vermelho (C) ligado a Arduino Uno (GND.1)");
    expect(ehDadosDaMontagem(r.dados)).toBe(true);
  });
  it.each([
    ["peça fora do catálogo", { ...SEMAFORO, pecas: [...SEMAFORO.pecas, { id: "x", tipo: "raspberry-pi" }] }, "não está no catálogo"],
    ["pino que a peça não tem", { ...SEMAFORO, ligacoes: [{ de: "uno:D99", para: "r1:1" }] }, "não tem o pino \"D99\"; os pinos dele:"],
    ["ligação com peça que não existe", { ...SEMAFORO, ligacoes: [...SEMAFORO.ligacoes, { de: "led9:A", para: "uno:13" }] }, "não é o id de nenhuma peça"],
    ["peça solta", { ...SEMAFORO, pecas: [...SEMAFORO.pecas, { id: "bz", tipo: "buzzer" }] }, "não está ligada a nada"],
    ["sem placa", { pecas: [{ id: "r1", tipo: "resistor" }, { id: "led1", tipo: "led" }], ligacoes: [{ de: "r1:2", para: "led1:A" }] }, "precisa de uma placa"],
    ["id repetido", { ...SEMAFORO, pecas: [...SEMAFORO.pecas, { id: "led1", tipo: "led" }] }, "duas peças com o id"],
    ["pino ligado nele mesmo", { ...SEMAFORO, ligacoes: [{ de: "uno:13", para: "uno:13" }] }, "nele mesmo"],
    ["sem ligações", { ...SEMAFORO, ligacoes: [] }, "de 1 a 32 ligações"],
    ["peças demais", { pecas: Array.from({ length: 11 }, (_, i) => ({ id: `p${i}`, tipo: "led" })), ligacoes: [{ de: "p0:A", para: "p1:A" }] }, "de 2 a 10 peças"],
    ["lixo", "oi", "precisa de"],
  ])("recusa %s, com o motivo", (_, v, motivo) => {
    const r = validarMontagem(v);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.motivo).toContain(motivo);
  });
  it("ligação repetida entra uma vez só; texto estranho não vira atributo", () => {
    const r = validarMontagem({ ...SEMAFORO, pecas: [SEMAFORO.pecas[0], { id: "r1", tipo: "resistor", valor: "<b>" }, { id: "led1", tipo: "led", cor: "url(x)", nome: "<img src=x>" }], ligacoes: [...SEMAFORO.ligacoes, { de: "r1:1", para: "uno:13", cor: "javascript:" }] });
    if (!r.ok) throw new Error(r.motivo);
    expect(r.dados.ligacoes).toHaveLength(3);
    expect(r.dados.pecas[1]).toEqual({ id: "r1", tipo: "resistor", nome: "Resistor" });
    expect(r.dados.pecas[2]).toEqual({ id: "led1", tipo: "led", nome: "<img src=x>" }); // o nome é só texto (o React escapa); a cor some
    expect(r.dados.ligacoes.every((l) => /^#[0-9a-f]{6}$/.test(l.cor))).toBe(true);
  });
  it("a bancada de exemplo é o que a validação entregaria", () => {
    const r = validarMontagem({ pecas: BANCADA_DO_LED.pecas, ligacoes: BANCADA_DO_LED.ligacoes.map(({ de, para }) => ({ de, para })) });
    if (!r.ok) throw new Error(r.motivo);
    expect(r.dados.ligacoes.map((l) => `${l.de} ${l.para}`)).toEqual(BANCADA_DO_LED.ligacoes.map((l) => `${l.de} ${l.para}`));
    expect(ehDadosDaMontagem(BANCADA_DO_LED)).toBe(true);
  });
  it("só oferece a montagem em lição que monta um circuito com placa; a chave nasce desligada", () => {
    expect(falaDeMontagem("Ligue o LED ao pino 13 com um resistor e um jumper até o GND.", "Piscar um LED com Arduino")).toBe(true);
    expect(falaDeMontagem("O Arduino foi criado na Itália em 2005 para estudantes de design.", "A história do Arduino")).toBe(false);
    expect(falaDeMontagem("O LED e o resistor em série: a lei de Ohm dá a corrente do circuito e a queda em cada pino.", "Lei de Ohm")).toBe(false);
    expect(montagemLigada({})).toBe(false);
    expect(montagemLigada({ ESTUDO_MONTAGEM: "1" })).toBe(true);
  });
  it("o que vem do banco e não é montagem não abre", () => {
    for (const x of [null, {}, { pecas: [], ligacoes: [] }, { pecas: [{ id: "a", tipo: "__proto__", nome: "x" }], ligacoes: [] }, { pecas: BANCADA_DO_LED.pecas, ligacoes: [{ de: "a", para: "b", cor: "red;x" }] }]) expect(ehDadosDaMontagem(x)).toBe(false);
  });
});

describe("a arrumação da bancada", () => {
  const medidas = Object.fromEntries(BANCADA_DO_LED.pecas.map((p) => [p.id, tamanhoDe(p.tipo)]));
  const a = arrumar(BANCADA_DO_LED, medidas);
  it("a placa fica embaixo e cada LED ao lado do seu resistor, na ordem dos pinos", () => {
    const { lugares } = a;
    for (const id of ["r1", "led1", "r2", "led2", "btn"]) expect(lugares[id]!.y, id).toBeLessThan(lugares.uno!.y);
    const ordem = ["r1", "led1", "r2", "led2", "btn"].sort((x, y) => lugares[x]!.x - lugares[y]!.x);
    expect(ordem).toEqual(["r1", "led1", "r2", "led2", "btn"]);
  });
  it("nada sai da bancada nem fica em cima de outra peça (nem do nome dela)", () => {
    const caixas = BANCADA_DO_LED.pecas.map((p) => ({ id: p.id, x0: a.lugares[p.id]!.x, x1: a.lugares[p.id]!.x + medidas[p.id]!.largura, y0: a.lugares[p.id]!.y, y1: a.lugares[p.id]!.y + medidas[p.id]!.altura, nome: rotuloDaPeca(p).length * 6.7 }));
    for (const c of caixas) { expect(c.x0).toBeGreaterThanOrEqual(0); expect(c.y0).toBeGreaterThanOrEqual(0); expect(c.x1).toBeLessThanOrEqual(a.largura); expect(c.y1).toBeLessThanOrEqual(a.altura); }
    for (const c of caixas) for (const d of caixas) if (c.id < d.id) {
      const meioC = (c.x0 + c.x1) / 2, meioD = (d.x0 + d.x1) / 2, mesmaFileira = c.y0 < d.y1 && d.y0 < c.y1;
      if (mesmaFileira) expect(Math.abs(meioC - meioD), `${c.id} × ${d.id}`).toBeGreaterThanOrEqual(Math.max(c.x1 - c.x0, c.nome) / 2 + Math.max(d.x1 - d.x0, d.nome) / 2);
    }
  });
  it("muitas peças quebram em fileiras e continuam dentro da bancada", () => {
    const muitas = { pecas: [{ id: "uno", tipo: "arduino-uno" as const, nome: "Arduino Uno" }, ...Array.from({ length: 9 }, (_, i) => ({ id: `s${i}`, tipo: (["lcd", "servo", "ultrassom"] as const)[i % 3]!, nome: "Peça" }))], ligacoes: [] };
    const m = Object.fromEntries(muitas.pecas.map((p) => [p.id, tamanhoDe(p.tipo)])), r = arrumar(muitas, m);
    expect(new Set(muitas.pecas.map((p) => r.lugares[p.id]!.y)).size).toBeGreaterThan(2);
    for (const p of muitas.pecas) expect(r.lugares[p.id]!.x + m[p.id]!.largura).toBeLessThanOrEqual(r.largura);
  });
  it("o fio é um caminho de SVG só com números", () => {
    for (const d of [fio({ x: 10, y: 20 }, { x: 200, y: 300 }), fio({ x: 10, y: 20 }, { x: 200, y: 22 }, 3), fio({ x: 200, y: 300 }, { x: 10, y: 20 }, 7)]) expect(d).toMatch(/^M[\d. -]+C[\d. -]+$/);
  });
});
