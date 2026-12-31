import { describe, expect, it } from "vitest";
import { classificarAtividade } from "@/components/research/useAtividadeDiretora";

describe("atividade da diretora", () => {
  it("reconhece pesquisa informada pelo serviço", () => {
    expect(classificarAtividade("Buscando fontes verificadas")).toBe("pesquisando");
    expect(classificarAtividade("Pesquisando na web")).toBe("pesquisando");
    expect(classificarAtividade("Planejando")).toBe("pensando");
  });
  it("distingue escrita e pergunta", () => {
    expect(classificarAtividade("Redigindo")).toBe("escrevendo");
    expect(classificarAtividade(undefined, "Aqui está o resultado.")).toBe("escrevendo");
    expect(classificarAtividade(undefined, "Qual tema você prefere?")).toBe("perguntando");
  });
});
