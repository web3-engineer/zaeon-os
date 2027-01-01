/**
 * lib/scholar/exportarReferencias.ts — LEVAR AS CITAÇÕES SALVAS PARA UM GERENCIADOR (PURO).
 * O caminho de volta de lib/scholar/importarReferencias: a lista da pessoa vira um arquivo BibTeX (.bib) ou RIS (.ris)
 * que Zotero, Mendeley, EndNote e JabRef abrem. Sai só o que está guardado (título, autores, ano, veículo, DOI,
 * endereço): nada é consultado nem completado, e o tipo é sempre artigo ou genérico, porque a lista não guarda o tipo.
 */
import type { SavedCitation } from "@/lib/useSavedCitations";

type Ref = Pick<SavedCitation, "title" | "authors" | "year" | "venue" | "doi" | "url">;
const umaLinha = (v: string) => v.replace(/[\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim();
/** texto seguro dentro de um campo {…} do BibTeX: chaves e barras saem, os sinais do LaTeX ganham barra */
export const paraBib = (v: string): string => umaLinha(v).replace(/[{}\\]/g, "").replace(/([&%$#_])/g, "\\$1");
const semAcento = (v: string) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
/** "Nome do Meio Sobrenome" vira "Sobrenome, Nome do Meio" (o que já vem com vírgula fica) */
export const nomeInvertido = (a: string): string => { const t = umaLinha(a); if (t.includes(",")) return t; const p = t.split(" "); return p.length < 2 ? t : `${p[p.length - 1]}, ${p.slice(0, -1).join(" ")}`; };
const urlHttp = (v?: string): string | undefined => { try { const u = new URL(v ?? ""); return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : undefined; } catch { return undefined; } };

/** chave da entrada: sobrenome do primeiro autor + ano, sem repetir (silva2020, silva2020b, …) */
function chaves(refs: readonly Ref[]): string[] {
  const usadas = new Map<string, number>();
  return refs.map((r) => {
    const sobrenome = nomeInvertido(r.authors[0] ?? "").split(",")[0];
    const base = `${semAcento(sobrenome).toLowerCase().replace(/[^a-z]/g, "") || "ref"}${r.year ?? ""}`, n = usadas.get(base) ?? 0;
    usadas.set(base, n + 1);
    return n === 0 ? base : `${base}${String.fromCharCode(97 + (n % 26))}${n >= 26 ? Math.floor(n / 26) : ""}`;
  });
}
export function citacoesEmBibtex(refs: readonly Ref[]): string {
  const validas = refs.filter((r) => umaLinha(r.title)), ks = chaves(validas);
  return validas.map((r, i) => {
    const campos = [`  title = {${paraBib(r.title)}}`];
    if (r.authors.length) campos.push(`  author = {${r.authors.map((a) => paraBib(nomeInvertido(a))).filter(Boolean).join(" and ")}}`);
    if (r.year) campos.push(`  year = {${r.year}}`);
    if (r.venue) campos.push(`  journal = {${paraBib(r.venue)}}`);
    if (r.doi) campos.push(`  doi = {${umaLinha(r.doi).replace(/[{}\\\s]/g, "")}}`);
    const u = urlHttp(r.url); if (u) campos.push(`  url = {${u.replace(/[{}\\]/g, "")}}`);
    return `@${r.venue ? "article" : "misc"}{${ks[i]},\n${campos.join(",\n")}\n}`;
  }).join("\n\n") + (refs.length ? "\n" : "");
}
export function citacoesEmRis(refs: readonly Ref[]): string {
  return refs.filter((r) => umaLinha(r.title)).map((r) => {
    const l = [`TY  - ${r.venue ? "JOUR" : "GEN"}`, ...r.authors.map((a) => `AU  - ${nomeInvertido(a)}`).filter((x) => x.length > 6), `TI  - ${umaLinha(r.title)}`];
    if (r.venue) l.push(`JO  - ${umaLinha(r.venue)}`);
    if (r.year) l.push(`PY  - ${r.year}`);
    if (r.doi) l.push(`DO  - ${umaLinha(r.doi).replace(/\s/g, "")}`);
    const u = urlHttp(r.url); if (u) l.push(`UR  - ${u}`);
    return [...l, "ER  - "].join("\n");
  }).join("\n\n") + (refs.length ? "\n" : "");
}
