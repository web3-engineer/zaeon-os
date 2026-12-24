// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import EscolhaDeSkin from "./EscolhaDeSkin";
import SkinDoLab from "./SkinDoLab";
import { __reiniciarSkins } from "@/lib/skins/preferencia";

beforeEach(() => { localStorage.clear(); __reiniciarSkins(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it("escolher uma cor na sala veste o laboratório na hora, guarda, sobe para a conta e fecha com Esc", async () => {
  const f = vi.spyOn(globalThis, "fetch").mockResolvedValue({ ok: false, status: 401, json: async () => ({}) } as Response);
  render(<><SkinDoLab /><EscolhaDeSkin className="" abre="" /></>);
  fireEvent.click(screen.getByRole("button", { name: "Cores da sala" }));
  expect(screen.getAllByRole("radio")).toHaveLength(7);
  expect(screen.getByRole("radio", { name: "Original" }).getAttribute("aria-checked")).toBe("true");
  fireEvent.click(screen.getByRole("radio", { name: "Bio Room" }));
  expect(document.documentElement.dataset.skin).toBe("bio");
  expect(localStorage.getItem("zaeon.lab.skin")).toBe("bio");
  expect(screen.getByRole("radio", { name: "Bio Room" }).getAttribute("aria-checked")).toBe("true");
  await vi.waitFor(() => expect(f.mock.calls.some(([, i]) => i?.method === "PUT" && String(i.body).includes("bio"))).toBe(true));
  fireEvent.click(screen.getByRole("radio", { name: "Original" }));
  expect(document.documentElement.dataset.skin).toBeUndefined();
  fireEvent.keyDown(document, { key: "Escape" });
  expect(screen.queryByRole("radio")).toBeNull();
});
