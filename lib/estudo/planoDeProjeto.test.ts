import { describe, expect, it } from "vitest";
import { planoDeProjeto, planoEmMarkdown, repartir, resumoDoPlano, type Pedido, type Plano } from "./planoDeProjeto";

const P: Pedido = { titulo: "  Estação de clima do bairro ", tipo: "hardware", papel: "construcao", inicio: "2027-02-01", semanas: 10, horasPorSemana: 6 };
describe("plano de projeto por marcos", () => {
  it("reparte as semanas pelo peso, cada marco com pelo menos uma, e a soma fecha", () => {
    expect(repartir(5)).toEqual([1, 1, 1, 1, 1]); expect(repartir(10)).toEqual([1, 2, 3, 2, 2]); expect(repartir(6)).toEqual([1, 1, 2, 1, 1]);
    for (let s = 5; s <= 52; s++) { const r = repartir(s); expect(r.reduce((a, b) => a + b, 0)).toBe(s); expect(Math.min(...r)).toBeGreaterThanOrEqual(1); }
  });
  it("monta os cinco marcos com datas encadeadas, horas, entrega, pronto e o que cabe ao papel", () => {
    const pl = planoDeProjeto(P) as Plano;
    expect(pl.titulo).toBe("Estação de clima do bairro"); expect(pl.marcos.map((m) => `${m.nome}:${m.de}>${m.ate}:${m.horas}`)).toEqual(["Recorte:2027-02-01>2027-02-07:6", "Plano:2027-02-08>2027-02-21:12", "Primeira versão:2027-02-22>2027-03-14:18", "Teste e ajuste:2027-03-15>2027-03-28:12", "Entrega:2027-03-29>2027-04-11:12"]);
    expect(pl.fim).toBe("2027-04-11"); expect(pl.horas).toBe(60); expect(pl.avisos).toEqual([]);
    expect(pl.marcos[2]).toMatchObject({ entrega: "A montagem na bancada fazendo a função principal.", pronto: "Funciona três vezes seguidas sem mexer nos fios.", papel: "Fazer o caminho principal funcionar antes de qualquer acabamento." });
    expect(resumoDoPlano(pl)).toBe("Cinco marcos em 10 semanas, 60 horas ao todo, com entrega em 11/04/2027.");
    expect((planoDeProjeto({ ...P, tipo: "pesquisa", papel: "revisao" }) as Plano).marcos[3].papel).toBe("Rodar os testes com outras pessoas e anotar o que quebrou.");
  });
  it("avisa quando o tempo é curto, sem folga, puxado demais ou com a construção longa", () => {
    expect((planoDeProjeto({ ...P, semanas: 5, horasPorSemana: 2.5 }) as Plano).avisos).toEqual(["São 12,5 horas ao todo: pouco para cinco marcos. Encolha o recorte no primeiro marco.", "Com cinco semanas cada marco tem só uma: não há folga para atraso."]);
    const longo = planoDeProjeto({ ...P, semanas: 20, horasPorSemana: 35 }) as Plano; expect(longo.avisos).toHaveLength(2); expect(longo.avisos[1]).toContain("A primeira versão ocupa 6 semanas");
  });
  it("recusa pedido incompleto com o recado certo", () => {
    expect(planoDeProjeto({ ...P, titulo: "  " })).toEqual({ erro: "Dê um nome ao projeto." }); expect(planoDeProjeto({ ...P, inicio: "01/02/2027" })).toEqual({ erro: "Escolha a data de início." });
    expect(planoDeProjeto({ ...P, semanas: 4 })).toEqual({ erro: "O plano tem cinco marcos: use de 5 a 52 semanas." }); expect(planoDeProjeto({ ...P, horasPorSemana: 0 })).toEqual({ erro: "Diga quantas horas por semana você tem (até 80)." });
    expect(planoDeProjeto({ ...P, tipo: "outro" as never })).toEqual({ erro: "Escolha o tipo de projeto e o seu papel." });
  });
  it("escreve o plano em markdown com caixas de marcar", () => {
    const md = planoEmMarkdown(planoDeProjeto({ ...P, semanas: 5 }) as Plano, "construcao");
    expect(md).toContain("# Plano do projeto: Estação de clima do bairro"); expect(md).toContain("Papel: Construção."); expect(md).toContain("## 1. Recorte (01/02/2027 a 07/02/2027, 1 semana)"); expect(md).toContain("- [ ] Pronto quando: Os limites estão em números."); expect(md).toContain("## Atenção");
  });
});
