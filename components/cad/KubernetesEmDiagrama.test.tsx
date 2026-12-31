// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

vi.mock("@/components/chat/DiagramaMermaid", () => ({ default: ({ codigo }: { codigo?: string }) => <pre data-mermaid>{codigo}</pre> }));
import KubernetesEmDiagrama from "./KubernetesEmDiagrama";

afterEach(cleanup);
describe("kubernetes em diagrama, na tela", () => {
  it("começa fechada e vazia; mostra a contagem, os avisos e entrega o diagrama; texto sem objeto vira recado", () => {
    const { container } = render(<KubernetesEmDiagrama />);
    expect((container.querySelector("details") as HTMLDetailsElement).open).toBe(false); expect(screen.queryByRole("status")).toBeNull(); expect(container.querySelector("[data-mermaid]")).toBeNull();
    fireEvent.change(screen.getByLabelText("Manifestos em YAML"), { target: { value: "kind: Service\nmetadata: {name: web}\nspec: {selector: {app: web}}\n---\nkind: Deployment\nmetadata: {name: web}\nspec:\n  template:\n    metadata: {labels: {app: web}}\n    spec:\n      containers:\n      - envFrom:\n        - secretRef: {name: chaves}\n" } });
    expect(screen.getByRole("status").textContent).toBe("2 objetos, 1 ligação, 1 aviso."); expect([...container.querySelectorAll("[data-avisos] li")].map((l) => l.textContent)).toEqual(["Deployment web aponta para Secret chaves, que não está neste texto."]);
    expect(container.querySelector("[data-mermaid]")!.textContent).toContain("k_default_Service_web -->|seleciona| k_default_Deployment_web");
    fireEvent.change(screen.getByLabelText("Manifestos em YAML"), { target: { value: "nada aqui" } });
    expect(screen.getByRole("alert").textContent).toBe("Não achei nenhum objeto com kind e metadata.name neste texto."); expect(container.querySelector("[data-mermaid]")).toBeNull();
  });
});
