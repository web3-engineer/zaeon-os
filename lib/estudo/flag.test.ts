import { describe, expect, it, vi } from "vitest";

const mercado = vi.hoisted(() => ({ on: true }));
vi.mock("@/lib/mercado/flags", () => ({ mercadoCompleto: () => mercado.on }));

import { estudoCursoOn, estudoGeradorOn } from "./flag";
import { progressoRevisao, type NoEstudo } from "./tipos";

describe("estudoCursoOn", () => {
  it("liga só com ESTUDO_CURSO, ESTUDO_ARTEFATO e o marketplace completo", () => {
    mercado.on = true;
    expect(estudoCursoOn({ ESTUDO_CURSO: "1", ESTUDO_ARTEFATO: "1" })).toBe(true);
  });
  it("sem ESTUDO_ARTEFATO: desligada", () => {
    mercado.on = true;
    expect(estudoCursoOn({ ESTUDO_CURSO: "1" })).toBe(false);
  });
  it("marketplace incompleto: desligada", () => {
    mercado.on = false;
    expect(estudoCursoOn({ ESTUDO_CURSO: "1", ESTUDO_ARTEFATO: "1" })).toBe(false);
  });
  it("sem ESTUDO_CURSO: desligada", () => {
    mercado.on = true;
    expect(estudoCursoOn({ ESTUDO_ARTEFATO: "1" })).toBe(false);
  });
});

describe("estudoGeradorOn", () => {
  it("liga só com ESTUDO_GERADOR e ESTUDO_ARTEFATO", () => {
    expect(estudoGeradorOn({ ESTUDO_GERADOR: "1", ESTUDO_ARTEFATO: "1" })).toBe(true);
    expect(estudoGeradorOn({ ESTUDO_GERADOR: "1" })).toBe(false);
    expect(estudoGeradorOn({ ESTUDO_ARTEFATO: "1" })).toBe(false);
    expect(estudoGeradorOn({ ESTUDO_GERADOR: "true", ESTUDO_ARTEFATO: "1" })).toBe(false);
  });
});

describe("progressoRevisao", () => {
  it("ajustar e pendente não contam como revisadas", () => {
    const l = (id: string, revisao: NoEstudo["revisao"]): NoEstudo => ({ id, tipo: "licao", titulo: id, filhos: [], revisao });
    const r = progressoRevisao([{ id: "m", tipo: "modulo", titulo: "m", filhos: [l("a", "agentes"), l("b", "ajustar"), l("c", "pendente"), l("d", "professor")] }]);
    expect(r).toEqual({ licoes: 4, revisadas: 2 });
  });
});
