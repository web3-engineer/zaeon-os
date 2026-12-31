/**
 * A PORTA DOS FORMATOS NOVOS: planilha em CSV/TSV, página HTML e livro EPUB viram um arquivo Markdown antes de entrar
 * no caminho de anexos que já existe (o de .md). Roda no aparelho da pessoa; o arquivo original não é enviado.
 */
import { ehEpub, epubParaMarkdown } from "./epub";
import { htmlParaMarkdown, tituloDoHtml } from "./html";
import { lerCsv, tabelaEmMarkdown } from "./tabela";

type Arq = { name?: string; type?: string };
const mime = (f: Arq): string => String(f.type ?? "").toLowerCase().split(";")[0].trim();
export const ehTabela = (f: Arq): boolean => /\.(csv|tsv)$/i.test(String(f.name ?? "")) || ["text/csv", "text/tab-separated-values"].includes(mime(f));
export const ehHtml = (f: Arq): boolean => /\.(html?|xhtml)$/i.test(String(f.name ?? "")) || ["text/html", "application/xhtml+xml"].includes(mime(f));
export const ehFormatoNovo = (f: Arq): boolean => ehTabela(f) || ehHtml(f) || ehEpub(f);
export const MAX_BYTES_NOVO = 24 * 1024 * 1024;
const semExt = (n: string): string => n.replace(/\.(csv|tsv|html?|xhtml|epub)$/i, "");

/** devolve o arquivo .md equivalente; lança Error("formato_vazio" | "formato_grande" | "epub_…") quando não dá */
export async function normalizarArquivo(f: File): Promise<File> {
  if (!ehFormatoNovo(f)) return f;
  if (f.size > MAX_BYTES_NOVO) throw new Error("formato_grande");
  const nome = semExt(f.name);
  let md = "";
  if (ehEpub(f)) { const e = await epubParaMarkdown(await f.arrayBuffer()); md = `# ${e.titulo || nome}\n\n${e.markdown}`; }
  else if (ehTabela(f)) { const t = lerCsv(await f.text(), /\.tsv$/i.test(f.name) ? "\t" : undefined); if (t.linhas.length) md = tabelaEmMarkdown(nome, t); }
  else { const h = await f.text(); const corpo = htmlParaMarkdown(h); if (corpo) md = /^# /.test(corpo) ? corpo : `# ${tituloDoHtml(h) || nome}\n\n${corpo}`; }
  if (!md.trim()) throw new Error("formato_vazio");
  return new File([md], `${nome}.md`, { type: "text/markdown" });
}
export const MOTIVO_FORMATO: Record<string, string> = {
  formato_vazio: "não achei texto dentro dele", formato_grande: "ele passa de 24 MB",
  epub_sem_indice: "o livro não tem o índice que diz a ordem dos capítulos", epub_sem_texto: "não achei texto nos capítulos",
};
