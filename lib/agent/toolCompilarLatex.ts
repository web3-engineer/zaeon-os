/**
 * lib/agent/toolCompilarLatex.ts — `compilar_latex`: A AGENTE COMPILA UM DOCUMENTO LaTeX E ENTREGA O PDF.
 * O documento é compilado no serviço isolado (services/latex): sem internet, sem credencial, com teto de tempo, e
 * tudo apagado no fim. Quando compila, o PDF vira um arquivo para a pessoa baixar (o botão entra sozinho na
 * resposta, como os arquivos do `executar_codigo`). Quando não compila, voltam os erros com a linha, para corrigir
 * e tentar de novo. A tool só entra no cardápio com o serviço configurado (`registrarCompilarLatex`).
 */
import type { ToolDef, ToolResult } from "@/lib/agent/runtime";
import { MAX_BIB, MAX_TEX, NOME_DO_BIB, RECADO_DA_FALHA, compilarLatex, ehDocumentoInteiro, latexLigado, motivosDaFalha, nomeDoPdf, semCerca } from "@/lib/docs/latexServico";
import { MAX_BYTES_DO_ARQUIVO } from "@/lib/agent/arquivosDoCodigo-server";

type Opcoes = NonNullable<Parameters<typeof compilarLatex>[1]>;
const err = (error: string, code: string): ToolResult => ({ ok: false, error, code, provenance: {} });

export async function rodarCompilarLatex(args: Record<string, unknown>, o: Opcoes = {}): Promise<ToolResult> {
  const tex = typeof args.tex === "string" ? semCerca(args.tex) : "", bib = typeof args.bib === "string" ? semCerca(args.bib) : "";
  if (!tex.trim()) return err("Faltou o documento (argumento `tex`).", "sem_tex");
  if (tex.length > MAX_TEX) return err(`O documento passa de ${MAX_TEX} letras.`, "tex_grande");
  if (bib.length > MAX_BIB) return err(`A bibliografia passa de ${MAX_BIB} letras.`, "bib_grande");
  if (!ehDocumentoInteiro(tex)) return err("`tex` precisa ser o documento INTEIRO, com \\documentclass e \\begin{document}…\\end{document}. Um trecho solto não compila.", "tex_incompleto");
  const r = await compilarLatex({ tex, arquivos: bib.trim() ? [{ nome: NOME_DO_BIB, texto: bib }] : [] }, o);
  if (!r.ok) return err(RECADO_DA_FALHA[r.motivo], `latex_${r.motivo}`);
  const c = r.compilacao, at = new Date().toISOString(), tempo = `${(c.ms / 1000).toFixed(1).replace(".", ",")} s`;
  if (!c.ok || !c.pdf) {
    const claim = `NÃO COMPILOU (${tempo}). Corrija e chame de novo:\n${motivosDaFalha(c).map((l) => `- ${l}`).join("\n")}`;
    return { ok: true, findings: [{ claim, source: { title: "compilador de LaTeX (Tectonic)" }, confidence: "alta" }], provenance: { at } };
  }
  const nome = nomeDoPdf(args.nome), kb = Math.max(1, Math.round(c.bytes / 1024));
  const avisos = c.avisos.length ? ` Avisos do compilador: ${c.avisos.slice(0, 3).map((a) => a.texto).join("; ")}.` : "";
  if (c.bytes > MAX_BYTES_DO_ARQUIVO) {
    return { ok: true, findings: [{ claim: `Compilou (${tempo}), mas o PDF tem ${kb} KB e passa do tamanho que a conversa entrega. Diga à pessoa para gerar o PDF na Bancada (Conferência de LaTeX), que não tem esse teto.${avisos}`, source: { title: "compilador de LaTeX (Tectonic)" }, confidence: "alta" }], provenance: { at } };
  }
  return {
    ok: true, arquivos: [{ nome, base64: c.pdf }], provenance: { at },
    findings: [{ claim: `Compilou: ${nome} (${kb} KB, ${tempo}). O botão de baixar entra sozinho no fim da resposta: não escreva link nem bloco para o arquivo.${avisos}`, source: { title: "compilador de LaTeX (Tectonic)" }, confidence: "alta" }],
  };
}

export const compilarLatexDef: ToolDef = {
  runtime: "ts", risk: "read", minPlan: "free", timeoutMs: 85_000, name: "compilar_latex",
  schema: {
    name: "compilar_latex",
    description: "COMPILA um documento LaTeX e entrega o PDF para a pessoa baixar. Use quando a pessoa pedir o PDF de um texto em LaTeX (artigo, relatório, trabalho nas normas da ABNT com abntex2, slides com beamer, lista de exercícios, currículo) ou para provar que um .tex compila. Passe o documento INTEIRO em `tex` (com \\documentclass). Tem o TeX Live 2022 completo (amsmath, tikz, pgfplots, siunitx, booktabs, hyperref, babel, abntex2, beamer…); o motor é XeTeX, então acento direto e fontspec funcionam. Bibliografia: mande o BibTeX em `bib` e use \\bibliography{referencias} (BibTeX ou natbib; biblatex só com backend=bibtex). Não há internet nem comando de sistema (minted não funciona; use listings). Se não compilar, voltam os erros com a linha: corrija o documento e chame de novo. Para só CONFERIR um .tex sem gerar PDF, use conferir_latex.",
    parameters: { type: "OBJECT" as any, properties: { tex: { type: "STRING" as any, description: "o documento LaTeX completo, de \\documentclass a \\end{document}" }, bib: { type: "STRING" as any, description: "opcional: as entradas BibTeX; ficam no arquivo referencias.bib, então o documento usa \\bibliography{referencias}" }, nome: { type: "STRING" as any, description: "opcional: nome do arquivo PDF, sem extensão (ex.: 'relatorio-fisica')" } }, required: ["tex"] },
  },
  async run(args) { return rodarCompilarLatex((args ?? {}) as Record<string, unknown>); },
};

/** a tool só entra no registro com o serviço ligado (endereço e, fora da rede interna, token): lib/agent/runtime */
export const podeCompilarLatex = latexLigado;
