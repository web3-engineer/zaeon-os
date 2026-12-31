// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import LevarERever from "./LevarERever";
import { ESTUDO_EXATAS } from "@/lib/estudo/exemploExatas";
import { resumoDoEstudo } from "@/lib/estudo/resultado";
import { bancoDePerguntas, perguntasDoDiagnostico } from "@/lib/estudo/levar";
import type { Arquivo } from "@/lib/estudo/tipos";

afterEach(cleanup);
const arvore = ESTUDO_EXATAS.arvore, arqs = (id: string) => ESTUDO_EXATAS.arquivos.filter((a) => a.noId === id) as unknown as Arquivo[];
describe("levar e rever, no Resumo", () => {
  it("o diagnóstico só libera o resultado com tudo respondido, e indica a lição", () => {
    const onEstudar = vi.fn();
    render(<LevarERever titulo="Exatas" arvore={arvore} resumo={resumoDoEstudo(arvore, new Set(), {}, arqs)} resultados={{}} arquivosDa={arqs} onEstudar={onEstudar} />);
    const ps = perguntasDoDiagnostico(bancoDePerguntas(arvore, arqs), 5);
    const ver = screen.getByRole("button", { name: "Ver por onde começar" }) as HTMLButtonElement;
    expect(ver.disabled).toBe(true);
    const grupos = Array.from(document.querySelectorAll<HTMLElement>("fieldset"));
    ps.forEach((p, i) => {
      const grupo = grupos[i];
      const radios = within(grupo).getAllByRole("radio");
      fireEvent.click(radios[(p.q.certa + 1) % p.q.opcoes.length]);          // erra todas
      fireEvent.click(within(grupo).getByLabelText("Tenho certeza"));
    });
    expect(ver.disabled).toBe(false);
    fireEvent.click(ver);
    expect(screen.getByRole("status").textContent).toContain("você respondeu com certeza e a resposta era outra");
    fireEvent.click(screen.getByRole("button", { name: "Abrir essa lição" }));
    expect(onEstudar).toHaveBeenCalledWith(ps[0].licaoId);
  });
  it("sem lição feita a agenda fica desligada; os cartões e o estudo podem ser baixados", () => {
    render(<LevarERever titulo="Exatas" arvore={arvore} resumo={resumoDoEstudo(arvore, new Set(), {}, arqs)} resultados={{}} arquivosDa={arqs} />);
    expect((screen.getByRole("button", { name: "Baixar a agenda de revisão" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Baixar os cartões para o Anki" }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByText(/A agenda de revisão aparece depois da primeira lição feita/)).toBeTruthy();
  });
});
