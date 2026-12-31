// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import BancoDePerguntas from "./BancoDePerguntas";
import { alternarFavorita, chaveDoEstudo, lerFavoritas, marcaDa, soFavoritas, MAX_FAVORITAS } from "@/lib/estudo/favoritas";
import type { PerguntaDoBanco } from "@/lib/estudo/levar";

const p = (licaoId: string, pergunta: string, erros?: number): PerguntaDoBanco => ({ licaoId, numero: "1.1", licao: "Lição", fase: "Fase", q: { pergunta, opcoes: ["a", "b"], certa: 0 } as PerguntaDoBanco["q"], erros });
const banco = [p("l1", "O que é força?", 0), p("l1", "O que é massa?", 2), p("l2", "O que é força?")];
const guarda = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }; };

describe("favoritas (puro)", () => {
  it("a marca vale pela lição e pelo texto, sem ligar para acento e caixa", () => {
    expect(marcaDa(banco[0])).toBe(marcaDa(p("l1", "o que e FORCA")));
    expect(marcaDa(banco[0])).not.toBe(marcaDa(banco[2])); expect(marcaDa(banco[0])).not.toBe(marcaDa(banco[1]));
    expect(chaveDoEstudo("Física Básica!")).toBe("zaeon.estudo.favoritas.v1:fisica-basica");
  });
  it("marca, desmarca, filtra, aguenta lixo guardado e respeita o teto", () => {
    const g = guarda();
    expect(alternarFavorita(g, "E", marcaDa(banco[1]))).toEqual([marcaDa(banco[1])]);
    expect(soFavoritas(banco, lerFavoritas(g, "E"))).toEqual([banco[1]]);
    expect(alternarFavorita(g, "E", marcaDa(banco[1]))).toEqual([]);
    g.setItem(chaveDoEstudo("E"), "{quebrado"); expect(lerFavoritas(g, "E")).toEqual([]);
    g.setItem(chaveDoEstudo("E"), JSON.stringify(Array.from({ length: MAX_FAVORITAS }, (_, i) => `m${i}`)));
    const r = alternarFavorita(g, "E", "nova"); expect(r).toHaveLength(MAX_FAVORITAS); expect(r[0]).toBe("m1"); expect(r.at(-1)).toBe("nova");
  });
});

describe("banco de perguntas na tela", () => {
  beforeEach(() => window.localStorage.clear());
  it("marca a favorita, guarda no aparelho e filtra", () => {
    render(<BancoDePerguntas titulo="Física" banco={banco} />);
    expect(screen.getByText("Banco de perguntas (3)")).toBeTruthy();
    const baixar = screen.getByRole("button", { name: "Baixar as favoritas para o Anki" }) as HTMLButtonElement;
    expect(baixar.disabled).toBe(true);
    fireEvent.click(screen.getAllByRole("button", { name: "Marcar como favorita" })[1]);
    expect(screen.getByText("Banco de perguntas (3, 1 favorita)")).toBeTruthy();
    expect(lerFavoritas(window.localStorage, "Física")).toEqual([marcaDa(banco[1])]);
    expect(baixar.disabled).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Só as favoritas" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Tirar das favoritas" }));
    expect(screen.getByText("Nenhuma favorita ainda. Toque na estrela ao lado de uma pergunta.")).toBeTruthy();
  });
});
