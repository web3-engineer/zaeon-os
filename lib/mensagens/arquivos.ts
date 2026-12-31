/**
 * lib/mensagens/arquivos.ts — #998 PR 2 (item 10): os arquivos da conversa (PDFs, fotos e links), por mês. PURO.
 */
import type { AnexoWire } from "@/lib/canal/wire";
import { urlsDoTexto } from "@/lib/agent/urls";
import { legendaDe, lerAnexos } from "./extras";

export type ItemArquivo = { mensagemId: string; autorNome: string; em: string; anexo: AnexoWire; /** #1026 (item 12): a legenda, na foto aberta */ legenda?: string };
export type ItemLink = { mensagemId: string; autorNome: string; em: string; url: string };
export type ArquivosDaConversa = { pdfs: ItemArquivo[]; fotos: ItemArquivo[]; links: ItemLink[] };

/** links lidos por mensagem (uma lista colada com 50 endereços não toma a tela) */
export const MAX_LINKS_POR_MENSAGEM = 10;

/** `linhas` da mais nova para a mais antiga; os links, só os que PESSOAS mandaram (as fontes das respostas do agente, não) */
export function separarArquivosDaConversa(
  linhas: readonly { id: string; autorTipo: string; autorId: string; texto: string; createdAt: Date; anexos?: unknown }[],
  nomeDe: (id: string) => string,
): ArquivosDaConversa {
  const r: ArquivosDaConversa = { pdfs: [], fotos: [], links: [] };
  for (const m of linhas) {
    if (m.autorTipo !== "humano") continue;
    const base = { mensagemId: m.id, autorNome: nomeDe(m.autorId), em: m.createdAt.toISOString() };
    const anexos = lerAnexos(m.anexos), legenda = legendaDe({ texto: m.texto, anexos });
    for (const anexo of anexos) {
      if (anexo.tipo === "foto") r.fotos.push({ ...base, anexo, ...(legenda ? { legenda } : {}) });
      else r.pdfs.push({ ...base, anexo });
    }
    for (const url of urlsDoTexto(m.texto, MAX_LINKS_POR_MENSAGEM)) r.links.push({ ...base, url });
  }
  return r;
}

/** "Dezembro" · "Novembro" · "Dezembro de 2025" (o ano só quando não é o de agora) */
export function nomeDoMes(iso: string, agora = new Date()): string {
  const d = new Date(iso);
  const mes = d.toLocaleDateString("pt-BR", { month: "long" });
  const nome = mes.charAt(0).toUpperCase() + mes.slice(1);
  return d.getFullYear() === agora.getFullYear() ? nome : `${nome} de ${d.getFullYear()}`;
}

export function agruparPorMes<T extends { em: string }>(itens: readonly T[], agora = new Date()): { mes: string; itens: T[] }[] {
  const out: { mes: string; itens: T[] }[] = [];
  for (const i of itens) {
    const mes = nomeDoMes(i.em, agora);
    if (out.at(-1)?.mes === mes) out.at(-1)!.itens.push(i);
    else out.push({ mes, itens: [i] });
  }
  return out;
}
