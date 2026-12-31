/**
 * EPUB → MARKDOWN: o EPUB é um zip de páginas HTML. Lê a ordem de leitura do próprio livro (o arquivo .opf) e junta
 * os capítulos. `ordemDoEpub` é pura; `epubParaMarkdown` abre o zip (jszip, carregado só quando preciso).
 * MOBI e AZW3 não são lidos: são formatos fechados, e precisariam de um conversor instalado.
 */
import { htmlParaMarkdown, semEntidades } from "./html";

export const ehEpub = (f: { name?: string; type?: string }): boolean => /\.epub$/i.test(String(f.name ?? "")) || String(f.type ?? "").toLowerCase() === "application/epub+zip";
export const MAX_CAPITULOS = 400;
const attr = (tag: string, nome: string): string => new RegExp(`\\b${nome}\\s*=\\s*["']([^"']*)["']`, "i").exec(tag)?.[1] ?? "";
/** container.xml → o caminho do .opf */
export const caminhoDoOpf = (container: string): string => attr(/<rootfile\b[^>]*>/i.exec(container)?.[0] ?? "", "full-path");
/** .opf → título e os arquivos na ordem de leitura (caminhos já relativos à raiz do zip) */
export function ordemDoEpub(opf: string, caminhoOpf: string): { titulo: string; arquivos: string[] } {
  const base = caminhoOpf.includes("/") ? caminhoOpf.slice(0, caminhoOpf.lastIndexOf("/") + 1) : "";
  const itens = new Map<string, string>();
  for (const m of opf.matchAll(/<item\b[^>]*>/gi)) { const id = attr(m[0], "id"), href = attr(m[0], "href"); if (id && href && /x?html|xml/i.test(attr(m[0], "media-type") || href)) itens.set(id, href); }
  const arquivos: string[] = [];
  for (const m of opf.matchAll(/<itemref\b[^>]*>/gi)) {
    const href = itens.get(attr(m[0], "idref"));
    if (!href) continue;
    const partes: string[] = [];
    for (const p of (base + decodeURIComponent(href.split("#")[0])).split("/")) { if (p === "..") partes.pop(); else if (p && p !== ".") partes.push(p); }
    arquivos.push(partes.join("/"));
  }
  const t = /<dc:title[^>]*>([\s\S]*?)<\/dc:title>/i.exec(opf)?.[1] ?? "";
  return { titulo: semEntidades(t.replace(/<[^>]+>/g, "")).trim(), arquivos: arquivos.slice(0, MAX_CAPITULOS) };
}
export async function epubParaMarkdown(bytes: ArrayBuffer | Uint8Array): Promise<{ titulo: string; markdown: string; capitulos: number }> {
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(bytes);
  const ler = async (c: string): Promise<string> => (await zip.file(c)?.async("string")) ?? "";
  const caminho = caminhoDoOpf(await ler("META-INF/container.xml"));
  if (!caminho) throw new Error("epub_sem_indice");
  const { titulo, arquivos } = ordemDoEpub(await ler(caminho), caminho);
  const partes: string[] = [];
  for (const a of arquivos) { const md = htmlParaMarkdown(await ler(a)); if (md) partes.push(md); }
  if (!partes.length) throw new Error("epub_sem_texto");
  return { titulo, markdown: partes.join("\n\n"), capitulos: partes.length };
}
