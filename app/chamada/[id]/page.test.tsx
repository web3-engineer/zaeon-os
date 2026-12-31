// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";

const h = vi.hoisted(() => ({ id: "a".repeat(24), convite: "tok.mac" as string | null, status: "authenticated", replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  useParams: () => ({ id: h.id }),
  useSearchParams: () => new URLSearchParams(h.convite ? { convite: h.convite } : {}),
  useRouter: () => ({ replace: h.replace }),
}));
vi.mock("next-auth/react", () => ({ useSession: () => ({ status: h.status }) }));
vi.mock("next/link", () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }));
import PaginaDaChamada from "./page";

const ID = "a".repeat(24);
beforeEach(() => { h.id = ID; h.convite = "tok.mac"; h.status = "authenticated"; h.replace.mockReset(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const responde = (status: number) => vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status }));

describe("/chamada/:id", () => {
  it("logado: entra pelo convite e vai para a Sala com o estudo, sem levar o convite no endereço", async () => {
    const f = responde(200);
    render(<PaginaDaChamada />);
    expect(screen.getByRole("status").textContent).toBe("Entrando no estudo…");
    await waitFor(() => expect(h.replace).toHaveBeenCalledWith(`/research-lab?tab=sala-de-estudos&estudo=${ID}`));
    expect(f).toHaveBeenCalledTimes(1);
    const [url, init] = f.mock.calls[0]!;
    expect(url).toBe(`/api/estudo/${ID}/chamada`);
    expect(init?.method).toBe("PUT");
    expect(JSON.parse(String(init?.body))).toEqual({ convite: "tok.mac" });
  });
  it("sem sessão: vai para o login e volta para este mesmo link; não chama o servidor", async () => {
    const f = responde(200);
    h.status = "unauthenticated";
    render(<PaginaDaChamada />);
    await waitFor(() => expect(h.replace).toHaveBeenCalledWith(`/login?callbackUrl=${encodeURIComponent(`/chamada/${ID}?convite=tok.mac`)}`));
    expect(f).not.toHaveBeenCalled();
  });
  it("enquanto a sessão carrega, espera", () => {
    const f = responde(200);
    h.status = "loading";
    render(<PaginaDaChamada />);
    expect(h.replace).not.toHaveBeenCalled();
    expect(f).not.toHaveBeenCalled();
  });
  it("convite que não vale mais: avisa e mostra o caminho da Sala", async () => {
    responde(404);
    render(<PaginaDaChamada />);
    expect(await screen.findByText("Este convite não vale mais")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Ir para a Sala de Estudos" }).getAttribute("href")).toBe("/research-lab?tab=sala-de-estudos");
    expect(h.replace).not.toHaveBeenCalled();
  });
  it("link sem convite ou com id torto: avisa sem chamar o servidor nem o login", async () => {
    const f = responde(200);
    h.convite = null;
    render(<PaginaDaChamada />);
    expect(await screen.findByText("Este convite não vale mais")).toBeTruthy();
    cleanup();
    h.convite = "tok.mac"; h.id = "x"; h.status = "unauthenticated";
    render(<PaginaDaChamada />);
    expect(await screen.findByText("Este convite não vale mais")).toBeTruthy();
    expect(f).not.toHaveBeenCalled();
    expect(h.replace).not.toHaveBeenCalled();
  });
});
