import { describe, it, expect } from "vitest";
import { ritmoDe, proximoDegrau, canalDoDegrau, limiaresDe, LIMIARES, type EstadoPessoa, type Degrau } from "./ritmo";
import { cabeNoOrcamento, orcamentoDe, diaLocal } from "./orcamento";
import { sinaisDasFontes, ultimoSinal, estadoDaPessoa } from "./sinais";
import { simular, PERSONAS_SINTETICAS as P } from "./simulador";

const DIA = 24 * 3600_000, HORA = 3600_000;
const AGORA = Date.UTC(2026, 11, 10, 15, 0, 0);
const s = (o: Partial<EstadoPessoa> & { diasSemSinal?: number }): EstadoPessoa => ({
  ultimoSinal: o.diasSemSinal == null ? AGORA : AGORA - o.diasSemSinal * DIA, ultimoContato: null,
  online: false, silenciado: false, temWhatsApp: true, ehDonoDoEstudo: false, estudoConcluido: false, quietAgora: false, ...o,
});
const contato = (degrau: Degrau, horasAtras: number, respondido = false) => ({ em: AGORA - horasAtras * HORA, degrau, respondido });
const degrau = (e: EstadoPessoa) => proximoDegrau(e, ritmoDe(e, AGORA), AGORA);

describe("ritmoDe", () => {
  it("os limiares: 2 / 4 / 7 / 14 dias", () => {
    expect([0, 1.9, 2, 3.9, 4, 6.9, 7, 13.9, 14, 40].map((d) => ritmoDe(s({ diasSemSinal: d }), AGORA)))
      .toEqual(["ativo", "ativo", "devagar", "devagar", "parado", "parado", "sumido", "sumido", "pausa", "pausa"]);
  });
  it("sem nenhum sinal conhecido → devagar (o máximo que rende é um recado leve)", () => {
    expect(ritmoDe(s({ ultimoSinal: null }), AGORA)).toBe("devagar");
  });
  it("CONSELHO_LIMIARES sobrescreve; valor torto ou fora de ordem volta ao padrão", () => {
    expect(limiaresDe({})).toEqual(LIMIARES);
    expect(limiaresDe({ CONSELHO_LIMIARES: '{"devagarDias":3}' }).devagarDias).toBe(3);
    expect(limiaresDe({ CONSELHO_LIMIARES: '{"devagarDias":9}' })).toEqual(LIMIARES); // 9 > parado 4
    expect(limiaresDe({ CONSELHO_LIMIARES: "lixo" })).toEqual(LIMIARES);
    expect(limiaresDe({ CONSELHO_LIMIARES: '{"paradoDias":-1,"esperaRespostaHoras":"x"}' })).toEqual(LIMIARES);
    expect(ritmoDe(s({ diasSemSinal: 2.5 }), AGORA, limiaresDe({ CONSELHO_LIMIARES: '{"devagarDias":3}' }))).toBe("ativo");
  });
});

describe("T-RIT: a tabela do K7, uma linha = um teste", () => {
  it("T-RIT-1: estudo concluído, silenciado ou ritmo ativo → 0", () => {
    expect(degrau(s({ diasSemSinal: 9, estudoConcluido: true }))).toEqual({ degrau: 0, motivo: "concluido" });
    expect(degrau(s({ diasSemSinal: 9, silenciado: true }))).toEqual({ degrau: 0, motivo: "silenciado" });
    expect(degrau(s({ diasSemSinal: 1 }))).toEqual({ degrau: 0, motivo: "ativo" });
  });
  it("T-RIT-2: online e ritmo ≥ devagar → 1 como recado no BOARD, nunca WhatsApp (A3) — mesmo parado/sumido/quiet", () => {
    for (const d of [2, 5, 9]) {
      const e = s({ diasSemSinal: d, online: true, ultimoContato: contato(1, 60) });
      expect(degrau(e).degrau).toBe(1);
      expect(canalDoDegrau(1, e)).toBe("board");
    }
    expect(degrau(s({ diasSemSinal: 5, online: true, quietAgora: true })).degrau).toBe(1);
    expect(degrau(s({ diasSemSinal: 5, online: true, ultimoContato: contato(1, 5) }))).toEqual({ degrau: 0, motivo: "recente" }); // não repete a cada tick
    expect(degrau(s({ diasSemSinal: 1, online: true })).degrau).toBe(0);
  });
  it("T-RIT-3: devagar e sem contato nos últimos 2 dias → 1 (DM in-app)", () => {
    const e = s({ diasSemSinal: 2.5 });
    expect(degrau(e)).toEqual({ degrau: 1, motivo: "devagar" });
    expect(canalDoDegrau(1, e)).toBe("dm");
    expect(degrau(s({ diasSemSinal: 2.5, ultimoContato: contato(1, 100, true) })).degrau).toBe(1); // contato antigo, de outra ausência
    expect(degrau(s({ diasSemSinal: 3, ultimoContato: contato(1, 20) }))).toEqual({ degrau: 0, motivo: "esperando" });
    expect(degrau(s({ diasSemSinal: 3.9, ultimoContato: contato(1, 40) }))).toEqual({ degrau: 0, motivo: "ja_avisado" });
  });
  it("T-RIT-4: parado, degrau 1 sem resposta há ≥ 36 h, tem WhatsApp e não é quiet → 2", () => {
    expect(degrau(s({ diasSemSinal: 4.5, ultimoContato: contato(1, 36) }))).toEqual({ degrau: 2, motivo: "parado" });
    expect(degrau(s({ diasSemSinal: 4.5, ultimoContato: contato(1, 35) })).degrau).toBe(0);
    expect(canalDoDegrau(2, s({}))).toBe("whatsapp");
  });
  it("T-RIT-5: parado, sem WhatsApp → repete o 1 UMA vez (no máximo 2 recados in-app seguidos)", () => {
    const primeiro = s({ diasSemSinal: 5, temWhatsApp: false, ultimoContato: contato(1, 60) }); // saiu no dia 2,5 (antes de virar parada)
    expect(degrau(primeiro)).toEqual({ degrau: 1, motivo: "repete" });
    const segundo = s({ diasSemSinal: 6.9, temWhatsApp: false, ultimoContato: contato(1, 40) }); // saiu no dia 5,2: já era a repetição
    expect(degrau(segundo)).toEqual({ degrau: 0, motivo: "sem_whatsapp" });
    expect(degrau(s({ diasSemSinal: 10, temWhatsApp: false, ultimoContato: contato(1, 120) })).degrau).toBe(0); // sumido: nunca vira 2 nem 3
  });
  it("T-RIT-6: sumido, degrau 2 sem resposta e NÃO é a dona → 3 (privado, com o dono do estudo)", () => {
    const e = s({ diasSemSinal: 7.5, ultimoContato: contato(2, 80) });
    expect(degrau(e)).toEqual({ degrau: 3, motivo: "sumido" });
    expect(canalDoDegrau(3, e)).toBe("dono");
    expect(degrau(s({ diasSemSinal: 7.5, ehDonoDoEstudo: true, ultimoContato: contato(2, 80) }))).toEqual({ degrau: 0, motivo: "e_o_dono" });
    expect(degrau(s({ diasSemSinal: 6, ultimoContato: contato(2, 40) })).degrau).toBe(0); // parado ainda: espera virar sumido
    expect(degrau(s({ diasSemSinal: 9, ultimoContato: contato(3, 40) })).degrau).toBe(0); // depois do 3, só a pausa
  });
  it("T-RIT-7: pausa → 4, UMA única vez; depois 0 até voltar sinal", () => {
    expect(degrau(s({ diasSemSinal: 14, ultimoContato: contato(3, 150) }))).toEqual({ degrau: 4, motivo: "pausa" });
    expect(degrau(s({ diasSemSinal: 14, ehDonoDoEstudo: true, ultimoContato: contato(2, 200) })).degrau).toBe(4); // a dona pula o 3
    expect(degrau(s({ diasSemSinal: 20, ultimoContato: contato(4, 140) }))).toEqual({ degrau: 0, motivo: "pausa" });
    expect(degrau(s({ diasSemSinal: 29, online: true, ultimoContato: contato(4, 300) })).degrau).toBe(0); // nem no board
    // voltou sinal depois da pausa e sumiu de novo: a escada recomeça do 1
    expect(degrau(s({ diasSemSinal: 2.5, ultimoContato: contato(4, 300) })).degrau).toBe(1);
  });
  it("T-RIT-8: respondeu ao último contato → 0 até o próximo limiar, contado A PARTIR da resposta", () => {
    // sinal antigo (10 dias), mas respondeu a um contato de 30 h atrás → ativo
    expect(degrau(s({ diasSemSinal: 10, ultimoContato: contato(2, 30, true) }))).toEqual({ degrau: 0, motivo: "ativo" });
    // 2 dias depois da resposta volta a ser "devagar" → recomeça pelo 1 (não pelo 3)
    expect(degrau(s({ diasSemSinal: 10, ultimoContato: contato(2, 50, true) }))).toEqual({ degrau: 1, motivo: "devagar" });
  });
  it("T-RIT-9: quietAgora → 0 agora; o ciclo seguinte tenta de novo (nada se acumula)", () => {
    const e = s({ diasSemSinal: 4.5, ultimoContato: contato(1, 40), quietAgora: true });
    expect(degrau(e)).toEqual({ degrau: 0, motivo: "quiet" });
    expect(degrau({ ...e, quietAgora: false }).degrau).toBe(2);
    expect(degrau(s({ diasSemSinal: 2.5, quietAgora: true })).degrau).toBe(0); // vale também para o recado in-app
  });
  it("A5: o degrau nunca pula — sem contato nesta ausência, qualquer ritmo começa pelo 1 (a pausa é a exceção)", () => {
    expect(degrau(s({ diasSemSinal: 5 })).degrau).toBe(1);
    expect(degrau(s({ diasSemSinal: 9 })).degrau).toBe(1);
    expect(degrau(s({ diasSemSinal: 9, ultimoContato: contato(1, 40) })).degrau).toBe(2); // sumido que pulou o 2: tenta o 2, não o 3
    expect(degrau(s({ diasSemSinal: 15 })).degrau).toBe(4);
    expect(canalDoDegrau(4, s({}))).toBe("dm"); expect(canalDoDegrau(0, s({}))).toBeNull();
  });
});

describe("T-ORC: orçamento (A1)", () => {
  const base = { userId: "u1", estudoId: "e1", agora: AGORA, tz: "America/Sao_Paulo" };
  it("T-ORC-1: 1 por dia somando TODOS os estudos", () => {
    expect(cabeNoOrcamento(orcamentoDe([], base))).toBe(true);
    const o = orcamentoDe([{ userId: "u1", estudoId: "e2", em: AGORA - 2 * HORA }], base);
    expect(o).toEqual({ contatosHoje: 1, contatosSemanaNoEstudo: 0 });
    expect(cabeNoOrcamento(o)).toBe(false);
    expect(cabeNoOrcamento(orcamentoDe([{ userId: "u2", estudoId: "e1", em: AGORA - 2 * HORA }], base))).toBe(true); // outra pessoa não conta
  });
  it("T-ORC-2: 3 por estudo por semana", () => {
    const tres = [2, 4, 6].map((d) => ({ userId: "u1", estudoId: "e1", em: AGORA - d * DIA }));
    expect(orcamentoDe(tres, base)).toEqual({ contatosHoje: 0, contatosSemanaNoEstudo: 3 });
    expect(cabeNoOrcamento(orcamentoDe(tres, base))).toBe(false);
    expect(cabeNoOrcamento(orcamentoDe(tres, { ...base, estudoId: "e2" }))).toBe(true); // outro estudo tem a sua semana
    expect(cabeNoOrcamento(orcamentoDe([2, 4, 8].map((d) => ({ userId: "u1", estudoId: "e1", em: AGORA - d * DIA })), base))).toBe(true);
  });
  it("T-ORC-3: a Zaeon proativa (kind zaeon:*) conta no dia; resposta comum do WhatsApp não", () => {
    expect(cabeNoOrcamento(orcamentoDe([{ userId: "u1", em: AGORA - HORA, kind: "zaeon:bom_dia" }], base))).toBe(false);
    expect(cabeNoOrcamento(orcamentoDe([{ userId: "u1", em: AGORA - HORA, kind: "reply" }], base))).toBe(true);
  });
  it("T-ORC-4: a virada do dia é no fuso DA PESSOA", () => {
    const as2330 = Date.UTC(2026, 11, 11, 2, 30), as0030 = Date.UTC(2026, 11, 11, 3, 30); // 23:30 e 00:30 em São Paulo
    expect(diaLocal(as2330, "America/Sao_Paulo")).toBe("2026-12-10");
    expect(diaLocal(as0030, "America/Sao_Paulo")).toBe("2026-12-11");
    const feito = [{ userId: "u1", estudoId: "e9", em: as2330 }];
    expect(cabeNoOrcamento(orcamentoDe(feito, { ...base, agora: as0030 }))).toBe(true); // 1 h depois, mas já é outro dia para ela
    expect(cabeNoOrcamento(orcamentoDe(feito, { ...base, agora: as0030, tz: "UTC" }))).toBe(false); // em UTC é o mesmo dia
  });
});

describe("sinais", () => {
  it("normaliza as fontes existentes; data torta ou no futuro é ignorada", () => {
    const sin = sinaisDasFontes("u1", "e1", {
      vistoEm: new Date(AGORA - 5 * HORA), progressoEm: AGORA - 3 * DIA, arquivos: [new Date(AGORA - DIA).toISOString(), "lixo"],
      tarefas: [{ pegaEm: AGORA - 9 * DIA, ultimaAtividadeEm: null }], conversas: [AGORA + HORA], respondidos: [AGORA - 2 * HORA], mensagensGrupo: [undefined],
    }, AGORA);
    expect(sin.map((x) => x.fonte)).toEqual(["tarefa", "licao_feita", "arquivo", "abriu_sala", "respondeu_contato"]);
    expect(ultimoSinal(sin, "u1", "e1")).toBe(AGORA - 2 * HORA);
    expect(ultimoSinal(sin, "u2", "e1")).toBeNull();
  });
  it("estadoDaPessoa: o piso é quando ela entrou; o contato vira { em, degrau, respondido }", () => {
    const e = estadoDaPessoa({ userId: "u1", estudoId: "e1", sinais: [], desde: new Date(AGORA - 3 * DIA), ultimoContato: { em: AGORA - DIA, degrau: 1, respondidoEm: null }, temWhatsApp: true });
    expect(e).toEqual({ ultimoSinal: AGORA - 3 * DIA, ultimoContato: { em: AGORA - DIA, degrau: 1, respondido: false }, online: false, silenciado: false, temWhatsApp: true, ehDonoDoEstudo: false, estudoConcluido: false, quietAgora: false });
    expect(estadoDaPessoa({ userId: "u1", estudoId: "e1", sinais: [] }).ultimoSinal).toBeNull();
    expect(estadoDaPessoa({ userId: "u1", estudoId: "e1", sinais: [], ultimoContato: { em: AGORA, degrau: 2, respondidoEm: AGORA } }).ultimoContato!.respondido).toBe(true);
  });
});

describe("Simulador de 30 dias (§8.3): a prova de A1–A6", () => {
  const sim = Object.fromEntries(Object.entries(P).map(([k, p]) => [k, simular(p)]));
  const degraus = (k: string) => sim[k].contatos.map((c) => c.degrau);
  const espacadoH = (k: string) => sim[k].contatos.slice(1).map((c, i) => (c.em - sim[k].contatos[i].em) / HORA);

  it("roda 30 dias de 15 em 15 min", () => { expect(sim.assidua.passos).toBe(30 * 96); });
  it("Assídua: 0 contatos", () => { expect(sim.assidua.contatos).toEqual([]); });
  it("Some e volta: degrau 1 no dia 2–3, no máximo degrau 2; zera ao voltar", () => {
    const c = sim.some_e_volta.contatos;
    expect(c[0].degrau).toBe(1); expect(c[0].dia).toBeGreaterThanOrEqual(2); expect(c[0].dia).toBeLessThanOrEqual(3);
    expect(Math.max(...degraus("some_e_volta"))).toBeLessThanOrEqual(2);
    expect(c.every((x) => x.dia < 6)).toBe(true); // voltou no dia 6: nada depois
  });
  it("Fantasma: 1 → 2 → 3 → 4 e NADA depois do 4; ≤ 5 contatos em 30 dias", () => {
    expect(degraus("fantasma")).toEqual([1, 2, 3, 4]);
    expect(sim.fantasma.contatos.map((c) => c.canal)).toEqual(["dm", "whatsapp", "dono", "dm"]);
    expect(sim.fantasma.contatos.length).toBeLessThanOrEqual(5);
    expect(sim.fantasma.contatos[3].dia).toBe(14);
  });
  it("Responde e não faz: nunca passa do degrau 2; contatos espaçados ≥ 36 h", () => {
    expect(Math.max(...degraus("responde_e_nao_faz"))).toBeLessThanOrEqual(2);
    expect(sim.responde_e_nao_faz.contatos.length).toBeGreaterThan(3);
    expect(Math.min(...espacadoH("responde_e_nao_faz"))).toBeGreaterThanOrEqual(36);
  });
  it("Sem WhatsApp: nunca degrau 2; no máximo 2 recados in-app seguidos", () => {
    expect(degraus("sem_whatsapp")).toEqual([1, 1, 4]);
    expect(sim.sem_whatsapp.contatos.some((c) => c.canal === "whatsapp")).toBe(false);
  });
  it("Coruja: nenhum WhatsApp no quiet; o recado sai no BOARD quando ela está online", () => {
    const c = sim.coruja.contatos;
    expect(c.length).toBeGreaterThan(0);
    expect(c.filter((x) => x.canal === "whatsapp" && x.quiet)).toEqual([]);
    expect(c.filter((x) => x.online).every((x) => x.canal === "board" && x.degrau === 1)).toBe(true);
    expect(c.some((x) => x.online && x.canal === "board")).toBe(true);
    expect(c.filter((x) => x.quiet && !x.online)).toEqual([]); // fora da sala, no silêncio: nada
  });
  it("Multiestudo: ≤ 1 contato por dia SOMANDO os 3 estudos", () => {
    const porDia = new Map<number, number>();
    for (const c of sim.multiestudo.contatos) porDia.set(c.dia, (porDia.get(c.dia) ?? 0) + 1);
    expect(Math.max(...porDia.values())).toBe(1);
    expect(new Set(sim.multiestudo.contatos.map((c) => c.estudoId)).size).toBe(3);
    expect(sim.multiestudo.pulados.orcamento).toBeGreaterThan(0);
  });
  it("Dona sumida: o degrau 3 não avisa ela mesma; pula para o 4", () => {
    expect(degraus("dona_sumida")).toEqual([1, 2, 4]);
    expect(sim.dona_sumida.contatos.some((c) => c.canal === "dono")).toBe(false);
  });
  it("A1 e A5 valem para TODAS as personas: ≤ 1/dia, ≤ 3 por estudo em 7 dias, nada depois do 4, sem WhatsApp no quiet", () => {
    for (const [k, r] of Object.entries(sim)) {
      const porDia = new Map<number, number>();
      for (const c of r.contatos) porDia.set(c.dia, (porDia.get(c.dia) ?? 0) + 1);
      expect([k, Math.max(0, ...porDia.values())]).toEqual([k, r.contatos.length ? 1 : 0]);
      for (const c of r.contatos) expect([k, r.contatos.filter((x) => x.estudoId === c.estudoId && x.em <= c.em && c.em - x.em < 7 * DIA).length <= 3]).toEqual([k, true]);
      for (const e of new Set(r.contatos.map((c) => c.estudoId))) {
        const doEstudo = r.contatos.filter((c) => c.estudoId === e);
        const i4 = doEstudo.findIndex((c) => c.degrau === 4);
        if (i4 >= 0 && !P[k].sinal(0, e)) expect([k, doEstudo.length - 1]).toEqual([k, i4]);
      }
      expect([k, r.contatos.filter((c) => c.canal === "whatsapp" && (c.quiet || c.online))]).toEqual([k, []]);
    }
  });
});
