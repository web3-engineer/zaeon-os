// @vitest-environment jsdom
/** Seção App da página inicial: o botão de Windows, o APK do Android, e o destaque do aparelho. */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, cleanup, waitFor } from "@testing-library/react";
import { LANCAMENTOS } from "@/lib/apps/downloads";
import BaixarApp from "./BaixarApp";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o?.versao ? `${k}|${o.versao}` : k) }),
}));
vi.mock("@/components/ui/MolecularText", () => ({ default: ({ text }: { text: string }) => <>{text}</> }));

const comoAparelho = (agente: string, toques = 0) => {
  vi.stubGlobal("navigator", { userAgent: agente, maxTouchPoints: toques });
};

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("seção App", () => {
  it("o botão de Windows vai para a rota fixa e a nota mostra a versão publicada", () => {
    const { container } = render(<BaixarApp />);
    const botao = container.querySelector<HTMLAnchorElement>('a[data-baixar="windows"]')!;
    expect(botao.getAttribute("href")).toBe("/baixar/windows");
    expect(botao.textContent).toContain("landing.interface.app_windows_baixar");
    expect(container.textContent).toContain(`landing.interface.app_windows_nota|${LANCAMENTOS.windows!.versao}`);
  });

  it("o Android baixa o APK pela rota fixa, com a versão na nota, e não manda mais instalar pelo Chrome", () => {
    const { container } = render(<BaixarApp />);
    const android = container.querySelector('[data-app="android"]')!;
    const botao = android.querySelector<HTMLAnchorElement>('a[data-baixar="android"]')!;
    expect(botao.getAttribute("href")).toBe("/baixar/android");
    expect(botao.textContent).toContain("landing.interface.app_android_baixar");
    expect(botao.className).toContain("min-h-[44px]");
    expect(android.textContent).toContain(`landing.interface.app_android_nota|${LANCAMENTOS.android!.versao}`);
    expect(android.textContent).not.toContain("landing.interface.app_android_passos");
  });

  it("o iPhone não promete loja: só o caminho da Tela de Início", () => {
    const { container } = render(<BaixarApp />);
    const iphone = container.querySelector('[data-app="iphone"]')!;
    expect(iphone.textContent).toContain("landing.interface.app_iphone_passos");
    expect(iphone.querySelector("a")).toBeNull();
  });

  it("marca o cartão do aparelho de quem lê, e só ele", async () => {
    comoAparelho("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36", 5);
    const { container } = render(<BaixarApp />);
    await waitFor(() => expect(container.querySelector('[data-app="android"]')!.hasAttribute("data-este")).toBe(true));
    expect(container.querySelectorAll("[data-este]")).toHaveLength(1);
    expect(container.querySelector('[data-app="android"]')!.textContent).toContain("landing.interface.app_este");
  });

  it("num Mac ou Linux nenhum cartão vem marcado", async () => {
    comoAparelho("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131 Safari/537.36");
    const { container } = render(<BaixarApp />);
    await new Promise((r) => setTimeout(r, 20));
    expect(container.querySelectorAll("[data-este]")).toHaveLength(0);
  });

  it("a seção tem a âncora que o menu e o rodapé usam, e os alvos de toque têm 44 px", () => {
    const { container } = render(<BaixarApp />);
    expect(container.querySelector("section#app")).not.toBeNull();
    expect(container.querySelector('a[data-baixar="windows"]')!.className).toContain("min-h-[44px]");
  });
});
