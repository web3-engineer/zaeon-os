// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import PaginaDaBancada from "./PaginaDaBancada";

afterEach(cleanup);
describe("página da bancada", () => {
  it("tem os quatro grupos, na ordem, cada um com as suas ferramentas; as mais novas começam fechadas", () => {
    const { container } = render(<PaginaDaBancada />);
    const grupos = [...container.querySelectorAll("[data-grupo]")];
    expect(grupos.map((g) => g.getAttribute("data-grupo"))).toEqual(["Engenharia", "Ciência", "Documentos", "Agentes e código"]);
    expect(grupos.map((g) => g.querySelector("h2")!.textContent)).toEqual(["Engenharia", "Ciência", "Documentos", "Agentes e código"]);
    expect(grupos.map((g) => g.children.length - 1)).toEqual([9, 17, 8, 18]);
    expect(grupos[1].querySelector("[data-analise-de-resultados]")).not.toBeNull(); expect([...grupos[1].querySelectorAll(":scope > details > summary")].map((s) => s.textContent)).toEqual(["Validação de método analítico", "Caderno da pesquisa", "Árvore de pesquisa", "Seleção de repositórios e conjuntos de dados", "O que a área exige do experimento", "Outra pessoa consegue repetir o experimento?", "Conferência de código de experimento", "Experimento incremental", "Onde a corrida devia ter parado", "Próximo passo do experimento", "Proveniência de dados", "Os números do texto estão na fonte?", "Que nota têm as fontes do texto?", "O texto promete mais do que os resultados mostram?", "Oficina de hipótese", "Animação matemática"]);
    expect([...grupos[3].querySelectorAll(":scope > details > summary")].map((s) => s.textContent)).toEqual(["Varredura de segurança da configuração de um agente", "Configuração em camadas com travas", "Conferir a configuração de uma instalação", "Limpar um registro antes de compartilhar", "Memória do projeto a partir do git", "Navegar pelo contexto como arquivos", "Medição da busca na memória", "Mapa do código", "Triagem de issues", "Agentes em paralelo sem colisão", "Fluxo com etapas e aprovações", "Encadear passos sem gastar modelo", "Editor de habilidade", "Revisão de segurança do seu código", "Preparar um diff para revisão", "Ler a trilha de uma tarefa", "Comparar duas respostas às cegas"]);
    expect([...container.querySelectorAll("[data-grupo] > details")].every((d) => !(d as HTMLDetailsElement).open)).toBe(true);
    expect(container.querySelector("h1")!.textContent).toBe("Bancada de engenharia");
  });
});
