import { describe, expect, it } from "vitest";
import { ASSENTOS, LIMITE_MESA, PAPEIS, eventoLimpo, fraseDaMesa, mesaVazia, reduzirMesa, roteiroDemo, type EstadoMesa, type EventoVerificacao } from "./mesaConselho";

const voto = (chave: string, papel: "verificador" | "especialista" | "refutador", v: "verdadeira" | "falsa" | "incerta", afirmacao = "A água ferve a 100 °C ao nível do mar."): EventoVerificacao =>
  ({ tipo: "voto", noId: "n1", chave, afirmacao, voto: { membro: papel === "verificador" ? "aura" : papel === "especialista" ? "psicologia" : "critico", papel, voto: v, porque: "porque sim" } });
const rodar = (evs: EventoVerificacao[], de: EstadoMesa = mesaVazia()) => evs.reduce(reduzirMesa, de);

describe("mesaConselho: o que chega da rede", () => {
  it("aceita os quatro eventos no formato do motor", () => {
    expect(eventoLimpo({ tipo: "inicio", noId: "n1", afirmacoes: 3 })).toEqual({ tipo: "inicio", noId: "n1", afirmacoes: 3 });
    expect(eventoLimpo(voto("a", "verificador", "verdadeira"))?.tipo).toBe("voto");
    expect(eventoLimpo({ tipo: "veredito", noId: "n1", chave: "a", afirmacao: "x", veredito: "corrigido", pendencia: "correcao" })).toEqual({ tipo: "veredito", noId: "n1", chave: "a", afirmacao: "x", veredito: "corrigido", pendencia: "correcao" });
    expect(eventoLimpo({ tipo: "fim", noId: "n1", resumo: { comprovado: 2, corrigido: 1 }, chamadas: 9 })).toEqual({ tipo: "fim", noId: "n1", resumo: { comprovado: 2, corrigido: 1, suposicao: 0, em_revisao: 0 }, chamadas: 9 });
  });
  it("recusa o que não tem a forma: papel, voto ou veredito desconhecido, campos faltando, lixo", () => {
    for (const ruim of [
      null, "texto", 42, {}, { tipo: "inicio" }, { tipo: "inicio", noId: "n1", afirmacoes: -1 }, { tipo: "inicio", noId: "n1", afirmacoes: "3" },
      { ...voto("a", "verificador", "verdadeira"), voto: { membro: "aura", papel: "juiz", voto: "verdadeira", porque: "" } },
      { ...voto("a", "verificador", "verdadeira"), voto: { membro: "aura", papel: "verificador", voto: "talvez", porque: "" } },
      { tipo: "voto", noId: "n1", chave: "a", afirmacao: "x" },
      { tipo: "veredito", noId: "n1", chave: "a", afirmacao: "x", veredito: "aprovado" },
      { tipo: "veredito", noId: "n1", chave: "", afirmacao: "x", veredito: "comprovado" },
      { tipo: "fim", noId: "n1" }, { tipo: "outro", noId: "n1" },
    ]) expect(eventoLimpo(ruim), JSON.stringify(ruim)).toBeNull();
  });
  it("corta textos longos e ignora pendência desconhecida", () => {
    const e = eventoLimpo({ tipo: "voto", noId: "n1", chave: "a", afirmacao: "a".repeat(2000), voto: { membro: "aura", papel: "verificador", voto: "incerta", porque: "p".repeat(2000) } });
    expect(e?.tipo === "voto" && e.afirmacao.length).toBe(LIMITE_MESA.afirmacao);
    expect(e?.tipo === "voto" && e.voto.porque.length).toBe(LIMITE_MESA.porque);
    expect(eventoLimpo({ tipo: "veredito", noId: "n1", chave: "a", afirmacao: "x", veredito: "suposicao", pendencia: "xpto" })).toEqual({ tipo: "veredito", noId: "n1", chave: "a", afirmacao: "x", veredito: "suposicao" });
  });
});

describe("mesaConselho: o redutor", () => {
  it("uma afirmação: três votos e o veredito", () => {
    let m = rodar([{ tipo: "inicio", noId: "n1", afirmacoes: 2 }, voto("a", "verificador", "verdadeira")]);
    expect(m.fase).toBe("debatendo"); expect(m.falou).toBe("verificador"); expect(m.total).toBe(2); expect(m.fechadas).toBe(0);
    m = rodar([voto("a", "especialista", "verdadeira"), voto("a", "refutador", "incerta")], m);
    expect(Object.keys(m.atual!.votos).sort()).toEqual(["especialista", "refutador", "verificador"]);
    m = reduzirMesa(m, { tipo: "veredito", noId: "n1", chave: "a", afirmacao: "x", veredito: "comprovado" });
    expect(m.fase).toBe("veredito"); expect(m.atual?.veredito).toBe("comprovado"); expect(m.fechadas).toBe(1); expect(m.falou).toBeNull();
    expect(m.historico).toHaveLength(1); expect(m.historico[0]!.votos.refutador?.voto).toBe("incerta");
  });
  it("a afirmação seguinte limpa os votos da mesa e guarda a anterior no histórico (a mais nova primeiro)", () => {
    const m = rodar([
      { tipo: "inicio", noId: "n1", afirmacoes: 2 }, voto("a", "verificador", "verdadeira"), { tipo: "veredito", noId: "n1", chave: "a", afirmacao: "x", veredito: "comprovado" },
      voto("b", "verificador", "falsa"), { tipo: "veredito", noId: "n1", chave: "b", afirmacao: "y", veredito: "corrigido", pendencia: "correcao" },
    ]);
    expect(m.historico.map((d) => d.chave)).toEqual(["b", "a"]); expect(m.fechadas).toBe(2); expect(m.atual?.pendencia).toBe("correcao");
    expect(Object.keys(m.atual!.votos)).toEqual(["verificador"]);
  });
  it("veredito repetido não conta duas vezes; afirmação aberta sem veredito não se perde", () => {
    const fim: EventoVerificacao = { tipo: "veredito", noId: "n1", chave: "a", afirmacao: "x", veredito: "comprovado" };
    expect(rodar([{ tipo: "inicio", noId: "n1", afirmacoes: 1 }, voto("a", "verificador", "verdadeira"), fim, fim]).fechadas).toBe(1);
    const m = rodar([{ tipo: "inicio", noId: "n1", afirmacoes: 2 }, voto("a", "verificador", "verdadeira"), voto("b", "verificador", "falsa")]);
    expect(m.atual?.chave).toBe("b"); expect(m.historico.map((d) => d.chave)).toEqual(["a"]); expect(m.historico[0]!.veredito).toBeNull();
  });
  it("fim guarda o resumo; rodada de outro nó não mistura com a anterior; o estado antigo não muda", () => {
    const antes = rodar([{ tipo: "inicio", noId: "n1", afirmacoes: 1 }, voto("a", "verificador", "verdadeira")]);
    const copia = JSON.stringify(antes);
    const fim = reduzirMesa(antes, { tipo: "fim", noId: "n1", resumo: { comprovado: 1, corrigido: 0, suposicao: 0, em_revisao: 0 }, chamadas: 3 });
    expect(fim.fase).toBe("fim"); expect(fim.resumo?.comprovado).toBe(1); expect(JSON.stringify(antes)).toBe(copia);
    const outra = reduzirMesa(antes, { ...voto("z", "refutador", "falsa"), noId: "n2" } as EventoVerificacao);
    expect(outra.noId).toBe("n2"); expect(outra.historico).toEqual([]); expect(outra.atual?.chave).toBe("z");
  });
  it("o histórico tem teto", () => {
    const evs: EventoVerificacao[] = [{ tipo: "inicio", noId: "n1", afirmacoes: 99 }];
    for (let i = 0; i < 80; i++) evs.push({ tipo: "veredito", noId: "n1", chave: `c${i}`, afirmacao: "x", veredito: "comprovado" });
    expect(rodar(evs).historico).toHaveLength(LIMITE_MESA.historico);
  });
  it("a frase da mesa acompanha a fase", () => {
    expect(fraseDaMesa(mesaVazia())).toMatch(/livre/);
    const m = rodar([{ tipo: "inicio", noId: "n1", afirmacoes: 3 }, voto("a", "verificador", "verdadeira")]);
    expect(fraseDaMesa(m)).toBe("Em debate (1 de 3).");
    expect(fraseDaMesa(reduzirMesa(m, { tipo: "veredito", noId: "n1", chave: "a", afirmacao: "x", veredito: "corrigido" }))).toBe("Veredito (1 de 3): Corrigido.");
  });
});

describe("mesaConselho: a demonstração", () => {
  it("todo passo do roteiro passa pela mesma conferência dos eventos de verdade", () => {
    for (const p of roteiroDemo()) { expect(eventoLimpo(p.evento)).toEqual(p.evento); expect(p.espera).toBeGreaterThan(0); }
  });
  it("tocada inteira: três afirmações, os três lugares votam em cada uma, e o resumo bate com os vereditos", () => {
    const m = rodar(roteiroDemo().map((p) => p.evento));
    expect(m.fase).toBe("fim"); expect(m.fechadas).toBe(3); expect(m.historico).toHaveLength(3);
    for (const d of m.historico) expect(Object.keys(d.votos).sort()).toEqual([...PAPEIS].sort());
    const conta = { comprovado: 0, corrigido: 0, suposicao: 0, em_revisao: 0 }; for (const d of m.historico) conta[d.veredito!]++;
    expect(m.resumo).toEqual(conta);
  });
  it("cada papel tem um lugar com nome", () => { for (const p of PAPEIS) expect(ASSENTOS[p].nome.length).toBeGreaterThan(2); });
});
