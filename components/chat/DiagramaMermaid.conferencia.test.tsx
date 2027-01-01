// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { EVT_PREENCHER_CHAT } from "@/lib/onboarding/tourSala";

vi.mock("mermaid", () => ({ default: { initialize: () => {}, render: async () => ({ svg: "<svg></svg>" }) } }));
import DiagramaMermaid from "./DiagramaMermaid";

afterEach(cleanup);

describe("DiagramaMermaid · conferência do desenho", () => {
  it("fluxograma limpo não mostra conferência", () => {
    const r = render(<DiagramaMermaid codigo={"flowchart TD\n A --> B"} />);
    expect(r.container.querySelector("[data-diagrama-conferencia]")).toBeNull();
  });
  it("com caixa solta, mostra recolhido quantos pontos há e leva o pedido de correção à caixa de mensagem, sem enviar", () => {
    const ouvido = vi.fn(); const ouvir = (e: Event) => ouvido((e as CustomEvent).detail); window.addEventListener(EVT_PREENCHER_CHAT, ouvir);
    const r = render(<DiagramaMermaid json={JSON.stringify({ titulo: "Ciclo", tipo: "flowchart", mermaid: "flowchart TD\n A --> B\n C[Solta]", leitura: "" })} />);
    const d = r.container.querySelector("[data-diagrama-conferencia]") as HTMLDetailsElement;
    expect(d.open).toBe(false); expect(d.querySelector("summary")!.textContent).toBe("Conferência do desenho: 1 ponto a olhar");
    expect(d.querySelector("[data-ponto=solta]")!.textContent).toContain("Solta");
    fireEvent.click(d.querySelector("[data-diagrama-consertar]")!);
    expect(ouvido).toHaveBeenCalledTimes(1); expect(ouvido.mock.calls[0][0].texto).toContain("Refaça o diagrama “Ciclo”");
    window.removeEventListener(EVT_PREENCHER_CHAT, ouvir);
  });
});
