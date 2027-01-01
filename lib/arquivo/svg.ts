/**
 * Laudo de um SVG antes de mostrar: o que ele é, de que é feito e o que carrega que não é desenho.
 *
 * Um SVG é um documento, não só uma imagem: pode trazer script, chamar endereços de fora e embutir outra página.
 * A pré-visualização (components/arquivo/VerSvg) mostra o arquivo como IMAGEM (`<img>`), e nesse modo o navegador não
 * roda script nem busca nada de fora. O laudo diz o que existe no arquivo para quem for abri-lo de outro jeito (direto
 * no navegador, colado numa página). Nada aqui interpreta o SVG: é leitura de texto, com tetos.
 */
export const MAX_SVG = 2 * 1024 * 1024;
export type LaudoSvg = { ok: true; largura: string | null; altura: string | null; viewBox: string | null; elementos: number; tags: { tag: string; quantos: number }[]; letras: number; avisos: string[]; imagem: string } | { ok: false; erro: string };

const semComentarios = (t: string) => t.replace(/<!--[\s\S]*?-->/g, "").replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, "");
const atributo = (tag: string, nome: string): string | null => { const m = new RegExp(`(?:^|\\s)${nome}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i").exec(tag); return m ? (m[1] ?? m[2] ?? "").trim().slice(0, 60) : null; };
const n = (q: number, um: string, varios: string) => `${q} ${q === 1 ? um : varios}`;

/** o SVG como endereço de imagem, para um `<img>`; o texto vai inteiro, codificado */
export const svgComoImagem = (texto: string): string => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(texto)}`;

export function laudoDoSvg(bruto: unknown): LaudoSvg {
  const texto = typeof bruto === "string" ? bruto.replace(/^\uFEFF/, "") : "";
  if (!texto.trim()) return { ok: false, erro: "Arquivo vazio." };
  if (texto.length > MAX_SVG) return { ok: false, erro: `O SVG tem ${(texto.length / 1024 / 1024).toFixed(1).replace(".", ",")} MB; o teto é 2 MB.` };
  const limpo = semComentarios(texto);
  // entidades declaradas no próprio arquivo servem para fazer um texto pequeno virar gigante ao ser lido: não mostra
  if (/<!ENTITY/i.test(limpo)) return { ok: false, erro: "O arquivo declara entidades próprias (<!ENTITY>), um recurso usado para travar quem o abre. Não mostro." };
  const raiz = /<svg\b[^>]*>/i.exec(limpo);
  const antes = raiz ? limpo.slice(0, raiz.index).replace(/<\?xml[\s\S]*?\?>/i, "").replace(/<!DOCTYPE[^>]*>/i, "").trim() : "x";
  if (!raiz || antes) return { ok: false, erro: "Isto não parece um SVG: o arquivo não começa por <svg>." };
  const cont = new Map<string, number>(); let elementos = 0;
  for (const m of limpo.matchAll(/<([a-zA-Z][\w:.-]*)/g)) { const t = m[1]!.toLowerCase(); cont.set(t, (cont.get(t) ?? 0) + 1); elementos++; if (elementos > 200_000) break; }
  const q = (tag: string) => cont.get(tag) ?? 0;
  const avisos: string[] = [];
  if (q("script")) avisos.push(`${n(q("script"), "bloco de script", "blocos de script")}: aberto direto no navegador, o arquivo roda código. Aqui, como imagem, não roda.`);
  const manejadores = (limpo.match(/\son[a-z]+\s*=\s*["']/gi) ?? []).length;
  if (manejadores) avisos.push(`${n(manejadores, "atributo que dispara", "atributos que disparam")} código em clique, carga ou movimento (onload, onclick e afins).`);
  if (/(?:href|src)\s*=\s*["']\s*javascript:/i.test(limpo)) avisos.push("Há link que executa código (javascript:) em vez de levar a um endereço.");
  if (q("foreignobject")) avisos.push(`${n(q("foreignobject"), "trecho de página embutido", "trechos de página embutidos")} (foreignObject): pode trazer formulário ou texto que não é desenho.`);
  const deFora = new Set<string>();
  for (const m of limpo.matchAll(/(?:href|src)\s*=\s*["']\s*((?:https?:)?\/\/[^"'\s>]+)/gi)) deFora.add(m[1]!);
  for (const m of limpo.matchAll(/url\(\s*["']?\s*((?:https?:)?\/\/[^"')\s]+)/gi)) deFora.add(m[1]!);
  for (const m of limpo.matchAll(/@import\s+(?:url\()?\s*["']?\s*((?:https?:)?\/\/[^"')\s;]+)/gi)) deFora.add(m[1]!);
  if (deFora.size) {
    const sitios = [...new Set([...deFora].map((u) => { try { return new URL(u.startsWith("//") ? `https:${u}` : u).hostname; } catch { return ""; } }).filter(Boolean))].slice(0, 5);
    avisos.push(`${n(deFora.size, "endereço de fora", "endereços de fora")}${sitios.length ? ` (${sitios.join(", ")})` : ""}: aberto direto, o arquivo avisa esses sites de que foi visto e pode mudar de aparência. Aqui, como imagem, nada é buscado, e o que viria de fora fica em branco.`);
  }
  const embutidas = (limpo.match(/(?:href|src)\s*=\s*["']\s*data:image\//gi) ?? []).length;
  if (embutidas) avisos.push(`${n(embutidas, "foto embutida", "fotos embutidas")} no arquivo: parte do desenho é imagem comum, que não amplia sem perder nitidez.`);
  const tags = [...cont].filter(([t]) => t !== "svg").map(([tag, quantos]) => ({ tag, quantos })).sort((a, b) => b.quantos - a.quantos || a.tag.localeCompare(b.tag)).slice(0, 8);
  return { ok: true, largura: atributo(raiz[0], "width"), altura: atributo(raiz[0], "height"), viewBox: atributo(raiz[0], "viewBox"), elementos, tags, letras: texto.length, avisos, imagem: svgComoImagem(texto) };
}
