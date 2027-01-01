/**
 * FICHA DE UM COMPOSTO QUÍMICO pelo nome: PubChem (NIH, API pública, sem chave). Devolve o que o banco REGISTRA
 * (fórmula, massa molar, nome IUPAC, SMILES, InChIKey, logP calculado) com o link da ficha para citar. Não é parecer
 * de segurança nem de uso: quem precisa disso lê a ficha. Nunca lança.
 */
type Fetch = typeof fetch;
export type Composto = { cid: number; nome: string; formula: string; massaMolar: number | null; iupac?: string; smiles?: string; inchiKey?: string; logP?: number; url: string };
export type BuscaDeComposto = { status: "ok"; composto: Composto } | { status: "nao_achado" | "erro" | "vazio"; motivo: string };

const PROPRIEDADES = "Title,MolecularFormula,MolecularWeight,IUPACName,SMILES,ConnectivitySMILES,InChIKey,XLogP";
const texto = (v: unknown, max: number): string => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
/** nome de composto: letras, números e a pontuação de nomenclatura; nada de barra, interrogação ou caractere de controle */
export const limparNome = (v: unknown): string => { const s = texto(v, 120); return /^[\p{L}\p{N} ,.'()\[\]+\-αβγδ]+$/u.test(s) ? s : ""; };

export function lerComposto(j: any): Composto | null {
  const p = j?.PropertyTable?.Properties?.[0];
  const cid = Number(p?.CID), formula = texto(p?.MolecularFormula, 80);
  if (!Number.isInteger(cid) || cid <= 0 || !formula) return null;
  const massa = Number(p?.MolecularWeight), logP = Number(p?.XLogP), smiles = texto(p?.SMILES ?? p?.ConnectivitySMILES ?? p?.CanonicalSMILES, 300);
  return {
    cid, nome: texto(p?.Title, 120) || formula, formula, massaMolar: Number.isFinite(massa) && massa > 0 ? massa : null,
    ...(texto(p?.IUPACName, 300) ? { iupac: texto(p.IUPACName, 300) } : {}), ...(smiles ? { smiles } : {}),
    ...(/^[A-Z]{14}-[A-Z]{10}-[A-Z]$/.test(String(p?.InChIKey)) ? { inchiKey: String(p.InChIKey) } : {}),
    ...(p?.XLogP != null && Number.isFinite(logP) ? { logP } : {}),
    url: `https://pubchem.ncbi.nlm.nih.gov/compound/${cid}`,
  };
}

export function compostoEmFrase(c: Composto): string {
  return [
    `${c.nome} (PubChem CID ${c.cid}): fórmula ${c.formula}${c.massaMolar != null ? `, massa molar ${c.massaMolar} g/mol` : ""}.`,
    c.iupac ? `Nome IUPAC: ${c.iupac}.` : "", c.smiles ? `SMILES: ${c.smiles} .` : "", c.inchiKey ? `InChIKey: ${c.inchiKey}.` : "",
    c.logP != null ? `logP calculado (XLogP3): ${c.logP}.` : "",
    "São dados de registro do PubChem; para segurança, toxicidade e uso, consulte a ficha no link.",
  ].filter(Boolean).join(" ");
}

export async function buscarComposto(nome: string, o: { fetchImpl?: Fetch; timeoutMs?: number } = {}): Promise<BuscaDeComposto> {
  const n = limparNome(nome);
  if (!n) return { status: "vazio", motivo: "passe o nome do composto (em inglês acha mais), só com letras, números e pontuação de nomenclatura" };
  try {
    const r = await (o.fetchImpl ?? fetch)(`https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(n)}/property/${PROPRIEDADES}/JSON`, { signal: AbortSignal.timeout(o.timeoutMs ?? 10_000), headers: { Accept: "application/json" } });
    if (r.status === 404) return { status: "nao_achado", motivo: `o PubChem não tem composto com o nome “${n}” (tente o nome em inglês ou o nome IUPAC)` };
    if (!r.ok) return { status: "erro", motivo: `o PubChem respondeu HTTP ${r.status}` };
    const c = lerComposto(await r.json());
    return c ? { status: "ok", composto: c } : { status: "nao_achado", motivo: `o PubChem não devolveu uma ficha para “${n}”` };
  } catch (e) { return { status: "erro", motivo: `a consulta ao PubChem falhou: ${String((e as Error)?.message ?? e).slice(0, 120)}` }; }
}
