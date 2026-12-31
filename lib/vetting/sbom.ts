/**
 * LISTA DE COMPONENTES DO SOFTWARE (SBOM), PURO: lê o `package-lock.json` (versão 2 ou 3) e monta o documento no
 * formato CycloneDX 1.5 (JSON): um componente por pacote travado, com nome, versão, identificador `pkg:npm/…`,
 * licença declarada e o resumo SHA-512 que o próprio lock guarda. Não consulta a rede nem lê `node_modules`:
 * a lista é a do lock, que é o que a instalação segue. Dependência só de desenvolvimento sai marcada `optional`
 * (ou fica de fora, com `soProducao`).
 * Não é assinatura nem atestado de origem: diz O QUE entra, não prova QUEM construiu.
 */
export type PacoteDoLock = { version?: string; resolved?: string; integrity?: string; license?: string; dev?: boolean; optional?: boolean; devOptional?: boolean; link?: boolean; name?: string };
export type Lock = { name?: string; version?: string; lockfileVersion?: number; packages?: Record<string, PacoteDoLock> };
export type Componente = { type: "library"; "bom-ref": string; name: string; group?: string; version: string; purl: string; scope: "required" | "optional"; licenses?: ({ license: { id: string } } | { expression: string })[]; hashes?: { alg: string; content: string }[]; externalReferences?: { type: "distribution"; url: string }[] };
export type Sbom = { bomFormat: "CycloneDX"; specVersion: "1.5"; version: 1; metadata: { timestamp: string; tools: { name: string }[]; component: { type: "application"; "bom-ref": string; name: string; version: string } }; components: Componente[] };

const ALG: Record<string, string> = { sha512: "SHA-512", sha384: "SHA-384", sha256: "SHA-256", sha1: "SHA-1" };
/** "sha512-<base64>" → { alg, content em hexadecimal }. Formato desconhecido ou base64 inválido: null. */
export function resumoDoIntegrity(integrity: string | undefined): { alg: string; content: string } | null {
  const m = String(integrity ?? "").trim().split(/\s+/)[0]?.match(/^(sha\d+)-([A-Za-z0-9+/]+=*)$/); if (!m || !ALG[m[1]]) return null;
  try { const bin = atob(m[2]); let hex = ""; for (let i = 0; i < bin.length; i++) hex += bin.charCodeAt(i).toString(16).padStart(2, "0"); return hex ? { alg: ALG[m[1]], content: hex } : null; } catch { return null; }
}
/** "node_modules/a/node_modules/@b/c" → "@b/c" (o pacote mais interno do caminho). */
export const nomeDoCaminho = (caminho: string): string => { const i = caminho.lastIndexOf("node_modules/"); return i < 0 ? "" : caminho.slice(i + "node_modules/".length); };
export const purlNpm = (nome: string, versao: string): string => `pkg:npm/${nome.startsWith("@") ? `%40${nome.slice(1)}` : nome}@${versao}`;
const licencas = (l: string | undefined): Componente["licenses"] => { const t = String(l ?? "").trim(); if (!t || /^(unlicensed|see license)/i.test(t)) return undefined; return /\s(OR|AND|WITH)\s|[()]/.test(t) ? [{ expression: t }] : [{ license: { id: t } }]; };

export function sbomDoLock(lock: Lock, o: { quando: string; soProducao?: boolean } = { quando: new Date(0).toISOString() }): Sbom | { erro: string } {
  if (!lock || typeof lock !== "object" || !lock.packages || !((lock.lockfileVersion ?? 0) >= 2)) return { erro: "preciso de um package-lock.json na versão 2 ou 3" };
  const raiz = lock.packages[""] ?? {}, nomeApp = String(lock.name ?? raiz.name ?? "aplicacao"), versaoApp = String(lock.version ?? raiz.version ?? "0.0.0");
  const vistos = new Map<string, Componente>();
  for (const [caminho, p] of Object.entries(lock.packages)) {
    if (!caminho || p.link || !p.version) continue;
    const nome = p.name ?? nomeDoCaminho(caminho); if (!nome) continue;
    const dev = !!p.dev; if (dev && o.soProducao) continue;
    const ref = purlNpm(nome, p.version), ja = vistos.get(ref);
    if (ja) { if (!dev) ja.scope = "required"; continue; }   // a mesma versão em dois lugares da árvore é um componente só
    const barra = nome.startsWith("@") ? nome.indexOf("/") : -1, h = resumoDoIntegrity(p.integrity), lic = licencas(p.license);
    vistos.set(ref, { type: "library", "bom-ref": ref, ...(barra > 0 ? { group: nome.slice(0, barra), name: nome.slice(barra + 1) } : { name: nome }), version: p.version, purl: ref, scope: dev ? "optional" : "required", ...(lic ? { licenses: lic } : {}), ...(h ? { hashes: [h] } : {}), ...(p.resolved && /^https:\/\//.test(p.resolved) ? { externalReferences: [{ type: "distribution" as const, url: p.resolved }] } : {}) });
  }
  const components = [...vistos.values()].sort((a, b) => (a.purl < b.purl ? -1 : a.purl > b.purl ? 1 : 0));
  return { bomFormat: "CycloneDX", specVersion: "1.5", version: 1, metadata: { timestamp: o.quando, tools: [{ name: "zaeon-sbom" }], component: { type: "application", "bom-ref": purlNpm(nomeApp, versaoApp), name: nomeApp, version: versaoApp } }, components };
}
export type ResumoDoSbom = { total: number; producao: number; desenvolvimento: number; semLicenca: string[]; semResumo: string[]; licencas: [string, number][] };
export function resumoDoSbom(s: Sbom): ResumoDoSbom {
  const cont = new Map<string, number>(), nome = (c: Componente) => `${c.group ? `${c.group}/` : ""}${c.name}@${c.version}`;
  for (const c of s.components) { const l = c.licenses?.[0]; if (l) { const k = "expression" in l ? l.expression : l.license.id; cont.set(k, (cont.get(k) ?? 0) + 1); } }
  return { total: s.components.length, producao: s.components.filter((c) => c.scope === "required").length, desenvolvimento: s.components.filter((c) => c.scope === "optional").length, semLicenca: s.components.filter((c) => !c.licenses).map(nome), semResumo: s.components.filter((c) => !c.hashes).map(nome), licencas: [...cont].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)) };
}
