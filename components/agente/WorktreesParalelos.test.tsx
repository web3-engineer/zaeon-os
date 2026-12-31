// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import WorktreesParalelos from "./WorktreesParalelos";

afterEach(cleanup);
const T = /^Tarefas, uma por linha/;
describe("agentes em paralelo sem colisão, na tela", () => {
  it("começa fechada e vazia; as tarefas viram rodadas, colisões e comandos, e os campos mudam os comandos", () => {
    const { container } = render(<WorktreesParalelos />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); expect(screen.queryByRole("status")).toBeNull();
    fireEvent.change(screen.getByLabelText(T), { target: { value: "api: app/api/, lib/db.ts\ntela: components/\nbanco: lib/db.ts\nrevisão" } });
    expect(screen.getByRole("status").textContent).toBe("4 tarefas em 2 rodadas; 1 par mexe no mesmo lugar.");
    expect([...container.querySelectorAll("[data-rodadas] li")].map((l) => l.textContent)).toEqual(["api, tela, revisão (podem correr juntas)", "banco (depois de juntar a rodada anterior ao ramo base)"]);
    expect(container.querySelector("[data-colisoes]")!.textContent).toContain("api e banco: lib/db.ts"); expect(container.querySelector("[data-avisos]")!.textContent).toContain("revisão não diz em que arquivos mexe");
    expect(container.querySelector("[data-comandos]")!.textContent).toContain("git worktree add ../repo-banco -b agente/banco main");
    fireEvent.change(screen.getByLabelText("Ramo base"), { target: { value: "dev" } }); fireEvent.change(screen.getByLabelText("Prefixo dos ramos"), { target: { value: "claude" } }); fireEvent.change(screen.getByLabelText("Nome da pasta do repositório"), { target: { value: "Zaeon" } });
    expect(container.querySelector("[data-comandos]")!.textContent).toContain("git worktree add ../zaeon-api -b claude/api dev");
    fireEvent.change(screen.getByLabelText("Ramo base"), { target: { value: "x; rm -rf ~" } }); expect(container.querySelector("[data-comandos]")!.textContent).not.toContain("rm -rf"); expect(container.querySelector("[data-avisos]")!.textContent).toContain("O ramo base tinha caracteres que não cabem num comando; usei main.");
  });
  it("uma tarefa só dá uma rodada sem colisão; texto sem nome avisa", () => {
    render(<WorktreesParalelos />);
    fireEvent.change(screen.getByLabelText(T), { target: { value: "docs: docs/" } }); expect(screen.getByRole("status").textContent).toBe("1 tarefa em 1 rodada; nenhuma mexe no mesmo lugar que outra.");
    fireEvent.change(screen.getByLabelText(T), { target: { value: "???" } }); expect(screen.getByRole("alert").textContent).toMatch(/^Não reconheci nenhuma tarefa/);
  });
});
