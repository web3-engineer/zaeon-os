// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import ResumoDaPessoa from "./ResumoDaPessoa";
import TempoDaLicao from "./TempoDaLicao";
import { ESTUDO_EXATAS } from "@/lib/estudo/exemploExatas";
import { chaveDaPergunta, resumoDoEstudo } from "@/lib/estudo/resultado";
import type { ArquivoSala } from "../useEstudo";

afterEach(cleanup);
const arvore = ESTUDO_EXATAS.arvore, arqs = (id: string) => ESTUDO_EXATAS.arquivos.filter((a) => a.noId === id) as unknown as ArquivoSala[];
const l = resumoDoEstudo(arvore, new Set(), {}, arqs).fases.flatMap((f) => f.licoes).find((x) => x.perguntas.length > 1)!;
const abrir = (o: Partial<Parameters<typeof ResumoDaPessoa>[0]> = {}) => {
  const p = { titulo: "Anatomia", arvore, feitas: new Set<string>(), resultados: {}, arquivosDa: arqs, licao: null, edita: true, onEstudar: vi.fn(), onEditar: vi.fn(), ...o };
  render(<ResumoDaPessoa {...p} />);
  return p;
};
describe("ResumoDaPessoa", () => {
  it("nada aberto: diz isso e não mostra pontos nem perguntas", () => {
    abrir();
    expect(screen.getByText(/ainda não abriu nenhuma lição/)).toBeTruthy();
    // os dois blocos do fim (Por onde começar, Levar e rever) são <details>; nas lições não há nenhum
    expect(document.querySelector("[data-licao] details")).toBeNull();
  });
  it("o resultado em cima; na lição, até onde foi e cada pergunta; Continuar e Editar", () => {
    const p = abrir({ resultados: { [l.id]: { vistos: 2, total: l.total, seg: 125, resp: { [chaveDaPergunta(l.perguntas[0].pergunta)]: 0, [chaveDaPergunta(l.perguntas[1].pergunta)]: 1 } } } });
    expect(screen.getByText("50%")).toBeTruthy();
    const item = within(document.querySelector<HTMLElement>(`[data-licao="${l.id}"]`)!);
    expect(item.getByText(new RegExp(`parou no card 2 de ${l.total}`))).toBeTruthy();
    expect(item.getByText("1 de 2 de primeira")).toBeTruthy();
    expect(item.getByText("Acertou de primeira")).toBeTruthy();
    expect(item.getByText("Acertou na 2ª tentativa")).toBeTruthy();
    fireEvent.click(item.getByRole("button", { name: "Continuar" }));
    expect(p.onEstudar).toHaveBeenCalledWith(l.id);
    fireEvent.click(screen.getByRole("button", { name: "Editar" }));
    expect(p.onEditar).toHaveBeenCalled();
  });
  it("quem só lê: “Ver os arquivos” no lugar de Editar", () => {
    abrir({ edita: false });
    expect(screen.queryByRole("button", { name: "Editar" })).toBeNull();
    expect(screen.getByRole("button", { name: "Ver os arquivos" })).toBeTruthy();
  });
});
describe("TempoDaLicao", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });
  it("conta de onde parou, avisa uma vez quando acaba, passa a mostrar o que passou e guarda ao sair", () => {
    const onSegundos = vi.fn(), onAcabou = vi.fn();
    const { unmount } = render(<TempoDaLicao minutos={3} inicio={170} cor="#0ff" onSegundos={onSegundos} onAcabou={onAcabou} />);
    expect(screen.getByRole("timer").textContent).toBe("0:10");
    act(() => { vi.advanceTimersByTime(12_000); });
    expect(screen.getByRole("timer").textContent).toBe("+0:02");
    expect(onAcabou).toHaveBeenCalledTimes(1);
    expect(onSegundos).not.toHaveBeenCalled();
    unmount();
    expect(onSegundos).toHaveBeenCalledWith(182);
  });
  it("com a aba escondida não conta", () => {
    const v = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    render(<TempoDaLicao minutos={3} inicio={0} cor="#0ff" onSegundos={vi.fn()} />);
    act(() => { vi.advanceTimersByTime(30_000); });
    expect(screen.getByRole("timer").textContent).toBe("3:00");
    v.mockRestore();
  });
});
