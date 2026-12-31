import { describe, expect, it } from "vitest";
import { analisarTrilha, compararTrilhas, lerTrilha, resumoDaTrilha, tempo, type Trilha } from "./lerTrilha";

const EV = [{ t: 0, fase: "plano", rotulo: "Decidir o motor", agente: "roteador" }, { t: 400, fase: "busca", rotulo: "Buscar fontes", agente: "pesquisador" }, { t: 9400, fase: "busca", rotulo: "Ler 6 fontes", agente: "pesquisador" }, { t: 12400, fase: "escrita", rotulo: "Escrever a resposta", agente: "redator" }, { t: 15000, fase: "fim", rotulo: "Entregar" }];
const ler = (v: unknown) => analisarTrilha(lerTrilha(JSON.stringify(v)) as Trilha);
describe("ler a trilha de uma tarefa", () => {
  it("lê a tarefa inteira, mede cada passo pelo intervalo até o seguinte e reparte por fase e por agente", () => {
    const l = ler({ status: "concluida", nomeMotor: "Fôlego", eventos: EV, relatorio: { ms: 15200 } });
    expect(l.trilha.passos.map((p) => p.ms)).toEqual([400, 9000, 3000, 2600, 200]); expect(l.trilha.totalMs).toBe(15200); expect(l.trilha.motor).toBe("Fôlego");
    expect(l.fases.map((f) => `${f.fase}:${f.ms}:${f.passos}`)).toEqual(["busca:12000:2", "escrita:2600:1", "plano:400:1", "fim:200:1"]); expect(l.agentes.map((a) => `${a.agente}:${a.ms}`)).toEqual(["pesquisador:12000", "redator:2600", "roteador:400"]);
    expect(l.lentos.map((p) => p.n)).toEqual([2, 3, 4, 1, 5]); expect(l.parou).toBeNull(); expect(l.avisos).toEqual(["Um passo só (o 2) levou 59% do tempo."]);
    expect(resumoDaTrilha(l)).toBe("5 passos em 15,2 s, concluída; a fase “busca” ficou com 79% do tempo.");
  });
  it("aceita a lista direto, fora de ordem, e o último passo fica sem medida", () => {
    const l = ler([EV[2], EV[0], EV[1]]); expect(l.trilha.passos.map((p) => `${p.n}:${p.rotulo}:${p.ms}`)).toEqual(["1:Decidir o motor:400", "2:Buscar fontes:9000", "3:Ler 6 fontes:null"]); expect(l.trilha.status).toBe("sem status"); expect(l.trilha.totalMs).toBe(9400);
  });
  it("na falha aponta onde parou: o passo com cara de erro, ou o último; avisa repetição e caminho reserva", () => {
    const f = ler({ status: "falhou", erro: "timeout na busca", eventos: [EV[0], EV[1], { t: 5000, fase: "busca", rotulo: "Erro ao buscar: timeout" }, { t: 5100, fase: "fim", rotulo: "Encerrar" }] });
    expect(f.parou).toMatchObject({ n: 3, rotulo: "Erro ao buscar: timeout" }); expect(f.trilha.erro).toBe("timeout na busca");
    expect(ler({ status: "falhou", eventos: [EV[0], EV[1]] }).parou).toMatchObject({ n: 2 });
    const r = ler({ status: "fallback", eventos: [0, 1, 2, 3].map((i) => ({ t: i * 100, fase: "busca", rotulo: "Tentar de novo" })) }); expect(r.avisos).toEqual(["O passo “Tentar de novo” aparece 4 vezes: pode ser nova tentativa ou laço.", "A tarefa terminou pelo caminho reserva: o motor escolhido não entregou."]);
  });
  it("recusa o que não é trilha, com o recado certo", () => {
    expect(lerTrilha("oi")).toEqual({ erro: "Isto não é JSON. Cole a trilha exportada do console (a lista de eventos ou a tarefa inteira)." }); expect(lerTrilha('{"a":1}')).toEqual({ erro: "Não achei a lista de eventos (um campo eventos, ou a lista direto)." });
    expect(lerTrilha('[{"fase":"x"},7,null]')).toEqual({ erro: "A lista não tem nenhum evento com tempo (campo t, em milissegundos)." });
  });
  it("compara duas trilhas e escreve os tempos de um jeito legível", () => {
    const a = ler({ status: "concluida", eventos: EV, relatorio: { ms: 15200 } }), b = ler({ status: "concluida", eventos: EV.map((e, i) => ({ ...e, t: i >= 2 ? e.t - 5000 : e.t })), relatorio: { ms: 10200 } });
    const c = compararTrilhas(a, b); expect(c.diferenca).toBe(-5000); expect(c.fases[0]).toEqual({ fase: "busca", a: 12000, b: 7000, diferenca: -5000 }); expect(c.frase).toBe("A segunda foi 5,0 s mais rápida (33%); a maior diferença está na fase “busca” (−5,0 s).");
    expect(compararTrilhas(a, a).frase).toBe("As duas levaram o mesmo tempo (15,2 s).");
    expect([tempo(null), tempo(850), tempo(1500), tempo(125000)]).toEqual(["sem medida", "850 ms", "1,5 s", "2 min 5 s"]);
  });
});
