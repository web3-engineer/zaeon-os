// @vitest-environment jsdom
/** O Visor ligado a um estudo: os arquivos que apontam pro Studio ou pra Pesquisa abrem PELO ESTUDO
 *  (/api/estudo/[id]/arquivos/[arquivoId]/conteudo), então o membro abre o que outra pessoa gerou. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { NoEstudo } from "@/lib/estudo/tipos";

const abrirDocumento = vi.hoisted(() => vi.fn());
vi.mock("@/lib/chat/documentos", () => ({ abrirDocumento, ORIGEM_SALA_ESTUDO: "sala-estudo", KINDS_EM_ABA: new Set(["diagram", "aula", "caderno", "forja", "device"]) }));
vi.mock("@/components/study/ChatMarkdown", () => ({ default: ({ text }: { text: string }) => <div data-testid="md">{text}</div> }));
vi.mock("@/components/studio/DiagramView", () => ({ default: (p: { artifactId: string; url?: string }) => <div data-testid="diagrama" data-url={p.url} /> }));
vi.mock("@/components/aula-interativa/AulaView", () => ({
  default: (p: { dados?: { aula?: { titulo?: string } }; audioUrl?: (b: string) => string }) => <div data-testid="aula" data-titulo={p.dados?.aula?.titulo} data-audio={p.audioUrl?.("b1")} />,
}));

vi.mock("./Peca3D", () => ({ default: (p: { dados: { nomeNaTela?: string } }) => <div data-testid="peca3d">{p.dados.nomeNaTela}</div> }));

import Visor from "./Visor";

afterEach(() => { cleanup(); vi.restoreAllMocks(); abrirDocumento.mockReset(); });

const ARVORE: NoEstudo[] = [{ id: "m1", tipo: "modulo", titulo: "M", filhos: [{ id: "l1", tipo: "licao", titulo: "Crânio", filhos: [] }] }];
const base = { id: "v1", noId: "l1", nome: "suturas", origem: "chat" as const, criadoEm: 0, conteudo: "", autorId: "ana", autorNome: "Ana" };
const URL_C = "/api/estudo/e1/arquivos/v1/conteudo";
const responde = (b: unknown, status = 200) => vi.spyOn(globalThis, "fetch").mockResolvedValue({ ok: status < 400, status, json: async () => b } as Response);

describe("Visor pelo estudo (o membro abre o que outra pessoa gerou)", () => {
  it("imagem do Studio: o arquivo vem pela rota do estudo", () => {
    render(<Visor estudoId="e1" a={{ ...base, tipo: "imagem", ref: { studio: "img7" } }} arvore={ARVORE} eu="eu1" />);
    expect(screen.getByRole("img", { name: "suturas" }).getAttribute("src")).toBe(`${URL_C}?arquivo=1`);
  });
  it("anatomia do Studio: abre a peça em 3D (antes caía no caminho de imagem e dizia que não conseguiu abrir)", async () => {
    responde({ tipo: "studio", kind: "anatomia", meta: { conceito: { id: "FMA46565" }, nomeNaTela: "Crânio" } });
    render(<Visor estudoId="e1" a={{ ...base, tipo: "imagem", ref: { studio: "s3", kind: "anatomia" } }} arvore={ARVORE} eu="eu1" />);
    expect((await screen.findByTestId("peca3d")).textContent).toBe("Crânio");
    expect(screen.queryByRole("img", { name: "suturas" })).toBeNull();
  });
  it("diagrama do Studio: o visor de diagrama com o arquivo pela rota do estudo", () => {
    render(<Visor estudoId="e1" a={{ ...base, tipo: "diagrama", ref: { studio: "art9", kind: "diagram" } }} arvore={ARVORE} eu="eu1" />);
    expect(screen.getByTestId("diagrama").dataset.url).toBe(`${URL_C}?arquivo=1`);
  });
  it("aula do Studio: o roteiro vem do estudo e o áudio de cada beat também", async () => {
    const f = responde({ tipo: "studio", kind: "aula", titulo: "Aula", status: "done", temArquivo: false, meta: { aula: { titulo: "Crânio em 5 min" }, tempos: {} } });
    render(<Visor estudoId="e1" a={{ ...base, tipo: "aula", ref: { studio: "au1", kind: "aula" } }} arvore={ARVORE} eu="eu1" />);
    const aula = await screen.findByTestId("aula");
    expect(aula.dataset.titulo).toBe("Crânio em 5 min");
    expect(aula.dataset.audio).toBe(`${URL_C}?beat=b1`);
    expect(String(f.mock.calls[0][0])).toBe(URL_C);
  });
  it("guia do Studio: o texto dele, legível", async () => {
    responde({ tipo: "studio", kind: "guide", titulo: "Guia", status: "done", temArquivo: false, meta: { resumo: "O crânio tem 22 ossos." } });
    render(<Visor estudoId="e1" a={{ ...base, tipo: "documento", ref: { studio: "g1", kind: "guide" } }} arvore={ARVORE} eu="eu1" />);
    expect((await screen.findByTestId("md")).textContent).toContain("O crânio tem 22 ossos.");
  });
  it("trabalho da pesquisa: as seções só para ler; sem botão de editor para quem não é o autor", async () => {
    responde({ tipo: "research", titulo: "TCC", secoes: [{ id: "s1", titulo: "Introdução", corpo: "Texto da intro." }] });
    const tcc = vi.fn();
    render(<Visor estudoId="e1" edita a={{ ...base, tipo: "documento", ref: { research: "w1" } }} arvore={ARVORE} eu="eu1" onAbrirTcc={tcc} />);
    expect((await screen.findByTestId("md")).textContent).toContain("## Introdução\n\nTexto da intro.");
    expect(screen.queryByRole("button", { name: /Abrir no editor/ })).toBeNull();
  });
  it("trabalho da pesquisa do próprio autor (que edita): Abrir no editor", async () => {
    responde({ tipo: "research", titulo: "TCC", secoes: [] });
    const tcc = vi.fn();
    render(<Visor estudoId="e1" edita a={{ ...base, autorId: "eu1", tipo: "documento", ref: { research: "w1" } }} arvore={ARVORE} eu="eu1" onAbrirTcc={tcc} />);
    fireEvent.click(await screen.findByRole("button", { name: /Abrir no editor/ }));
    expect(tcc).toHaveBeenCalledWith("w1");
  });
  it("leitor nunca vê o botão do editor, nem no trabalho dele", async () => {
    responde({ tipo: "research", titulo: "TCC", secoes: [] });
    render(<Visor estudoId="e1" a={{ ...base, autorId: "eu1", tipo: "documento", ref: { research: "w1" } }} arvore={ARVORE} eu="eu1" onAbrirTcc={vi.fn()} />);
    await screen.findByText(/Este trabalho ainda não tem seções/);
    expect(screen.queryByRole("button", { name: /Abrir no editor/ })).toBeNull();
  });
  it("a rota do estudo diz 404: o aviso, sem quebrar", async () => {
    responde({ error: "Not found" }, 404);
    render(<Visor estudoId="e1" a={{ ...base, tipo: "documento", ref: { studio: "g1", kind: "guide" } }} arvore={ARVORE} eu="eu1" />);
    expect(await screen.findByText("Não consegui abrir este arquivo.")).toBeTruthy();
  });
  it("caderno do Studio: Abrir manda pro centro da sala com os dados e a origem sala-estudo", async () => {
    responde({ tipo: "studio", kind: "caderno", titulo: "Caderno", status: "done", temArquivo: false, meta: { paginas: [] } });
    render(<Visor estudoId="e1" a={{ ...base, tipo: "documento", ref: { studio: "c1", kind: "caderno" } }} arvore={ARVORE} eu="eu1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Abrir" }));
    expect(abrirDocumento).toHaveBeenCalledWith(expect.objectContaining({ sala: "estudos", studioKind: "caderno", artifactId: "c1", data: { paginas: [] }, origem: "sala-estudo" }));
  });
});

describe("Visor com fonte (o curso comprado: os arquivos vêm da rota do curso, não do estudo)", () => {
  const FONTE = "/api/mercado/estudos/fisica-x7k2/arquivos";
  it("Visor com fonte usa a URL dela (imagem, diagrama e aula com o áudio dos beats)", async () => {
    render(<Visor fonte={FONTE} a={{ ...base, tipo: "imagem", ref: { studio: "v1", kind: "image" } }} arvore={ARVORE} eu="eu1" />);
    expect(screen.getByRole("img", { name: "suturas" }).getAttribute("src")).toBe(`${FONTE}/v1?arquivo=1`);
    cleanup();
    render(<Visor fonte={FONTE} a={{ ...base, tipo: "diagrama", ref: { studio: "v1", kind: "diagram" } }} arvore={ARVORE} eu="eu1" />);
    expect(screen.getByTestId("diagrama").dataset.url).toBe(`${FONTE}/v1?arquivo=1`);
    cleanup();
    const f = responde({ tipo: "studio", kind: "aula", titulo: "Aula", status: "done", temArquivo: false, meta: { aula: { titulo: "Crânio" }, tempos: {} } });
    render(<Visor fonte={FONTE} a={{ ...base, tipo: "aula", ref: { studio: "v1", kind: "aula" } }} arvore={ARVORE} eu="eu1" />);
    expect((await screen.findByTestId("aula")).dataset.audio).toBe(`${FONTE}/v1?beat=b1`);
    expect(String(f.mock.calls[0][0])).toBe(`${FONTE}/v1`);
  });
  it("o texto copiado abre direto, sem pedir nada", () => {
    const f = vi.spyOn(globalThis, "fetch");
    render(<Visor fonte={FONTE} a={{ ...base, tipo: "texto", conteudo: "O texto do curso." }} arvore={ARVORE} eu="eu1" />);
    expect(screen.getByTestId("md").textContent).toBe("O texto do curso.");
    expect(f).not.toHaveBeenCalled();
  });
  it("caderno do Studio no curso: sem o Abrir da sala (o leitor do curso não é a sala)", async () => {
    responde({ tipo: "studio", kind: "caderno", titulo: "Caderno", status: "done", temArquivo: false, meta: { paginas: [] } });
    render(<Visor fonte={FONTE} a={{ ...base, tipo: "documento", ref: { studio: "v1", kind: "caderno" } }} arvore={ARVORE} eu="eu1" />);
    expect(await screen.findByText(/não tem prévia aqui/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Abrir" })).toBeNull();
  });
});


describe("Visor: o editor da sala (bloco de notas, diagrama, código)", () => {
  it("quem edita vê Editar; ⌘S salva o texto e fecha o editor", async () => {
    const onSalvar = vi.fn(async (_c: string) => true);
    render(<Visor a={{ ...base, tipo: "texto", origem: "voce", conteudo: "oi" }} arvore={ARVORE} eu="eu1" edita onSalvar={onSalvar} />);
    fireEvent.click(screen.getByRole("button", { name: "Editar" }));
    const caixa = screen.getByRole("textbox");
    fireEvent.change(caixa, { target: { value: "oi\n- [ ] estudar" } });
    fireEvent.keyDown(caixa, { key: "s", metaKey: true });
    expect(onSalvar).toHaveBeenCalledWith("oi\n- [ ] estudar");
    expect(await screen.findByRole("button", { name: "Editar" })).toBeTruthy();
  });
  it("arquivo recém-criado abre já no editor; falhou ao salvar = aviso e o texto fica", async () => {
    render(<Visor a={{ ...base, tipo: "codigo", lang: "python", origem: "voce", conteudo: "print(1)" }} arvore={ARVORE} eu="eu1" edita editarJa onSalvar={async () => false} />);
    const caixa = screen.getByRole("textbox");
    fireEvent.change(caixa, { target: { value: "print(2)" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(await screen.findByText("Não consegui salvar. Tente de novo.")).toBeTruthy();
    expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe("print(2)");
  });
  it("leitor e arquivo do Studio não têm Editar", () => {
    render(<Visor a={{ ...base, tipo: "texto", conteudo: "x" }} arvore={ARVORE} eu="eu1" onSalvar={async () => true} />);
    expect(screen.queryByRole("button", { name: "Editar" })).toBeNull();
    cleanup();
    render(<Visor estudoId="e1" a={{ ...base, tipo: "diagrama", ref: { studio: "s1", kind: "diagram" } }} arvore={ARVORE} eu="eu1" edita onSalvar={async () => true} />);
    expect(screen.queryByRole("button", { name: "Editar" })).toBeNull();
  });
});

describe("Visor: o modelo 3D sob medida da lição (kind cena3d)", () => {
  const forma = { tipo: "esfera", em: [0, 0, 0], gira: [0, 0, 0], tam: [1, 1, 1], cor: "#c0392b" };
  const cena = { titulo: "Flor em corte", resumo: "Gire e toque.", vistas: [{ id: "fora", nome: "Por fora" }], partes: ["petala", "estame", "ovario"].map((id) => ({ id, nome: id, texto: "O que faz.", vista: "fora", formas: [forma] })) };
  it("a descrição guardada no arquivo abre no visor único, com as partes", () => {
    render(<Visor a={{ ...base, origem: "ia", tipo: "imagem", conteudo: JSON.stringify(cena), ref: { kind: "cena3d" } }} arvore={ARVORE} eu="eu1" />);
    expect(document.querySelector("iframe")!.getAttribute("src")).toBe("/visual3d/cenas/visor/index.html");
    expect(screen.getByRole("button", { name: "estame" })).toBeTruthy();
  });
  it("descrição estragada: aviso, sem moldura", () => {
    render(<Visor a={{ ...base, origem: "ia", tipo: "imagem", conteudo: JSON.stringify({ titulo: "x" }), ref: { kind: "cena3d" } }} arvore={ARVORE} eu="eu1" />);
    expect(screen.getByText("Não consegui abrir este modelo 3D.")).toBeTruthy();
    expect(document.querySelector("iframe")).toBeNull();
  });
});
