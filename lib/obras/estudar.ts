/**
 * O TEXTO DA OBRA, no servidor: leva a obra até o leitor de texto da casa (lib/videodoc: PDF livre ou DOI) e devolve os
 * parágrafos para a leitura guiada. Só servidor (puxa banco e leitura de PDF); a parte pura está em ./formas.
 */
import type { Documento } from "@/lib/blueprint/tipos";
import { capitulosDoTexto, documentoDaObra, panoramaDaObra, paragrafosDeLeitura, type Capitulo } from "./formas";
import type { Obra } from "./tipos";

export * from "./formas";

// o texto de uma obra custa um download e uma leitura de PDF: guarda os últimos, por pouco tempo (por pessoa e obra)
export type CapituloLido = Capitulo & { /** índice do primeiro parágrafo deste capítulo na leitura */ de: number; paragrafos: string[] };
const guardados = new Map<string, { em: number; capitulos: CapituloLido[] | null }>();
const VALE_MS = 20 * 60_000, MAX_GUARDADOS = 8;
type Deps = { texto?: (d: Documento, userId: string) => Promise<string | null>; agora?: number };

/** A obra em capítulos, já com os parágrafos de leitura, ou null quando não há texto livre para tirar. */
export async function capitulosDaObra(obra: Obra, userId: string, deps: Deps = {}): Promise<CapituloLido[] | null> {
  const chave = `${userId}:${obra.id ?? obra.chave}`, agora = deps.agora ?? Date.now();
  const ja = guardados.get(chave);
  if (ja && agora - ja.em < VALE_MS) return ja.capitulos;
  const texto = await textoDaObra(obra, userId, deps);
  let de = 0;
  const capitulos = texto ? capitulosDoTexto(texto).map((c) => { const paragrafos = paragrafosDeLeitura(c.texto); const r = { ...c, de, paragrafos }; de += paragrafos.length; return r; }).filter((c) => c.paragrafos.length) : null;
  guardados.set(chave, { em: agora, capitulos: capitulos?.length ? capitulos : null });
  if (guardados.size > MAX_GUARDADOS) guardados.delete(guardados.keys().next().value as string);
  return guardados.get(chave)!.capitulos;
}
/** Os parágrafos da obra inteira, em ordem. */
export async function paragrafosDaObra(obra: Obra, userId: string, deps: Deps = {}): Promise<string[] | null> {
  const caps = await capitulosDaObra(obra, userId, deps);
  return caps ? caps.flatMap((c) => c.paragrafos) : null;
}
/** O texto que o podcast ou o vídeo lê: o capítulo pedido, ou o panorama da obra inteira. null = sem texto ou capítulo que não existe. */
export async function textoParaGerar(obra: Obra, userId: string, capitulo: number | null, deps: Deps = {}): Promise<{ texto: string; titulo: string } | null> {
  const caps = await capitulosDaObra(obra, userId, deps);
  if (!caps) return null;
  if (capitulo === null) return { texto: panoramaDaObra(caps), titulo: obra.titulo };
  const c = caps[capitulo];
  return c ? { texto: c.texto, titulo: `${obra.titulo}: ${c.titulo}`.slice(0, 200) } : null;
}
export async function textoDaObra(obra: Obra, userId: string, deps: Deps = {}): Promise<string | null> {
  const ler = deps.texto ?? (await import("@/lib/videodoc/server")).textoDoDocumento;
  return ler(documentoDaObra(obra), userId).catch(() => null);
}
