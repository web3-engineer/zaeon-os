// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

afterEach(cleanup);
import BlocoComVisao, { visaoDoBloco } from "./BlocoComVisao";
import { SugestoesDeComando } from "./SugestoesDeComando";
import type { Armazem } from "@/lib/chat/threads";

const armazem = (): Armazem => { const m = new Map<string, string>(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: (k) => { m.delete(k); } }; };

describe("bloco de código com leitura visual", () => {
  it("Terraform com dois recursos ou mais vira diagrama; o resto segue como código", () => {
    const v = visaoDoBloco("HCL", 'resource "aws_vpc" "p" {}\nresource "aws_subnet" "a" { vpc_id = aws_vpc.p.id }');
    expect(v).toMatchObject({ tipo: "infra", resumo: "2 recursos, 1 ligações. A seta sai de quem usa." });
    expect(v && v.tipo === "infra" ? v.mermaid : "").toContain("aws_subnet_a --> aws_vpc_p");
    expect(visaoDoBloco("terraform", 'resource "aws_vpc" "p" {}')).toBeNull();
    expect(visaoDoBloco("terraform", 'resource "aws_vpc" "p" {\n  cidr')).toBeNull();
    expect(visaoDoBloco("python", 'resource "a_b" "c" {}\nresource "a_b" "d" {}')).toBeNull();
  });
  it("CSV com cabeçalho, duas linhas e número vira painel", () => {
    expect(visaoDoBloco("csv", "grupo,nota\nA,7\nB,9")).toEqual({ tipo: "dados" });
    expect(visaoDoBloco("csv", "grupo,nota\nA,7")).toBeNull();
    expect(visaoDoBloco("csv", "nome,cidade\nAna,Recife\nBia,Natal")).toBeNull();
    expect(visaoDoBloco(undefined, "a,b\n1,2\n3,4")).toBeNull();
  });
  it("deck em JSON vira a lista dos slides com o botão de baixar; JSON comum segue como código", () => {
    const deck = JSON.stringify([{ titulo: "As vendas caíram", conteudo: "trimestre" }, { titulo: "Três causas", conteudo: "- preço\n- estoque" }]);
    const v = visaoDoBloco("json", deck); expect(v?.tipo).toBe("deck");
    expect(visaoDoBloco("json", '{"a":1}')).toBeNull(); expect(visaoDoBloco("json", deck.slice(0, 30))).toBeNull(); expect(visaoDoBloco("python", deck)).toBeNull();
    render(<BlocoComVisao lang="json" codigo={deck} visao={v!} />);
    expect(document.querySelectorAll("[data-deck] li")).toHaveLength(2); expect(screen.getByText("Três causas")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Baixar os slides (PPTX)" })).toBeTruthy(); expect(document.querySelector("details")?.hasAttribute("open")).toBe(false);
  });
});

describe("sugestões de comando de barra", () => {
  it("aparecem só enquanto o nome é digitado e completam ao clicar", () => {
    const a = armazem(), escolher = vi.fn();
    const { rerender } = render(<SugestoesDeComando texto="/re" armazem={a} aoEscolher={escolher} />);
    fireEvent.click(screen.getByRole("button", { name: "/resumo" }));
    expect(escolher).toHaveBeenCalledWith("/resumo ");
    rerender(<SugestoesDeComando texto="/resumo do texto" armazem={a} aoEscolher={escolher} />);
    expect(screen.queryByRole("list")).toBeNull();
    rerender(<SugestoesDeComando texto="oi /re" armazem={a} aoEscolher={escolher} />);
    expect(screen.queryByRole("list")).toBeNull();
    rerender(<SugestoesDeComando texto="/" armazem={a} aoEscolher={escolher} />);
    expect(screen.getAllByRole("button")).toHaveLength(4);
  });
});
