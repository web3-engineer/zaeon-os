/**
 * O TEXTO DA OBRA, no servidor: leva a obra até o leitor de texto da casa (lib/videodoc: PDF livre ou DOI) e devolve os
 * parágrafos para a leitura guiada. Só servidor (puxa banco e leitura de PDF); a parte pura está em ./formas.
 */
import type { Documento } from "@/lib/blueprint/tipos";
import { documentoDaObra, paragrafosDeLeitura } from "./formas";
import type { Obra } from "./tipos";

export * from "./formas";

// o texto de uma obra custa um download e uma leitura de PDF: guarda os últimos, por pouco tempo (por pessoa e obra)
const guardados = new Map<string, { em: number; paragrafos: string[] | null }>();
const VALE_MS = 20 * 60_000, MAX_GUARDADOS = 12;
type Deps = { texto?: (d: Documento, userId: string) => Promise<string | null>; agora?: number };

/** Os parágrafos da obra para esta pessoa, ou null quando não há texto livre para tirar. */
export async function paragrafosDaObra(obra: Obra, userId: string, deps: Deps = {}): Promise<string[] | null> {
  const chave = `${userId}:${obra.id ?? obra.chave}`, agora = deps.agora ?? Date.now();
  const ja = guardados.get(chave);
  if (ja && agora - ja.em < VALE_MS) return ja.paragrafos;
  const texto = await textoDaObra(obra, userId, deps);
  const paragrafos = texto ? paragrafosDeLeitura(texto) : null;
  guardados.set(chave, { em: agora, paragrafos: paragrafos?.length ? paragrafos : null });
  if (guardados.size > MAX_GUARDADOS) guardados.delete(guardados.keys().next().value as string);
  return guardados.get(chave)!.paragrafos;
}
export async function textoDaObra(obra: Obra, userId: string, deps: Deps = {}): Promise<string | null> {
  const ler = deps.texto ?? (await import("@/lib/videodoc/server")).textoDoDocumento;
  return ler(documentoDaObra(obra), userId).catch(() => null);
}
