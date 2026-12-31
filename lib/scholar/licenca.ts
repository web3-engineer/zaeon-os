/** LICENÇA DE UMA OBRA (PURO): o código que o catálogo devolve (OpenAlex: "cc-by"; Crossref: o endereço da licença) vira um
 *  nome curto e o que ela deixa fazer, em palavras simples. Licença desconhecida fica de fora: nada é presumido. */
export type Licenca = { codigo: string; nome: string; permite: string };

const CC: Readonly<Record<string, string>> = {
  "cc0": "domínio público: pode usar e adaptar sem pedir",
  "cc-by": "pode copiar e adaptar, citando a autoria",
  "cc-by-sa": "pode copiar e adaptar, citando a autoria e mantendo a mesma licença",
  "cc-by-nc": "pode copiar e adaptar sem fim comercial, citando a autoria",
  "cc-by-nc-sa": "pode copiar e adaptar sem fim comercial, citando a autoria e mantendo a mesma licença",
  "cc-by-nd": "pode copiar sem alterar, citando a autoria",
  "cc-by-nc-nd": "pode copiar sem alterar e sem fim comercial, citando a autoria",
};
const NOME: Readonly<Record<string, string>> = { "cc0": "CC0", "public-domain": "Domínio público" };

/** o código normalizado de uma licença, a partir do código do OpenAlex ou de um endereço (Crossref); null se não reconhece */
export function codigoDaLicenca(bruto: unknown): string | null {
  if (typeof bruto !== "string") return null;
  const t = bruto.trim().toLowerCase(); if (!t || t.length > 300) return null;
  const url = /creativecommons\.org\/(licenses|publicdomain)\/([a-z-]+)/.exec(t);
  if (url) return url[1] === "publicdomain" ? (url[2] === "zero" ? "cc0" : "public-domain") : CC[`cc-${url[2]}`] ? `cc-${url[2]}` : null;
  if (/^https?:/.test(t)) return null; // endereço de licença própria da editora: não dá para dizer o que permite
  const c = t.replace(/_/g, "-").replace(/-\d(\.\d)?$/, "");
  if (c === "cc0" || c === "cc-zero" || c === "cc0-1.0") return "cc0";
  if (c === "public-domain" || c === "pd") return "public-domain";
  return CC[c] ? c : null;
}

export function licencaDaObra(codigo: string | undefined): Licenca | null {
  const c = codigoDaLicenca(codigo); if (!c) return null;
  if (c === "public-domain") return { codigo: c, nome: NOME[c], permite: "domínio público: pode usar e adaptar sem pedir" };
  return { codigo: c, nome: NOME[c] ?? c.toUpperCase().replace(/^CC-/, "CC "), permite: CC[c] };
}
