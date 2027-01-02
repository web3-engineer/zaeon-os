import { describe, expect, it, vi } from "vitest";
import { MAX_TEX, NOME_DO_BIB, RECADO_DA_FALHA, compilarLatex, ehDocumentoInteiro, latexEhExterno, latexLigado, lerCompilacao, motivosDaFalha, nomeDoPdf, semCerca } from "./latexServico";
import { POR_MINUTO, podeCompilarAgora } from "./latexRitmo";
import { rodarCompilarLatex, compilarLatexDef } from "@/lib/agent/toolCompilarLatex";
import { getTool, registrarCompilarLatex, unregisterTool } from "@/lib/agent/runtime";
import { bytesConferem } from "@/lib/agent/arquivosDoCodigo-server";

const ENV = { LATEX_URL: "http://latex-porta:8790" };
const PDF = Buffer.from("%PDF-1.5\nfalso, só para o teste\n%%EOF\n").toString("base64");
const BOA = { ok: true, pdf: PDF, bytes: 40, erros: [], avisos: [], faltou: [], estourou: null, grande: false, log: "", ms: 2300 };
const RUIM = { ok: false, pdf: null, bytes: 0, erros: [{ arquivo: "documento.tex", linha: 3, texto: "Undefined control sequence", trecho: "\\comandoquenaoexiste" }], avisos: [], faltou: [], estourou: null, grande: false, log: "! Undefined control sequence.", ms: 120 };
const DOC = "\\documentclass{article}\\begin{document}Oi\\end{document}";
const resposta = (corpo: unknown, status = 200) => { const chamadas: { url: string; init: RequestInit }[] = []; const f = (async (url: string, init: RequestInit) => { chamadas.push({ url, init }); return new Response(JSON.stringify(corpo), { status }); }) as unknown as typeof fetch; return Object.assign(f, { chamadas }); };

describe("cliente do compilador de LaTeX", () => {
  it("ligado só com endereço; fora da rede interna, só com token", () => {
    expect(latexLigado({})).toBe(false); expect(latexLigado(ENV)).toBe(true);
    expect(latexEhExterno(ENV)).toBe(false); expect(latexEhExterno({ LATEX_URL: "http://127.0.0.1:8792" })).toBe(false);
    for (const fora of ["https://latex.exemplo.com", "http://10.0.0.5:8792", "http://latex.interno:8792", "isto não é endereço"]) { expect(latexEhExterno({ LATEX_URL: fora }), fora).toBe(true); expect(latexLigado({ LATEX_URL: fora }), fora).toBe(false); expect(latexLigado({ LATEX_URL: fora, LATEX_TOKEN: "t" }), fora).toBe(fora.startsWith("https://")); }
  });
  it("manda só ao endereço configurado, sem seguir redirecionamento, com o token quando há", async () => {
    const f = resposta(BOA);
    const r = await compilarLatex({ tex: DOC, arquivos: [{ nome: NOME_DO_BIB, texto: "@book{a,title={T}}" }] }, { env: { ...ENV, LATEX_TOKEN: "segredo" }, buscar: f });
    expect(r.ok && r.compilacao.ok).toBe(true); expect(f.chamadas).toHaveLength(1); expect(f.chamadas[0].url).toBe("http://latex-porta:8790/compilar");
    expect(f.chamadas[0].init.redirect).toBe("error"); expect((f.chamadas[0].init.headers as Record<string, string>).Authorization).toBe("Bearer segredo");
    expect(JSON.parse(String(f.chamadas[0].init.body))).toEqual({ tex: DOC, arquivos: [{ nome: "referencias.bib", texto: "@book{a,title={T}}" }], imagens: [] });
  });
  it("sem endereço ou sem token fora da rede interna: nem tenta", async () => {
    const f = resposta(BOA);
    expect(await compilarLatex({ tex: DOC }, { env: {}, buscar: f })).toEqual({ ok: false, motivo: "desligado" });
    expect(await compilarLatex({ tex: DOC }, { env: { LATEX_URL: "https://latex.exemplo.com" }, buscar: f })).toEqual({ ok: false, motivo: "sem_token" });
    expect(f.chamadas).toHaveLength(0);
  });
  it("fora da rede interna só por https: com http o documento e o token não saem, mesmo com token", async () => {
    const f = resposta(BOA), env = { LATEX_URL: "http://latex.exemplo.com:8792", LATEX_TOKEN: "segredo" };
    expect(latexLigado(env)).toBe(false); expect(await compilarLatex({ tex: DOC }, { env, buscar: f })).toEqual({ ok: false, motivo: "sem_token" }); expect(f.chamadas).toHaveLength(0);
    expect(latexLigado({ ...env, LATEX_URL: "https://latex.exemplo.com" })).toBe(true); expect(latexLigado({ LATEX_URL: "http://127.0.0.1:8792" })).toBe(true);
  });
  it("token errado não vira 'documento recusado': é falha do serviço, com o motivo no registro e nada do documento", async () => {
    const avisos: string[] = []; const espia = vi.spyOn(console, "warn").mockImplementation((m) => { avisos.push(String(m)); });
    expect(await compilarLatex({ tex: DOC + "SEGREDO" }, { env: ENV, buscar: resposta({ erro: "nao_autorizado" }, 401) })).toEqual({ ok: false, motivo: "fora_do_ar" });
    await compilarLatex({ tex: DOC }, { env: ENV, buscar: (async () => { const e = new Error("x"); e.name = "TimeoutError"; throw e; }) as unknown as typeof fetch });
    await compilarLatex({ tex: DOC }, { env: ENV, buscar: resposta({ erro: "falhou" }, 500) });
    espia.mockRestore();
    expect(avisos.map((a) => JSON.parse(a).falha)).toEqual(["nao_autorizado", "tempo", "http_500"]); expect(avisos.join("")).not.toContain("SEGREDO");
  });
  it("ocupado, recusado e fora do ar viram motivo, cada um com a sua frase", async () => {
    expect(await compilarLatex({ tex: DOC }, { env: ENV, buscar: resposta({ erro: "ocupado" }, 429) })).toEqual({ ok: false, motivo: "ocupado" });
    expect(await compilarLatex({ tex: DOC }, { env: ENV, buscar: resposta({ erro: "tex_vazio" }, 400) })).toEqual({ ok: false, motivo: "recusado" });
    expect(await compilarLatex({ tex: DOC }, { env: ENV, buscar: resposta({ erro: "falhou" }, 500) })).toEqual({ ok: false, motivo: "fora_do_ar" });
    expect(await compilarLatex({ tex: DOC }, { env: ENV, buscar: (async () => { throw new Error("rede"); }) as unknown as typeof fetch })).toEqual({ ok: false, motivo: "fora_do_ar" });
    expect(await compilarLatex({ tex: DOC }, { env: ENV, buscar: resposta("não é o formato") })).toEqual({ ok: false, motivo: "fora_do_ar" });
    expect(new Set(Object.values(RECADO_DA_FALHA)).size).toBe(5);
  });
  it("a resposta é conferida campo a campo: PDF só se for PDF, erro só com texto, linha só inteira positiva", () => {
    expect(lerCompilacao(null)).toBeNull(); expect(lerCompilacao({})).toBeNull();
    const boa = lerCompilacao(BOA)!; expect(boa.ok).toBe(true); expect(boa.bytes).toBe(Buffer.from(PDF, "base64").length);
    // "ok" sem PDF de verdade não é ok; base64 de outra coisa não passa por PDF
    expect(lerCompilacao({ ...BOA, pdf: Buffer.from("<html>").toString("base64") })!.ok).toBe(false); expect(lerCompilacao({ ...BOA, pdf: "JVBERi0<script>" })!.pdf).toBeNull();
    // não compilou: o PDF não volta mesmo que o serviço mande um
    expect(lerCompilacao({ ...RUIM, pdf: PDF })!.pdf).toBeNull();
    const ruim = lerCompilacao({ ...RUIM, erros: [...RUIM.erros, { linha: -2, texto: "x".repeat(900) }, { linha: 5 }, "lixo"], estourou: "inventado", faltou: ["a.sty", 7] })!;
    expect(ruim.erros).toHaveLength(2); expect(ruim.erros[1].linha).toBeNull(); expect(ruim.erros[1].texto).toHaveLength(300); expect(ruim.estourou).toBeNull(); expect(ruim.faltou).toEqual(["a.sty"]);
  });
  it("os motivos saem em frases: estouro, o que faltou (uma vez) e cada erro com a linha e o trecho", () => {
    expect(motivosDaFalha(lerCompilacao(RUIM)!)).toEqual(["linha 3: Undefined control sequence (em: \\comandoquenaoexiste)"]);
    const falta = motivosDaFalha(lerCompilacao({ ...RUIM, faltou: ["x.sty"], erros: [{ linha: 1, texto: "File `x.sty' not found.", trecho: null }] })!);
    expect(falta).toHaveLength(1); expect(falta[0]).toContain('"x.sty"');
    expect(motivosDaFalha(lerCompilacao({ ...RUIM, erros: [], estourou: "tempo" })!)[0]).toContain("passou do tempo");
    expect(motivosDaFalha(lerCompilacao({ ...RUIM, erros: [], estourou: "disco" })!)[0]).toContain("gravou mais arquivos");
    expect(motivosDaFalha(lerCompilacao({ ...RUIM, erros: [] })!)).toEqual(["o compilador não gerou o PDF e não disse o motivo"]);
  });
  it("utilitários: cerca de markdown, documento inteiro e nome do PDF", () => {
    expect(semCerca("```latex\n" + DOC + "\n```")).toBe(DOC); expect(semCerca(DOC)).toBe(DOC);
    expect(ehDocumentoInteiro(DOC)).toBe(true); expect(ehDocumentoInteiro("\\section{A} texto")).toBe(false); expect(ehDocumentoInteiro("\\documentclass{article}")).toBe(false);
    expect(nomeDoPdf("Relatório de Física 2.pdf")).toBe("Relatorio-de-Fisica-2.pdf"); expect(nomeDoPdf("../../etc/passwd")).toBe("etc-passwd.pdf"); expect(nomeDoPdf("")).toBe("documento.pdf"); expect(nomeDoPdf(undefined)).toBe("documento.pdf"); expect(nomeDoPdf('a"b\r\nc')).toBe("a-b-c.pdf");
  });
});

describe("ritmo da rota do PDF", () => {
  it("segura a rajada de uma pessoa sem tocar nas outras, e solta depois de um minuto", () => {
    const mapa = new Map<string, number[]>();
    for (let i = 0; i < POR_MINUTO; i++) expect(podeCompilarAgora("ana", 1000 + i, mapa)).toBe(true);
    expect(podeCompilarAgora("ana", 2000, mapa)).toBe(false); expect(podeCompilarAgora("bia", 2000, mapa)).toBe(true);
    expect(podeCompilarAgora("ana", 1000 + 60_001 + POR_MINUTO, mapa)).toBe(true);
  });
});

describe("compilar_latex (a ferramenta da agente)", () => {
  it("compilou: o PDF volta como arquivo para baixar e o relatório avisa que o botão entra sozinho", async () => {
    const r = await rodarCompilarLatex({ tex: "```latex\n" + DOC + "\n```", bib: "@book{a,title={T}}", nome: "Lista 1" }, { env: ENV, buscar: resposta(BOA) });
    expect(r.ok).toBe(true); expect(r.arquivos).toEqual([{ nome: "Lista-1.pdf", base64: PDF }]); expect(r.findings![0].claim).toContain("Compilou: Lista-1.pdf"); expect(r.findings![0].claim).toContain("não escreva link");
    // o que a ferramenta entrega passa na conferência de bytes de quem guarda o arquivo
    expect(bytesConferem("pdf", Buffer.from(PDF, "base64"))).toBe(true);
  });
  it("não compilou: volta o motivo com a linha, para corrigir e chamar de novo, e nenhum arquivo", async () => {
    const r = await rodarCompilarLatex({ tex: DOC }, { env: ENV, buscar: resposta(RUIM) });
    expect(r.ok).toBe(true); expect(r.arquivos).toBeUndefined(); expect(r.findings![0].claim).toContain("NÃO COMPILOU"); expect(r.findings![0].claim).toContain("linha 3: Undefined control sequence");
  });
  it("PDF maior que o que a conversa entrega: diz isso e aponta a Bancada, sem arquivo", async () => {
    const grande = "JVBERi0" + "A".repeat(2_800_000);
    const r = await rodarCompilarLatex({ tex: DOC }, { env: ENV, buscar: resposta({ ...BOA, pdf: grande }) });
    expect(r.arquivos).toBeUndefined(); expect(r.findings![0].claim).toContain("Bancada");
  });
  it("recusa antes de chamar o serviço: sem texto, trecho solto, grande demais", async () => {
    const f = resposta(BOA);
    expect((await rodarCompilarLatex({}, { env: ENV, buscar: f })).code).toBe("sem_tex");
    expect((await rodarCompilarLatex({ tex: "\\section{Só um trecho}" }, { env: ENV, buscar: f })).code).toBe("tex_incompleto");
    expect((await rodarCompilarLatex({ tex: DOC + "x".repeat(MAX_TEX) }, { env: ENV, buscar: f })).code).toBe("tex_grande");
    expect(f.chamadas).toHaveLength(0);
    expect((await rodarCompilarLatex({ tex: DOC }, { env: {}, buscar: f })).code).toBe("latex_desligado");
  });
  it("só entra no registro com o compilador configurado", () => {
    unregisterTool("compilar_latex");
    expect(registrarCompilarLatex({})).toBe(false); expect(getTool("compilar_latex")).toBeUndefined();
    expect(registrarCompilarLatex(ENV)).toBe(true); expect(getTool("compilar_latex")).toBe(compilarLatexDef); expect(compilarLatexDef.risk).toBe("read");
    unregisterTool("compilar_latex");
  });
});
