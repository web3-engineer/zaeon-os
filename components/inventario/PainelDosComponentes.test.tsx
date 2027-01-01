// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";
import PainelDosComponentes, { portasDe } from "./PainelDosComponentes";
import { fichasDasFerramentas, fichasDasSkills, resumoDoInventario, type Ficha } from "@/lib/inventario/componentes";

afterEach(cleanup);
const fichas: Ficha[] = [
  ...fichasDasFerramentas({ registradas: [{ nome: "buscar", risco: "read", origem: "ts", descricao: "busca na internet" }, { nome: "orfa", risco: "write", origem: "ts", descricao: "ninguém usa" }, { nome: "so_medica", risco: "read", origem: "ts" }], base: ["buscar", "abrir"], porHabilidade: { med: ["so_medica"] }, agentes: { aura: { habilidades: [] }, zenita: { habilidades: ["med"] } }, deInternet: ["buscar"] }),
  ...fichasDasSkills({ skills: [{ nome: "carta", descricao: "escreve cartas", letras: 1200, tags: ["redacao"] }], recusadas: [{ nome: "torta", motivo: "corpo vazio" }], ativadorChamavel: true }),
];
const montar = () => render(<PainelDosComponentes fichas={fichas} resumo={resumoDoInventario(fichas)} />).container;
const nomes = (c: HTMLElement) => [...c.querySelectorAll("[data-ficha]")].map((e) => e.getAttribute("data-ficha"));

describe("painel dos componentes do agente", () => {
  it("a trilha diz em que porta cada peça parou", () => {
    const por = Object.fromEntries(fichas.map((f) => [f.nome, portasDe(f).map((p) => p.passou)]));
    expect(por.buscar).toEqual([true, true, true]); expect(por.orfa).toEqual([true, false, false]); expect(por.abrir).toEqual([false, true, false]);
    expect(por.carta).toEqual([true, true, true]); expect(por.torta).toEqual([false, false, false]);
  });

  it("mostra o peso do cardápio só quando há ferramenta no ar que entra nele", () => {
    expect(montar().querySelector("[data-peso]")).toBeNull(); cleanup();
    const pesadas = fichasDasFerramentas({ registradas: [{ nome: "buscar", risco: "read", origem: "ts", pesoNoCardapio: 480 }, { nome: "calc", risco: "read", origem: "ts", pesoNoCardapio: 90 }], base: ["buscar", "calc"], porHabilidade: {}, agentes: { aura: { habilidades: [] } }, deInternet: [] });
    const c = render(<PainelDosComponentes fichas={pesadas} resumo={resumoDoInventario(pesadas)} />).container;
    expect(c.querySelector("[data-peso]")!.textContent).toContain("570 letras"); expect(c.querySelector("[data-peso]")!.textContent).toContain("buscar (480), calc (90)");
    expect([...c.querySelectorAll("[data-peso-da-ficha]")].map((e) => e.textContent)).toEqual(["480 letras no cardápio", "90 letras no cardápio"]);
  });

  it("mostra todas as fichas, avisa das presas e filtra por estado, tipo, agente e busca", () => {
    const c = montar();
    expect(nomes(c)).toHaveLength(6);
    expect(c.querySelector("[data-aviso]")!.getAttribute("data-aviso")).toBe("problema"); expect(c.querySelector("[data-aviso]")!.textContent).toContain("orfa, torta");
    fireEvent.click(c.querySelector('[data-filtro-estado="sem_permissao"]')!); expect(nomes(c)).toEqual(["orfa"]);
    fireEvent.click(c.querySelector('[data-filtro-estado="sem_permissao"]')!); expect(nomes(c)).toHaveLength(6);
    fireEvent.click(c.querySelector('[data-filtro-tipo="skill"]')!); expect(nomes(c)).toEqual(["carta", "torta"]);
    fireEvent.click(c.querySelector('[data-filtro-tipo="tudo"]')!);
    fireEvent.change(c.querySelector("[data-filtro-agente]")!, { target: { value: "aura" } }); expect(nomes(c)).toEqual(["abrir", "buscar", "carta"]);
    fireEvent.change(c.querySelector("[data-filtro-agente]")!, { target: { value: "" } });
    fireEvent.change(c.querySelector("[data-busca]")!, { target: { value: "cartas" } }); expect(nomes(c)).toEqual(["carta"]);
    expect(c.querySelector("[data-contagem]")!.textContent).toContain("1 de 6");
  });

  it("a ficha aberta explica como é chamada e o que tira a ferramenta do turno", () => {
    const c = montar(), buscar = c.querySelector('[data-ficha="buscar"]')!;
    expect(buscar.textContent).toContain("Como é chamada."); expect(buscar.textContent).toContain("Sai com “Não buscar na internet”"); expect(buscar.textContent).toContain("Só lê");
    expect(c.querySelector('[data-ficha="orfa"]')!.textContent).toContain("nenhuma agente"); expect(c.querySelector('[data-ficha="orfa"]')!.textContent).toContain("Sai com “Só consultar”");
    expect(c.querySelector('[data-ficha="torta"]')!.textContent).toContain("corpo vazio");
    expect(c.querySelectorAll('[data-ficha="orfa"] [data-passou="nao"]')).toHaveLength(2);
  });

  it("mostra se os avisos para fora estão ligados, sem inventar quando não vêm", () => {
    expect(montar().querySelector("[data-avisos]")).toBeNull();
    const r = resumoDoInventario(fichas);
    const lig = render(<PainelDosComponentes fichas={fichas} resumo={r} avisos={{ ligado: true, destino: "avisos.exemplo.test", tipos: ["turno.terminou"], enviados: 3, falhas: 1 }} />).container.querySelector("[data-avisos]")!;
    expect(lig.getAttribute("data-avisos")).toBe("ligado"); expect(lig.textContent).toContain("avisos.exemplo.test"); expect(lig.textContent).toContain("3 entregues, 1 com falha");
    cleanup();
    const des = render(<PainelDosComponentes fichas={fichas} resumo={r} avisos={{ ligado: false, destino: null, tipos: [], enviados: 0, falhas: 0 }} />).container.querySelector("[data-avisos]")!;
    expect(des.getAttribute("data-avisos")).toBe("desligado"); expect(des.textContent).toContain("AVISOS_DE_FORA_URL");
  });

  it("sem peça presa o aviso fica calmo", () => {
    const boas = fichas.filter((f) => f.estado === "chamavel"), c = render(<PainelDosComponentes fichas={boas} resumo={resumoDoInventario(boas)} />).container;
    expect(c.querySelector("[data-aviso]")!.getAttribute("data-aviso")).toBe("limpo");
  });
});
