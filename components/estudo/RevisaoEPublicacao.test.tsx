// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { NoEstudo } from "@/lib/estudo/tipos";
import { _zerarFlagEstudo } from "./useEstudoFlag";
import type { ArquivoSala, FonteEstudo } from "./useEstudo";
import RevisaoEPublicacao from "./RevisaoEPublicacao";

afterEach(() => { cleanup(); vi.restoreAllMocks(); _zerarFlagEstudo(); });

const licao = (id: string, titulo: string, o: Partial<NoEstudo> = {}): NoEstudo => ({ id, tipo: "licao", titulo, filhos: [], revisao: "pendente", ...o });
const arq = (id: string, noId: string): ArquivoSala => ({ id, noId, nome: `${id}.md`, tipo: "texto", conteudo: "x", origem: "chat", criadoEm: 0 });

function flag(curso: boolean) {
  vi.spyOn(globalThis, "fetch").mockImplementation(async (u: any) => {
    if (String(u) === "/api/estudo/flag") return { ok: true, status: 200, json: async () => ({ ligado: true, curso }) } as Response;
    throw new Error(`fetch inesperado: ${u}`);
  });
}

function fonte(o: Partial<FonteEstudo> & { licoes?: NoEstudo[] } = {}): FonteEstudo {
  const licoes = o.licoes ?? [licao("l1", "Crânio"), licao("l2", "Coluna")];
  return {
    estudo: { id: "e1", titulo: "Anatomia", rev: 1, status: "rascunho", arvore: [{ id: "m1", tipo: "modulo", titulo: "Ossos", filhos: licoes }] },
    arquivos: licoes.map((l, i) => arq(`a${i + 1}`, l.id)),
    papel: "dono", eu: "eu1", carregando: false, erro: null, aviso: null, limparAviso: () => {},
    salvarArvore: async () => true, moverArquivo: async () => true, renomearArquivo: async () => true, apagarArquivo: async () => true,
    recarregar: async () => {},
    academico: false, curso: null,
    revisar: vi.fn(async () => null), publicar: vi.fn(async () => ({ ok: false as const, code: "falha" })), retirar: vi.fn(async () => true),
    ...o,
  };
}
const aprovadas = (n = 2) => Array.from({ length: n }, (_, i) => licao(`l${i + 1}`, `L${i + 1}`, { revisao: "agentes" }));

describe("RevisaoEPublicacao", () => {
  it("só o dono vê o botão; editor e leitor não", async () => {
    flag(true);
    const { rerender } = render(<RevisaoEPublicacao fonte={fonte()} />);
    await screen.findByRole("button", { name: "Revisar com os agentes" });
    rerender(<RevisaoEPublicacao fonte={fonte({ papel: "editor" })} />);
    expect(screen.queryByRole("button", { name: "Revisar com os agentes" })).toBeNull();
    rerender(<RevisaoEPublicacao fonte={fonte({ papel: "leitor" })} />);
    expect(screen.queryByRole("button", { name: "Revisar com os agentes" })).toBeNull();
  });

  it("flag desligada não mostra nada", async () => {
    flag(false);
    const { container } = render(<RevisaoEPublicacao fonte={fonte({ licoes: aprovadas() })} />);
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 0));
    expect(container.textContent).toBe("");
  });

  it("revisar manda academico e mostra o resumo (uma lição por pedido, com a contagem)", async () => {
    flag(true);
    let solta!: (v: unknown) => void;
    const revisar = vi.fn()
      .mockImplementationOnce(() => new Promise((r) => { solta = r; }))
      .mockResolvedValueOnce({ licoes: [{ noId: "l2", revisao: "ajustar" }] });
    // l3 já aprovada: não é pedida de novo, mas conta no resumo; l4 sem arquivo: fica de fora
    const licoes = [licao("l1", "Crânio"), licao("l2", "Coluna"), licao("l3", "Fêmur", { revisao: "agentes" }), licao("l4", "Vazia")];
    const f = fonte({ licoes, revisar });
    f.arquivos = f.arquivos.filter((a) => a.noId !== "l4");
    render(<RevisaoEPublicacao fonte={f} />);
    fireEvent.click(await screen.findByRole("button", { name: "Revisar com os agentes" }));
    const d = screen.getByRole("dialog", { name: "Revisar com os agentes" });
    expect(within(d).getByText("É produção acadêmica (TCC, artigo, monografia)?")).toBeTruthy();
    fireEvent.click(within(d).getByRole("radio", { name: "Sim" }));
    fireEvent.click(within(d).getByRole("button", { name: "Revisar agora" }));
    expect(await screen.findByText("Revisando Crânio… 1 de 2")).toBeTruthy();
    solta({ licoes: [{ noId: "l1", revisao: "agentes" }] });
    expect(await screen.findByText("2 aprovadas, 1 para ajustar")).toBeTruthy();
    expect(revisar.mock.calls).toEqual([[true, "l1"], [true, "l2"]]);
  });

  it("limite: para no meio e avisa", async () => {
    flag(true);
    const revisar = vi.fn().mockResolvedValueOnce({ licoes: [{ noId: "l1", revisao: "pendente" }], limite: true });
    render(<RevisaoEPublicacao fonte={fonte({ revisar })} />);
    fireEvent.click(await screen.findByRole("button", { name: "Revisar com os agentes" }));
    fireEvent.click(screen.getByRole("radio", { name: "Não" }));
    fireEvent.click(screen.getByRole("button", { name: "Revisar agora" }));
    expect(await screen.findByText("Você chegou ao limite de revisões de hoje.")).toBeTruthy();
    expect(revisar).toHaveBeenCalledTimes(1);
    expect(revisar).toHaveBeenCalledWith(false, "l1");
  });

  describe("tudo já aprovado e o dono responde Sim (só grava o acadêmico)", () => {
    const sim = async () => {
      fireEvent.click(await screen.findByRole("button", { name: "Revisar com os agentes" }));
      fireEvent.click(screen.getByRole("radio", { name: "Sim" }));
      fireEvent.click(screen.getByRole("button", { name: "Revisar agora" }));
    };
    it("falha do pedido: avisa e não mostra sucesso", async () => {
      flag(true);
      const revisar = vi.fn(async () => null);
      render(<RevisaoEPublicacao fonte={fonte({ licoes: aprovadas(), revisar })} />);
      await sim();
      expect(await screen.findByText("Não consegui revisar agora. Tente de novo.")).toBeTruthy();
      expect(revisar).toHaveBeenCalledWith(true, "l1");
      expect(screen.queryByText(/aprovadas, 0 para ajustar/)).toBeNull();
    });
    it("limite: a frase do limite", async () => {
      flag(true);
      const revisar = vi.fn(async () => ({ licoes: [{ noId: "l1", revisao: "agentes" as const }], limite: true as const }));
      render(<RevisaoEPublicacao fonte={fonte({ licoes: aprovadas(), revisar })} />);
      await sim();
      expect(await screen.findByText("Você chegou ao limite de revisões de hoje.")).toBeTruthy();
    });
    it("deu certo: o resumo de sempre", async () => {
      flag(true);
      const revisar = vi.fn(async () => ({ licoes: [{ noId: "l1", revisao: "agentes" as const }] }));
      render(<RevisaoEPublicacao fonte={fonte({ licoes: aprovadas(), revisar })} />);
      await sim();
      expect(await screen.findByText("2 aprovadas, 0 para ajustar")).toBeTruthy();
      expect(screen.queryByText("Não consegui revisar agora. Tente de novo.")).toBeNull();
    });
  });

  it("lição revisada por professor conta como aprovada: não é pedida de novo e libera publicar", async () => {
    flag(true);
    const revisar = vi.fn(async () => ({ licoes: [{ noId: "l2", revisao: "agentes" as const }] }));
    const licoes = [licao("l1", "Crânio", { revisao: "professor" }), licao("l2", "Coluna")];
    const { rerender } = render(<RevisaoEPublicacao fonte={fonte({ licoes, revisar })} />);
    fireEvent.click(await screen.findByRole("button", { name: "Revisar com os agentes" }));
    fireEvent.click(screen.getByRole("radio", { name: "Não" }));
    fireEvent.click(screen.getByRole("button", { name: "Revisar agora" }));
    expect(await screen.findByText("2 aprovadas, 0 para ajustar")).toBeTruthy();
    expect(revisar).toHaveBeenCalledTimes(1);
    expect(revisar).toHaveBeenCalledWith(false, "l2");
    rerender(<RevisaoEPublicacao fonte={fonte({ licoes: [licao("l1", "Crânio", { revisao: "professor" }), licao("l2", "Coluna", { revisao: "agentes" })] })} />);
    expect(screen.getByRole("button", { name: "Publicar como curso" })).toBeTruthy();
  });

  it("acadêmico: o sim vem marcado e travado", async () => {
    flag(true);
    render(<RevisaoEPublicacao fonte={fonte({ academico: true })} />);
    fireEvent.click(await screen.findByRole("button", { name: "Revisar com os agentes" }));
    const sim = screen.getByRole("radio", { name: "Sim" }) as HTMLInputElement;
    expect(sim.checked).toBe(true);
    expect(sim.disabled).toBe(true);
    expect((screen.getByRole("radio", { name: "Não" }) as HTMLInputElement).disabled).toBe(true);
  });

  it("acadêmico mostra aguardando professor no lugar de publicar", async () => {
    flag(true);
    render(<RevisaoEPublicacao fonte={fonte({ licoes: aprovadas(), academico: true })} />);
    expect(await screen.findByText("Aguardando professor da área. A revisão por professor chega em breve.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Publicar como curso" })).toBeNull();
  });

  it("sem tudo aprovado (ou com menos de 2 lições) não oferece publicar", async () => {
    flag(true);
    const { rerender } = render(<RevisaoEPublicacao fonte={fonte({ licoes: [licao("l1", "A", { revisao: "agentes" }), licao("l2", "B", { revisao: "ajustar" })] })} />);
    await screen.findByRole("button", { name: "Revisar com os agentes" });
    expect(screen.queryByRole("button", { name: "Publicar como curso" })).toBeNull();
    rerender(<RevisaoEPublicacao fonte={fonte({ licoes: aprovadas(1) })} />);
    expect(screen.queryByRole("button", { name: "Publicar como curso" })).toBeNull();
  });

  it("publicar manda o preço escolhido e mostra publicado", async () => {
    flag(true);
    const publicar = vi.fn(async () => ({ ok: true as const, slug: "anatomia-k3", versao: 1 }));
    render(<RevisaoEPublicacao fonte={fonte({ licoes: aprovadas(), publicar })} />);
    fireEvent.click(await screen.findByRole("button", { name: "Publicar como curso" }));
    const d = screen.getByRole("dialog", { name: "Publicar como curso" });
    expect(within(d).getByText("O curso inclui os arquivos de todos os membros. A receita vai pra você.")).toBeTruthy();
    expect((within(d).getByLabelText("Título") as HTMLInputElement).value).toBe("Anatomia");
    fireEvent.change(within(d).getByLabelText("Resumo"), { target: { value: "Os ossos do corpo." } });
    fireEvent.click(within(d).getByRole("radio", { name: "US$ 14" }));
    fireEvent.click(within(d).getByRole("button", { name: "Publicar na vitrine" }));
    expect(await within(d).findByText("Publicado")).toBeTruthy();
    expect(publicar).toHaveBeenCalledWith({ titulo: "Anatomia", resumo: "Os ossos do corpo.", precoUsd: 14 });
    expect(within(d).getByText("anatomia-k3")).toBeTruthy();
    expect(within(d).getByRole("link", { name: "Ver na vitrine" }).getAttribute("href")).toBe("/research-lab?tab=sala-de-estudos&aba=marketplace");
  });

  it("409 mudou mostra o aviso", async () => {
    flag(true);
    const publicar = vi.fn(async () => ({ ok: false as const, code: "mudou" }));
    render(<RevisaoEPublicacao fonte={fonte({ licoes: aprovadas(), publicar })} />);
    fireEvent.click(await screen.findByRole("button", { name: "Publicar como curso" }));
    fireEvent.click(screen.getByRole("button", { name: "Publicar na vitrine" }));
    expect(await screen.findByText("Uma lição mudou ou ainda não foi revisada. Revise de novo antes de publicar.")).toBeTruthy();
  });

  it("arquivo sumido mostra o nome e o que fazer; falha da cópia pede pra tentar de novo", async () => {
    flag(true);
    const publicar = vi.fn()
      .mockResolvedValueOnce({ ok: false, code: "arquivo", nome: "figura.png" })
      .mockResolvedValueOnce({ ok: false, code: "falha_copia" });
    render(<RevisaoEPublicacao fonte={fonte({ licoes: aprovadas(), publicar })} />);
    fireEvent.click(await screen.findByRole("button", { name: "Publicar como curso" }));
    fireEvent.click(screen.getByRole("button", { name: "Publicar na vitrine" }));
    expect(await screen.findByText("Não achei o arquivo “figura.png”. Abra a lição, apague ou gere de novo esse arquivo e revise de novo.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Publicar na vitrine" }));
    expect(await screen.findByText("Não consegui publicar agora. Tente de novo em instantes.")).toBeTruthy();
  });

  it("publicado: versão, atualizar (quando pronto) e retirar da vitrine", async () => {
    flag(true);
    const retirar = vi.fn(async () => true);
    render(<RevisaoEPublicacao fonte={fonte({ licoes: aprovadas(), curso: { slug: "anatomia-k3", versao: 2, status: "publicado" }, retirar })} />);
    expect(await screen.findByText("Publicado · versão 2")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Atualizar o curso" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Retirar da vitrine" }));
    await waitFor(() => expect(retirar).toHaveBeenCalledTimes(1));
    expect(await screen.findByText("O curso saiu da vitrine. Quem comprou continua lendo.")).toBeTruthy();
  });
});
