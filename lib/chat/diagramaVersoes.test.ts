import { beforeEach, describe, expect, it, vi } from "vitest";
import { diferencaDeDiagramas, limparSeMudou, limparVersoes, MAX_VERSOES, ouvirVersoes, registrarVersao, versoesDe } from "./diagramaVersoes";

beforeEach(() => limparVersoes());
const v1 = "flowchart TD\n  A[Login] --> B[Painel]\n  B --> C[Sair]", v2 = "flowchart TD\n  A[Login] --> B[Painel]\n  B --> D[Relatório]\n  D --> C[Sair]";

describe("versões de um diagrama na conversa", () => {
  it("a fila é por título (sem ligar para acento e caixa), não repete versão e avisa quem ouve", () => {
    const ouvinte = vi.fn(), parar = ouvirVersoes(ouvinte);
    registrarVersao("Fluxo de Acesso", v1); registrarVersao("fluxo  de acesso", v1); registrarVersao("Fluxo de acesso", v2); registrarVersao("", v2); registrarVersao("Outro", "  ");
    expect(versoesDe("FLUXO DE ACESSO")).toEqual([v1, v2]); expect(versoesDe("Outro")).toEqual([]); expect(ouvinte).toHaveBeenCalledTimes(2);
    expect(versoesDe("nada")).toBe(versoesDe("nada mesmo")); // o vazio é sempre o mesmo objeto: a tela não redesenha à toa
    parar(); registrarVersao("Fluxo de acesso", v1 + "\n  C --> A"); expect(ouvinte).toHaveBeenCalledTimes(2);
    limparVersoes(); expect(versoesDe("Fluxo de acesso")).toEqual([]);
  });
  it("guarda só as últimas versões", () => {
    for (let i = 0; i < MAX_VERSOES + 3; i++) registrarVersao("t", `flowchart TD\n  A --> N${i}`);
    expect(versoesDe("t")).toHaveLength(MAX_VERSOES); expect(versoesDe("t")[0]).toContain("N3");
  });
  it("a diferença diz as linhas que entraram e as que saíram, sem ligar para espaços nem comentários", () => {
    expect(diferencaDeDiagramas(v1, v2)).toEqual({ entraram: ["B --> D[Relatório]", "D --> C[Sair]"], sairam: ["B --> C[Sair]"] });
    expect(diferencaDeDiagramas(v1, "flowchart TD\n%% nota\n    A[Login]   -->   B[Painel]\n  B --> C[Sair]")).toEqual({ entraram: [], sairam: [] });
    expect(diferencaDeDiagramas("flowchart TD\n A --> B\n A --> B", "flowchart LR\n A --> B")).toEqual({ entraram: ["flowchart LR"], sairam: ["flowchart TD", "A --> B"] });
  });
  it("trocar de conversa limpa uma vez, sem avisar; na mesma conversa não limpa", () => {
    const guarda = { current: null as string | null }, ouvinte = vi.fn();
    limparSeMudou(guarda, "c1"); registrarVersao("t", v1); const parar = ouvirVersoes(ouvinte);
    limparSeMudou(guarda, "c1"); expect(versoesDe("t")).toEqual([v1]);
    limparSeMudou(guarda, "c2"); expect(versoesDe("t")).toEqual([]); expect(guarda.current).toBe("c2"); expect(ouvinte).not.toHaveBeenCalled(); parar();
  });
});
