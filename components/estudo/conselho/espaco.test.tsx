// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import EspacoDeConstrucao from "./EspacoDeConstrucao";
import SeuPadrinho from "./SeuPadrinho";
import PainelConselho, { PainelConselhoAberto } from "./PainelConselho";
import { ehBinario, recusaDoBinario, useMaterial, linkDoConteudo, lugaresDaArvore, materialDoArquivo, materialDoLink, urlLimpa, type ItemMaterial, type Material } from "./useMaterial";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const item = (x: Partial<ItemMaterial>): ItemMaterial => ({ id: "a1", noId: "l1", nome: "Notas.md", tipo: "texto", criadoEm: 0, meu: true, link: null, ...x });
const material = (x: Partial<Material> = {}): Material => ({
  carregado: true, edita: true, itens: [], lugares: [{ id: "l1", titulo: "Ideias › Problema" }, { id: "l2", titulo: "Prova › Versão 1" }],
  anexarArquivo: vi.fn(async () => null), anexarLink: vi.fn(async () => null), apagar: vi.fn(async () => null), ...x,
});

describe("useMaterial · funções puras", () => {
  it("arquivo: Markdown vira texto, .py vira código com a linguagem, CSV ganha cerca; PDF/imagem/vazio/binário são recusados com recado", () => {
    expect(materialDoArquivo("Notas.md", "# oi")).toEqual({ ok: true, novo: { nome: "Notas.md", tipo: "texto", conteudo: "# oi" } });
    expect(materialDoArquivo("calc.py", "print(1)")).toEqual({ ok: true, novo: { nome: "calc.py", tipo: "codigo", conteudo: "print(1)", lang: "python" } });
    expect(materialDoArquivo("dados.csv", "a,b\n1,2\n")).toMatchObject({ ok: true, novo: { tipo: "texto", conteudo: "```csv\na,b\n1,2\n```\n" } });
    for (const [n, t] of [["video.mp4", "x"], ["tese.docx", "x"], ["vazio.txt", "  "], ["bin.txt", "a\u0000b"], ["grande.txt", "x".repeat(200_001)]]) expect(materialDoArquivo(n, t).ok).toBe(false);
    expect(materialDoArquivo("tese.docx", "x")).toMatchObject({ erro: expect.stringContaining("anexe o link") });
  });
  it("link: só http(s) com domínio; aceita sem https://; javascript:, credenciais e espaço são recusados", () => {
    expect(urlLimpa("exemplo.org/a")?.href).toBe("https://exemplo.org/a");
    for (const ruim of ["javascript:alert(1)", "data:text/html,x", "file:///etc/passwd", "https://u:p@site.com", "isso nao e link", "localhost", ""]) expect(urlLimpa(ruim)).toBeNull();
    const m = materialDoLink("www.exemplo.org/artigo (1)", "Meu [artigo]\nbom");
    expect(m).toEqual({ ok: false, erro: expect.any(String) }); // tem espaço no endereço
    const ok = materialDoLink("www.exemplo.org/artigo", "Meu [artigo]\nbom");
    expect(ok).toEqual({ ok: true, novo: { nome: "Meu artigo bom", tipo: "texto", conteudo: "[Meu artigo bom](https://www.exemplo.org/artigo)\n" } });
    expect(linkDoConteudo((ok as any).novo.conteudo)).toEqual({ url: "https://www.exemplo.org/artigo", titulo: "Meu artigo bom", host: "exemplo.org" });
    expect(materialDoLink("https://exemplo.org")).toMatchObject({ novo: { nome: "exemplo.org" } });
  });
  it("só uma linha `[t](http…)` é link: texto comum com link no meio e javascript: não são", () => {
    expect(linkDoConteudo("Veja [isto](https://a.com) depois")).toBeNull();
    expect(linkDoConteudo("[x](javascript:alert(1))")).toBeNull();
    expect(linkDoConteudo("")).toBeNull();
  });
  it("lugares: só lições, com o módulo na frente; o módulo do conselho (atas) fica de fora", () => {
    const arvore = [
      { id: "m1", tipo: "modulo", titulo: "Ideias", filhos: [{ id: "l1", tipo: "licao", titulo: "Problema", filhos: [{ id: "p1", tipo: "pasta", titulo: "Rascunhos", filhos: [] }] }] },
      { id: "conselho", tipo: "modulo", titulo: "Conselho", filhos: [{ id: "conselho-atas", tipo: "licao", titulo: "Atas", filhos: [] }] },
    ] as never;
    expect(lugaresDaArvore(arvore)).toEqual([{ id: "l1", titulo: "Ideias › Problema" }]);
  });
});

describe("EspacoDeConstrucao", () => {
  it("vazio: convida a começar e mostra os dois gestos, cada um com o seu nome", () => {
    const { container } = render(<EspacoDeConstrucao material={material()} />);
    expect(screen.getByRole("button", { name: /Anexar arquivo/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Anexar link/ })).toBeTruthy();
    expect(container.querySelector("[data-vazio]")?.textContent).toContain("Comece anexando");
  });
  it("anexar link: abre o formulário, manda endereço + nome para a lição escolhida e fecha; erro aparece e mantém o que foi digitado", async () => {
    const anexarLink = vi.fn(async () => null as string | null);
    render(<EspacoDeConstrucao material={material({ anexarLink })} />);
    fireEvent.change(screen.getByLabelText("Guardar em"), { target: { value: "l2" } });
    fireEvent.click(screen.getByRole("button", { name: /Anexar link/ }));
    fireEvent.change(screen.getByLabelText("Endereço do link"), { target: { value: "exemplo.org" } });
    fireEvent.change(screen.getByLabelText("Nome do link (opcional)"), { target: { value: "Artigo" } });
    fireEvent.click(screen.getByRole("button", { name: /Guardar/ }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Link guardado."));
    expect(anexarLink).toHaveBeenCalledWith("exemplo.org", "Artigo", "l2");
    expect(screen.queryByLabelText("Endereço do link")).toBeNull();
    anexarLink.mockResolvedValueOnce("Esse endereço não parece um link.");
    fireEvent.click(screen.getByRole("button", { name: /Anexar link/ }));
    fireEvent.change(screen.getByLabelText("Endereço do link"), { target: { value: "xx" } });
    fireEvent.click(screen.getByRole("button", { name: /Guardar/ }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("não parece um link"));
    expect((screen.getByLabelText("Endereço do link") as HTMLInputElement).value).toBe("xx");
  });
  it("anexar arquivo: escolher no seletor OU soltar em cima manda para a 1ª lição; o erro diz qual arquivo", async () => {
    const anexarArquivo = vi.fn(async (f: File) => (f.name.endsWith(".pdf") ? "anexe o link" : null));
    const { container } = render(<EspacoDeConstrucao material={material({ anexarArquivo })} />);
    const a = new File(["# oi"], "Notas.md"), b = new File(["x"], "tese.pdf");
    fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [a] } });
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Arquivo guardado."));
    expect(anexarArquivo).toHaveBeenCalledWith(a, "l1");
    fireEvent.drop(container.querySelector("[data-soltar]")!, { dataTransfer: { files: [b] } });
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("tese.pdf: anexe o link"));
  });
  it("cartões: link abre em outra aba (noopener), arquivo leva aos arquivos; apagar pede confirmação", async () => {
    const apagar = vi.fn(async () => null), ver = vi.fn();
    const itens = [item({ id: "a1" }), item({ id: "a2", nome: "Artigo", link: { url: "https://exemplo.org/a", titulo: "Artigo", host: "exemplo.org" } })];
    render(<EspacoDeConstrucao material={material({ itens, apagar })} onVerArquivos={ver} />);
    const lista = screen.getByRole("list", { name: "O que você já juntou" });
    const link = within(lista).getByRole("link");
    expect(link.getAttribute("href")).toBe("https://exemplo.org/a"); expect(link.getAttribute("target")).toBe("_blank"); expect(link.getAttribute("rel")).toContain("noopener");
    fireEvent.click(within(lista).getByTitle("Abrir nos arquivos do estudo")); expect(ver).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Apagar Notas.md" }));
    expect(apagar).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Apagar Notas.md de vez" }));
    await waitFor(() => expect(apagar).toHaveBeenCalledWith("a1"));
  });
  it("quem só lê vê os cartões, mas não vê os botões de anexar nem de apagar", () => {
    render(<EspacoDeConstrucao material={material({ edita: false, itens: [item({})] })} />);
    expect(screen.queryByRole("button", { name: /Anexar/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Apagar/ })).toBeNull();
    expect(screen.getByText("Notas.md")).toBeTruthy();
  });
});

const PADRINHO = { agentKey: "nina", nome: "Nina", avatar: null, rotulo: "Método", silenciado: false, ultimoRecado: null };
describe("SeuPadrinho · apagar meu Caderno", () => {
  it("pede confirmação antes; Cancelar não apaga; Apagar chama e confirma na tela", async () => {
    const apagar = vi.fn(async () => null as string | null);
    render(<SeuPadrinho padrinho={PADRINHO} onApagarCaderno={apagar} />);
    fireEvent.click(screen.getByRole("button", { name: /Apagar meu Caderno/ }));
    expect(screen.getByRole("group", { name: "Apagar o Caderno" }).textContent).toContain("Não dá para desfazer");
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(apagar).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Apagar meu Caderno/ }));
    fireEvent.click(screen.getByRole("button", { name: "Apagar" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Caderno apagado."));
    expect(apagar).toHaveBeenCalledTimes(1);
  });
  it("falhou: mostra o erro e o botão volta; sem a ação, o botão não existe", async () => {
    const r = render(<SeuPadrinho padrinho={PADRINHO} onApagarCaderno={async () => "Não deu para apagar agora."} />);
    fireEvent.click(screen.getByRole("button", { name: /Apagar meu Caderno/ }));
    fireEvent.click(screen.getByRole("button", { name: "Apagar" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Não deu"));
    expect(screen.getByRole("button", { name: /Apagar meu Caderno/ })).toBeTruthy();
    r.unmount();
    render(<SeuPadrinho padrinho={PADRINHO} />);
    expect(screen.queryByRole("button", { name: /Caderno/ })).toBeNull();
  });
});

const ROSTO = (k: string, nome: string, rotulo: string) => ({ agentKey: k, nome, avatar: null, rotulo });
const ESTADO = { carregado: true, eu: "u1", papel: "editor", conselho: { estado: "ativo", ciclo: 1, nivelAtual: 1, pi: ROSTO("pi", "Zaeon", ""), membros: [ROSTO("nina", "Nina", "Método"), ROSTO("teo", "Téo", "Produto")] }, nos: [], agentes: {}, fala: null, votos: {}, padrinho: PADRINHO } as never;
describe("PainelConselho · agentes fixos, separados de onde a pessoa cria", () => {
  it("os cartões dos agentes e o padrinho ficam na coluna fixa; o espaço fica na área de trabalho, fora dela", () => {
    const { container } = render(<PainelConselho estado={ESTADO} onApagarCaderno={async () => null} espaco={<EspacoDeConstrucao material={material()} />} />);
    const fixos = container.querySelector("[data-agentes-fixos]")!, area = container.querySelector("[data-area-de-trabalho]")!;
    expect(fixos.querySelectorAll("[data-cartao-agente]")).toHaveLength(3);
    expect(fixos.querySelector("[data-seu-padrinho]")).toBeTruthy();
    expect(fixos.querySelector("[data-espaco-construcao]")).toBeNull();
    expect(area.querySelector("[data-espaco-construcao]")).toBeTruthy();
    expect(area.querySelector("[data-cartao-agente]")).toBeNull();
    expect(fixos.contains(area) || area.contains(fixos)).toBe(false);
  });
  it("ligado ao servidor: o Caderno vai por DELETE na rota dele e o link por POST nos arquivos do estudo", async () => {
    const chamadas: [string, string, any][] = [];
    vi.stubGlobal("fetch", vi.fn(async (u: string, o?: RequestInit) => {
      chamadas.push([o?.method ?? "GET", String(u), o?.body ? JSON.parse(String(o.body)) : null]);
      const corpo = String(u).endsWith("/conselho") ? { eu: "u1", papel: "editor", conselho: (ESTADO as any).conselho, nos: [], padrinho: PADRINHO }
        : { estudo: { id: "e1", arvore: [{ id: "m1", tipo: "modulo", titulo: "Ideias", filhos: [{ id: "l1", tipo: "licao", titulo: "Problema", filhos: [] }] }] }, arquivos: [], papel: "editor", eu: "u1" };
      return new Response(JSON.stringify(corpo), { status: 200, headers: { "content-type": "application/json" } });
    }));
    render(<PainelConselhoAberto estudoId="e1" ligado assinar={() => () => {}} />);
    fireEvent.click(await screen.findByRole("button", { name: /Apagar meu Caderno/ }));
    fireEvent.click(screen.getByRole("button", { name: "Apagar" }));
    await waitFor(() => expect(chamadas.some(([m, u]) => m === "DELETE" && u === "/api/estudo/e1/conselho/caderno")).toBe(true));
    fireEvent.click(await screen.findByRole("button", { name: /Anexar link/ }));
    fireEvent.change(screen.getByLabelText("Endereço do link"), { target: { value: "exemplo.org/a" } });
    fireEvent.click(screen.getByRole("button", { name: /Guardar/ }));
    await waitFor(() => expect(chamadas.find(([m, u]) => m === "POST" && u === "/api/estudo/e1/arquivos")?.[2]).toEqual({ nome: "exemplo.org", tipo: "texto", conteudo: "[exemplo.org](https://exemplo.org/a)\n", noId: "l1" }));
  });
});

describe("PDF e imagem", () => {
  it("puro: pdf/png/jpeg são binários, .md não; os tetos são 10 MB (PDF) e 4 MB (imagem)", () => {
    expect([ehBinario("a.PDF"), ehBinario("f.jpeg"), ehBinario("n.md")]).toEqual([true, true, false]);
    expect(recusaDoBinario("a.pdf", 10 * 1024 * 1024)).toBeNull();
    expect(recusaDoBinario("a.pdf", 10 * 1024 * 1024 + 1)).toContain("10 MB");
    expect(recusaDoBinario("f.png", 4 * 1024 * 1024 + 1)).toContain("4 MB");
    expect(recusaDoBinario("f.png", 0)).toContain("vazio");
  });
  it("o cartão do anexo abre em outra aba; a imagem mostra a miniatura e o PDF diz que é PDF", () => {
    const URL_ = "/api/estudo/" + "a".repeat(24) + "/anexos/eanx_" + "b".repeat(32);
    render(<EspacoDeConstrucao material={material({ itens: [item({ id: "p", nome: "tese.pdf", anexo: { url: URL_ + ".pdf", imagem: false } }), item({ id: "i", nome: "foto.png", anexo: { url: URL_ + ".png", imagem: true } })] })} />);
    const [pdf, img] = screen.getAllByRole("link");
    expect(pdf.getAttribute("href")).toBe(URL_ + ".pdf"); expect(pdf.getAttribute("target")).toBe("_blank"); expect(pdf.textContent).toContain("PDF");
    expect(img.querySelector("img")?.getAttribute("src")).toBe(URL_ + ".png");
  });
  it("ligado: o PDF vai em multipart para /anexos (com a lição); o texto continua indo por JSON; apagar o anexo usa a rota dele", async () => {
    const E = "e".repeat(24), ARQ = `/api/estudo/${E}/anexos/eanx_${"b".repeat(32)}.pdf`;
    const chamadas: [string, string, any][] = [];
    let arquivos: any[] = [];
    vi.stubGlobal("fetch", vi.fn(async (u: string, o?: RequestInit) => {
      chamadas.push([o?.method ?? "GET", String(u), o?.body]);
      if (o?.method === "POST" && String(u).endsWith("/anexos")) arquivos = [{ id: "x1", noId: "l1", nome: "tese.pdf", tipo: "texto", origem: "voce", autorId: "u1", conteudo: `[tese.pdf](${ARQ})\n`, createdAt: new Date().toISOString() }];
      return new Response(JSON.stringify({ ok: true, estudo: { id: E, arvore: [] }, arquivos, papel: "editor", eu: "u1" }), { status: 200 });
    }));
    const { result } = renderHook(() => useMaterial(E));
    await waitFor(() => expect(result.current.carregado).toBe(true));
    const pdf = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d])], "tese.pdf", { type: "application/pdf" });
    await act(async () => { expect(await result.current.anexarArquivo(pdf, "l1")).toBeNull(); });
    const post = chamadas.find(([m, u]) => m === "POST" && u === `/api/estudo/${E}/anexos`)!;
    expect(post[2]).toBeInstanceOf(FormData); expect((post[2] as FormData).get("noId")).toBe("l1"); expect(((post[2] as FormData).get("file") as File).name).toBe("tese.pdf");
    expect(result.current.itens[0]).toMatchObject({ id: "x1", link: null, anexo: { url: ARQ, imagem: false } });
    await act(async () => { await result.current.anexarArquivo(Object.assign(new File(["# oi"], "n.md"), { text: async () => "# oi" }), "l1"); });
    expect(chamadas.some(([m, u, b]) => m === "POST" && u.endsWith("/arquivos") && typeof b === "string")).toBe(true);
    await act(async () => { expect(await result.current.apagar("x1")).toBeNull(); });
    expect(chamadas.some(([m, u]) => m === "DELETE" && u === ARQ)).toBe(true);
    const grande = new File([new Uint8Array(4 * 1024 * 1024 + 1)], "f.png");
    const antes = chamadas.length;
    await act(async () => { expect(await result.current.anexarArquivo(grande, "l1")).toContain("4 MB"); });
    expect(chamadas.length).toBe(antes); // recusado antes de sair do navegador
  });
});
