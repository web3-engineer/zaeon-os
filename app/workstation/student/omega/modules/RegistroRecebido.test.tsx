// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import RegistroRecebido from "./RegistroRecebido";
import { manifestoDaPesquisa, textoParaSoma } from "@/lib/scholar/rigor-indice";
import type { EvidenceRecord, Paper } from "@/lib/scholar/types";

afterEach(cleanup);
const p = (id: string, title: string): Paper => ({ id, title, authors: ["Silva, Ana"], year: 2021, openAccess: true, sources: ["openalex"] });
const e = (paperId: string, claim: string): EvidenceRecord => ({ paperId, claim, quote: "q", confidence: "high", verified: true, fullTextAvailable: true });
const somar = async (t: string) => (t.length.toString(16) + "a".repeat(64)).slice(0, 64);   // soma de mentira, estável, para o jsdom
const AQUI = () => manifestoDaPesquisa({ pergunta: "Como o rim filtra?", references: [p("a", "Filtração renal"), p("n", "Fonte nova")], evidence: [e("a", "O rim filtra por pressão.")] }, "");
const LA = manifestoDaPesquisa({ pergunta: "Como o rim filtra?", references: [p("a", "Filtração renal"), p("r", "RETRACTED: Urina")], evidence: [e("a", "O rim filtra por pressão."), e("r", "A urina nasce pronta.")] }, "2026-12-30T10:00:00.000Z");
const manda = (container: HTMLElement, texto: string, nome = "registro.json") => fireEvent.change(container.querySelector("input[type=file]")!, { target: { files: [new File([texto], nome, { type: "application/json" })] } });

describe("registro recebido, na tela", () => {
  it("começa fechado; abre o arquivo, diz que a soma confere e mostra o que só um lado tem", async () => {
    const { container } = render(<RegistroRecebido atual={AQUI} somar={somar} />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); expect(screen.queryByRole("status")).toBeNull();
    manda(container, JSON.stringify({ ...LA, soma: await somar(textoParaSoma(LA)) }));
    await waitFor(() => expect(container.querySelector("[data-soma]")).not.toBeNull());
    expect(container.querySelector("[data-soma]")!.getAttribute("data-soma")).toBe("confere"); expect(screen.getByRole("status").textContent).toMatch(/^A soma confere/);
    expect(container.querySelector("[data-comparacao]")!.textContent).toBe("Em comum: 1 fonte e 1 afirmação. Só no registro: 1 fonte e 1 afirmação. Só aqui: 1 fonte e 0 afirmações.");
    expect(container.querySelector("[data-lista='fontes-la'] li")!.textContent).toBe("RETRACTED: Urina (2021)"); expect(container.querySelector("[data-lista='fontes-aqui'] li")!.textContent).toBe("Fonte nova (2021)");
    expect(container.querySelector("[data-lista='afirmacoes-la'] li")!.textContent).toBe("A urina nasce pronta."); expect(container.querySelector("[data-lista='afirmacoes-aqui']")).toBeNull(); expect(container.querySelector("[data-lista='retratadas'] li")!.textContent).toBe("RETRACTED: Urina");
  });
  it("acusa conteúdo alterado e recusa arquivo que não é registro", async () => {
    const { container } = render(<RegistroRecebido atual={AQUI} somar={somar} />);
    manda(container, JSON.stringify({ ...LA, pergunta: "Outra pergunta, bem mais comprida que a original", soma: await somar(textoParaSoma(LA)) }));
    await waitFor(() => expect(container.querySelector("[data-soma]")).not.toBeNull());
    expect(container.querySelector("[data-soma]")!.getAttribute("data-soma")).toBe("alterado"); expect(container.textContent).toContain("A pergunta do registro não é a desta pesquisa");
    manda(container, '{"qualquer":"coisa"}');
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("Este arquivo não é um registro de pesquisa da Zaeon (versão 1).")); expect(container.querySelector("[data-soma]")).toBeNull();
  });
});
