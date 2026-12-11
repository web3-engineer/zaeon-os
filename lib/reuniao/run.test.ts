import { describe, it, expect } from "vitest";
import { runReuniao, extrairSecoes, mensagensPara } from "./run";
import { normalizarVoto, apurar, votar, REBAIXADO } from "./voto";
import { normalizarRegistro } from "./registro";
import { deliberar } from "./deliberar";
import { estagnou, normalizarLedger } from "./ledger";
import { CRITICO } from "./critico";
import type { DepsReuniao, EventoReuniao, Membro, Opcao, Pauta, ProgressLedger } from "./tipos";

const m = (k: string): Membro => ({ agentKey: k, nome: k.toUpperCase(), papel: "papel-" + k, system: "sys " + k });
const PI = m("zaeon");
const M4 = ["a", "b", "c", "d"].map(m);
const OPCOES: Opcao[] = [{ id: "o1", titulo: "Um", racional: "r1" }, { id: "o2", titulo: "Dois", racional: "r2" }];
const PAUTA: Pauta = { titulo: "Decidir o escopo", contexto: ["ctx"], perguntas: ["Qual o menor passo?"], regras: ["Sem inventar fonte"], opcoes: OPCOES };
const ATA = "### Agenda\n\nx\n\n### Team Member Input\n\ny\n\n### Recommendation\n\nz\n\n### Answers\n\nw\n\n### Next Steps\n\nk";

type Cfg = { pass?: string[]; votos?: (k: string, n: number) => unknown; ledger?: ProgressLedger[]; cancelarApos?: number; orc?: number };
function cena(c: Cfg = {}) {
  const ordem: string[] = [], eventos: EventoReuniao[] = [];
  let falasFeitas = 0, restante = c.orc ?? Infinity, nVoto: Record<string, number> = {};
  const deps: DepsReuniao & { registrar: (pi: Membro, ms: unknown) => Promise<unknown> } = {
    async falar(quem, mensagens, o) {
      const k = quem === "critico" ? "critico" : quem.agentKey;
      const ultimo = mensagens[mensagens.length - 1].text;
      if (ultimo.includes('"valor"')) {
        ordem.push("voto:" + k); nVoto[k] = (nVoto[k] ?? 0) + 1;
        return JSON.stringify(c.votos?.(k, nVoto[k]) ?? { valor: "aprova", justificativa: "ok por mim", opcaoId: "o1" });
      }
      ordem.push(k); falasFeitas++;
      if (c.pass?.includes(k) && o.papel === "membro") return "pass";
      return o.papel === "pi" && ultimo.includes("### Agenda") ? ATA : `${k}/${o.papel}/${o.rodada}`;
    },
    ...(c.ledger ? { ledger: async (_h, r) => { ordem.push("ledger"); return c.ledger![r] ?? { progresso: true, emLoop: false, motivo: "" }; } } : {}),
    cancelado: () => c.cancelarApos != null && falasFeitas >= c.cancelarApos,
    ...(c.orc != null ? { orcamento: { restante: () => restante, gastar: (n: number) => { restante -= n; } } } : {}),
    emitir: (e) => eventos.push(e),
    registrar: async () => { ordem.push("registro"); return { motivo: "porque sim", consenso: "todos", passos: [{ userId: "u1", passo: "Escrever o resumo do problema", onde: "arquivo da lição 1", prazoDias: 99 }], hipoteses: ["h"] }; },
  };
  return { deps, ordem, eventos, restante: () => restante };
}

describe("runReuniao (porte do run_meeting)", () => {
  it("T-REU-1: comitê 3 rodadas × 4 membros — ordem exata, 3 rodadas, ata com 5 seções", async () => {
    const { deps, ordem } = cena();
    const r = await runReuniao({ tipo: "comite", pi: PI, membros: M4, pauta: PAUTA, rodadas: 3 }, deps);
    const rodada = ["zaeon", "a", "b", "c", "d"];
    expect(ordem).toEqual([...rodada, ...rodada, ...rodada, "zaeon"]);
    expect(r.rodadasExecutadas).toBe(3);
    expect(r.encerradaPor).toBe("fim");
    expect(Object.values(r.secoes).every((s) => s.length > 0)).toBe(true);
    expect(r.chamadas).toBe(16);
  });

  it("T-REU-2: 'pass' não vira fala visível; aparece em falas com pass:true", async () => {
    const { deps, eventos } = cena({ pass: ["b"] });
    const r = await runReuniao({ tipo: "comite", pi: PI, membros: M4, pauta: PAUTA, rodadas: 1 }, deps);
    expect(r.falas.filter((f) => f.pass).map((f) => f.quem)).toEqual(["b"]);
    const visiveis = eventos.filter((e) => e.tipo === "fala").map((e) => (e as any).fala.quem);
    expect(visiveis).not.toContain("b");
    expect(visiveis).toEqual(["zaeon", "a", "c", "d", "zaeon"]);
  });

  it("T-REU-3: time inválido → erro", async () => {
    const { deps } = cena();
    const rodar = (membros: Membro[]) => runReuniao({ tipo: "comite", pi: PI, membros, pauta: PAUTA, rodadas: 1 }, deps);
    await expect(rodar([PI, m("a")])).rejects.toThrow(/PI/);
    await expect(rodar([m("a"), m("a")])).rejects.toThrow(/repetidos/);
    await expect(rodar([])).rejects.toThrow(/ao menos 1/);
    await expect(rodar("abcdefgh".split("").map(m))).rejects.toThrow(/máximo 7/);
  });

  it("T-REU-4: emLoop em 2 rodadas seguidas → estagnação e a final do PI roda; 1 só não encerra", async () => {
    const loop = { progresso: true, emLoop: true, motivo: "repetindo" }, bom = { progresso: true, emLoop: false, motivo: "" };
    const a = cena({ ledger: [loop, loop, bom] });
    const r = await runReuniao({ tipo: "comite", pi: PI, membros: M4, pauta: PAUTA, rodadas: 3 }, a.deps);
    expect(r.encerradaPor).toBe("estagnacao");
    expect(r.rodadasExecutadas).toBe(2);
    expect(a.ordem[a.ordem.length - 1]).toBe("zaeon");
    expect(r.resumo).toBe(ATA);
    const b = cena({ ledger: [loop, bom, loop] });
    expect((await runReuniao({ tipo: "comite", pi: PI, membros: M4, pauta: PAUTA, rodadas: 3 }, b.deps)).encerradaPor).toBe("fim");
    expect(estagnou([{ progresso: false, emLoop: false, motivo: "" }, { progresso: false, emLoop: false, motivo: "" }])).toBe(true);
    expect(normalizarLedger("lixo")).toEqual({ progresso: true, emLoop: false, motivo: "" });
  });

  it("T-REU-5: cancelado no meio → a final do PI roda com o que tem", async () => {
    const { deps, ordem } = cena({ cancelarApos: 3 });
    const r = await runReuniao({ tipo: "comite", pi: PI, membros: M4, pauta: PAUTA, rodadas: 3 }, deps);
    expect(r.encerradaPor).toBe("cancelada");
    expect(ordem).toEqual(["zaeon", "a", "b", "zaeon"]);
    expect(r.resumo).toBe(ATA);
  });

  it("T-REU-6: orçamento acaba → teto; a final roda se couber 1 chamada, senão a ata sai do que houve", async () => {
    const a = cena({ orc: 4 });
    const r = await runReuniao({ tipo: "comite", pi: PI, membros: M4, pauta: PAUTA, rodadas: 3 }, a.deps);
    expect(r.encerradaPor).toBe("teto");
    expect(a.ordem).toEqual(["zaeon", "a", "b", "zaeon"]);
    expect(a.restante()).toBe(0);
    const b = cena({ orc: 0 });
    const r0 = await runReuniao({ tipo: "comite", pi: PI, membros: M4, pauta: PAUTA, rodadas: 3 }, b.deps);
    expect(r0.encerradaPor).toBe("teto");
    expect(b.ordem).toEqual([]);
    expect(r0.resumo).toBe("");
  });

  it("T-REU-7: tipo 'critico' — ordem [ag, crit, ag, crit, …, ag]", async () => {
    const { deps, ordem } = cena();
    const r = await runReuniao({ tipo: "critico", pi: PI, membros: [m("a")], pauta: PAUTA, rodadas: 2 }, deps);
    expect(ordem).toEqual(["a", "critico", "a", "critico", "a"]);
    expect(r.falas.map((f) => f.papel)).toEqual(["membro", "critico", "membro", "critico", "membro"]);
    expect(CRITICO.agentKey).toBe("critico");
    await expect(runReuniao({ tipo: "critico", pi: PI, membros: M4, pauta: PAUTA, rodadas: 1 }, deps)).rejects.toThrow();
  });

  it("T-REU-8: extrairSecoes — seção ausente → ''; cabeçalho com espaço/caixa diferente casa", () => {
    const s = extrairSecoes("###  agenda \n\nA\n\n### TEAM MEMBER INPUT\nB\n\n###Next steps\nC");
    expect(s).toEqual({ Agenda: "A", "Team Member Input": "B", Recommendation: "", Answers: "", "Next Steps": "C" });
  });

  it("T-REU-14: 'estado' redigindo antes de cada fala e ocioso depois, na ordem das falas", async () => {
    const { deps, eventos } = cena();
    const r = await runReuniao({ tipo: "comite", pi: PI, membros: [m("a")], pauta: PAUTA, rodadas: 1 }, deps);
    const linha = eventos.map((e) => (e.tipo === "estado" ? `${e.agentKey}:${e.estado}` : e.tipo === "fala" ? `fala:${e.fala.quem}` : e.tipo));
    expect(linha).toEqual([
      "zaeon:redigindo", "zaeon:ocioso", "fala:zaeon", "a:redigindo", "a:ocioso", "fala:a",
      "zaeon:redigindo", "zaeon:ocioso", "fala:zaeon", "fim",
    ]);
    expect(eventos.filter((e) => e.tipo === "fala").map((e) => (e as any).fala)).toEqual(r.falas);
  });

  it("o histórico é linear e compartilhado: a fala de quem lê vira 'model', as outras 'user' com o nome", () => {
    const ms = mensagensPara("a", [{ de: "condutor", texto: "abre" }, { de: "zaeon", nome: "ZAEON", texto: "oi" }, { de: "a", nome: "A", texto: "eu" }, { de: "condutor", texto: "sua vez" }]);
    expect(ms).toEqual([{ role: "user", text: "abre\n\n[ZAEON]: oi" }, { role: "model", text: "eu" }, { role: "user", text: "sua vez" }]);
  });
});

describe("voto e apuração", () => {
  it("T-REU-9: bloqueia sem motivo (< 15) → ressalva; opcaoId inexistente → sem opção", () => {
    const v = normalizarVoto({ valor: "bloqueia", justificativa: "não gostei", opcaoId: "zz" }, "a", OPCOES);
    expect(v.valor).toBe("ressalva");
    expect(v.justificativa).toContain(REBAIXADO);
    expect(v.opcaoId).toBeUndefined();
    expect(normalizarVoto('texto {"valor":"bloqueia","justificativa":"expõe o CPF dos usuários no log","opcaoId":"o2"} fim', "a", OPCOES))
      .toEqual({ agentKey: "a", valor: "bloqueia", justificativa: "expõe o CPF dos usuários no log", opcaoId: "o2" });
    expect(normalizarVoto("lixo", "a", OPCOES).valor).toBe("ressalva");
  });

  it("T-REU-10: apurar — maioria; empate; tudo ressalva; 1 bloqueia", () => {
    const v = (k: string, valor: any, opcaoId?: string) => ({ agentKey: k, valor, justificativa: "uma justificativa longa", opcaoId });
    expect(apurar([v("a", "aprova", "o1"), v("b", "aprova", "o1"), v("c", "aprova", "o2")]).escolhida).toBe("o1");
    const emp = apurar([v("a", "aprova", "o1"), v("b", "aprova", "o2")]);
    expect(emp.escolhida).toBeNull(); expect(emp.motivo).toMatch(/empate/);
    const res = apurar([v("a", "ressalva"), v("b", "ressalva")]);
    expect(res.escolhida).toBeNull(); expect(res.motivo).toBeTruthy(); expect(res.placar).toEqual({ aprova: 0, ressalva: 2, bloqueia: 0 });
    expect(apurar([v("a", "aprova", "o1"), v("b", "bloqueia", "o1")]).bloqueios).toHaveLength(1);
  });

  it("votar: 1 chamada por membro, na ordem, emitindo cada voto", async () => {
    const { deps, ordem, eventos } = cena();
    const votos = await votar(M4, PAUTA, [], deps);
    expect(ordem).toEqual(["voto:a", "voto:b", "voto:c", "voto:d"]);
    expect(votos.map((x) => x.valor)).toEqual(["aprova", "aprova", "aprova", "aprova"]);
    expect(eventos.filter((e) => e.tipo === "voto")).toHaveLength(4);
  });
});

describe("registro (L3)", () => {
  const ctx = { pessoas: ["u1", "u2"], opcoes: OPCOES, votos: [] };
  const ok = (userId: string) => ({ userId, passo: "Montar o protótipo no papel", onde: "lição 2 da fase 1", prazoDias: 3 });
  it("T-REU-12: sem 1 passo por pessoa → null; sem verbo/onde → null; prazo fora de 1..14 → recorta", () => {
    expect(normalizarRegistro({ passos: [ok("u1")] }, ctx)).toBeNull();
    expect(normalizarRegistro({ passos: [ok("u1"), { ...ok("u2"), passo: "Protótipo" }] }, ctx)).toBeNull();
    expect(normalizarRegistro({ passos: [ok("u1"), { ...ok("u2"), passo: "O protótipo bonito" }] }, ctx)).toBeNull();
    expect(normalizarRegistro({ passos: [ok("u1"), { ...ok("u2"), onde: "" }] }, ctx)).toBeNull();
    const r = normalizarRegistro({ escolhida: "o2", motivo: "m", passos: [{ ...ok("u1"), prazoDias: 99 }, { ...ok("u2"), prazoDias: 0 }, ok("intruso")] }, ctx)!;
    expect(r.passos.map((p) => p.prazoDias)).toEqual([14, 1]);
    expect(r.passos.map((p) => p.userId)).toEqual(["u1", "u2"]);
    expect(r.escolhida).toBe("o2");
    expect(normalizarRegistro({ escolhida: "o2", passos: [ok("u1"), ok("u2")] }, { ...ctx, escolhida: "o1" })!.escolhida).toBe("o1");
  });
});

describe("deliberar (reunião → voto → rodada extra → registro)", () => {
  const args = (membros: Membro[], rodadas: number) => ({ pi: PI, membros, pauta: PAUTA, rodadas, pessoas: [{ userId: "u1" }] });
  const bom = { progresso: true, emLoop: false, motivo: "" };

  it("T-REU-13: a contagem de chamadas bate com a fórmula do K1 (3 configurações)", async () => {
    for (const [R, M] of [[1, 3], [2, 5], [3, 7]] as const) {
      const membros = "abcdefg".slice(0, M).split("").map(m);
      const c = cena({ ledger: [bom, bom, bom] });
      const d = await deliberar(args(membros, R), c.deps);
      const falas = (R + 1) * (M + 1) - M;
      expect(d.chamadas).toBe(falas + R + M + 1);
      expect(c.ordem.filter((x) => !x.startsWith("voto:") && x !== "ledger" && x !== "registro")).toHaveLength(falas);
      expect(c.ordem.filter((x) => x === "ledger")).toHaveLength(R);
      expect(c.ordem.filter((x) => x.startsWith("voto:"))).toHaveLength(M);
      expect(c.ordem[c.ordem.length - 1]).toBe("registro");
      expect(d.registro?.escolhida).toBe("o1");
      expect(d.registro?.passos).toEqual([{ userId: "u1", passo: "Escrever o resumo do problema", onde: "arquivo da lição 1", prazoDias: 14 }]);
      expect(d.encerradaPor).toBe("fim");
    }
  });

  it("bloqueio com motivo → 1 rodada extra (PI + membros) e revota; resolvido → fim", async () => {
    const c = cena({ votos: (k, n) => (k === "b" && n === 1 ? { valor: "bloqueia", justificativa: "isto expõe dado pessoal sem consentimento", opcaoId: "o1" } : { valor: "aprova", justificativa: "ok por mim", opcaoId: "o1" }) });
    const d = await deliberar(args(M4, 1), c.deps);
    expect(d.rodadaExtra).toBe(true);
    expect(d.encerradaPor).toBe("fim");
    const depoisDoVoto = c.ordem.slice(c.ordem.indexOf("voto:d") + 1);
    expect(depoisDoVoto).toEqual(["zaeon", "a", "b", "c", "d", "voto:a", "voto:b", "voto:c", "voto:d", "registro"]);
    expect(d.chamadas).toBe(6 + 4 + 5 + 4 + 1);
  });

  it("T-REU-11: o bloqueio persiste depois da rodada extra → encerradaPor 'bloqueio'", async () => {
    const c = cena({ votos: (k) => (k === "b" ? { valor: "bloqueia", justificativa: "isto expõe dado pessoal sem consentimento" } : { valor: "aprova", justificativa: "ok por mim", opcaoId: "o1" }) });
    const d = await deliberar(args(M4, 1), c.deps);
    expect(d.encerradaPor).toBe("bloqueio");
    expect(d.registro?.encerradaPor).toBe("bloqueio");
    expect(c.eventos[c.eventos.length - 1]).toEqual({ tipo: "fim", encerradaPor: "bloqueio" });
    expect(c.eventos.filter((e) => e.tipo === "fim")).toHaveLength(1);
  });

  it("L7: com teto apertado a discussão encolhe, mas os votos e o registro ainda saem", async () => {
    const c = cena({ orc: 9 });
    const d = await deliberar(args(M4, 3), c.deps);
    expect(d.encerradaPor).toBe("teto");
    expect(d.votos).toHaveLength(4);
    expect(d.registro).not.toBeNull();
    expect(d.registro?.encerradaPor).toBe("teto");
    expect(c.restante()).toBe(0);
  });

  it("registro inválido (PI não deu passo) → registro null", async () => {
    const c = cena();
    c.deps.registrar = async () => ({ motivo: "x", passos: [] });
    expect((await deliberar(args(M4, 1), c.deps)).registro).toBeNull();
  });
});
