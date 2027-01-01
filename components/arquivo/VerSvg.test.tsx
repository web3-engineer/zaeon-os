// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import VerSvg from "./VerSvg";

afterEach(cleanup);
const colar = (c: HTMLElement, t: string) => fireEvent.change(c.querySelector("[data-codigo]")!, { target: { value: t } });
describe("ver um SVG com laudo, na tela", () => {
  it("nasce fechado; SVG limpo colado aparece como IMAGEM (nunca como elemento da página) com as medidas e o selo de limpo", () => {
    const { container } = render(<VerSvg />);
    expect((container.querySelector("[data-ver-svg]") as HTMLDetailsElement).open).toBe(false);
    colar(container, `<svg width="40" height="20" viewBox="0 0 40 20"><rect/><circle/></svg>`);
    const img = container.querySelector("[data-imagem]") as HTMLImageElement;
    expect(img.tagName).toBe("IMG"); expect(img.getAttribute("src")!.startsWith("data:image/svg+xml;charset=utf-8,")).toBe(true);
    expect(container.querySelector("[data-palco] svg")).toBeNull(); expect(container.querySelector("rect")).toBeNull();
    expect(container.querySelector("[data-resumo]")!.textContent).toBe("3 elementos, 70 letras.");
    expect(container.querySelector("[data-medidas]")!.textContent).toBe("Tamanho declarado: 40 × 20. Área do desenho: 0 0 40 20.");
    expect(container.querySelector("[data-tags]")!.textContent).toBe("Feito de: 1 circle, 1 rect.");
    expect(container.querySelector("[data-limpo]")).not.toBeNull(); expect(container.querySelector("[data-avisos]")).toBeNull();
    fireEvent.click(container.querySelector("[data-fundo]")!); expect(container.querySelector("[data-palco]")!.className).toContain("bg-slate-900");
  });
  it("SVG com script: o aviso aparece, o selo de limpo some, e nenhum script entra na página", () => {
    const { container } = render(<VerSvg />);
    colar(container, `<svg onload="x()"><script>window.__svgRodou = true</script><rect/></svg>`);
    expect(container.querySelector("[data-avisos]")!.textContent).toContain("1 bloco de script"); expect(container.querySelector("[data-limpo]")).toBeNull();
    expect(container.querySelector("script")).toBeNull(); expect((window as any).__svgRodou).toBeUndefined();
  });
  it("arquivo escolhido é lido e mostrado com o nome; o que não é SVG dá erro em palavras, sem imagem", async () => {
    const { container } = render(<VerSvg />);
    fireEvent.change(container.querySelector("[data-arquivo]")!, { target: { files: [new File(["<svg><path/></svg>"], "logo.svg", { type: "image/svg+xml" })] } });
    await waitFor(() => expect(container.querySelector("[data-resumo]")).not.toBeNull());
    expect(container.querySelector("[data-resumo]")!.textContent).toBe("logo.svg: 2 elementos, 18 letras.");
    expect((container.querySelector("[data-imagem]") as HTMLImageElement).alt).toBe("Desenho do arquivo logo.svg");
    colar(container, "<html><body>oi</body></html>");
    expect(container.querySelector("[data-erro]")!.textContent).toContain("não parece um SVG"); expect(container.querySelector("[data-imagem]")).toBeNull();
  });
});
