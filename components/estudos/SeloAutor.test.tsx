// @vitest-environment jsdom
import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import SeloAutor from "./SeloAutor";

afterEach(cleanup);
describe("<SeloAutor />", () => {
  it("com selo → link pra página pública da prova", () => {
    render(<SeloAutor trilha="Solana Blockchain Basics" slug="contas" />);
    const a = screen.getByRole("link", { name: /Autor verificado · Solana Blockchain Basics/ });
    expect(a.getAttribute("href")).toBe("/verificado/contas");
  });
  it("sem trilha → nada", () => {
    const { container } = render(<SeloAutor trilha={undefined} slug="contas" />);
    expect(container.textContent).toBe("");
  });
});
