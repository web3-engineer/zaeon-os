/**
 * PROVENIÊNCIA DE DADOS (PURO, fora o cálculo do SHA-256): a impressão digital de cada arquivo de um experimento vira
 * um manifesto; mais tarde, os mesmos arquivos são conferidos contra ele para dizer o que ficou igual, o que mudou, o
 * que sumiu, o que é novo e o que só mudou de nome. Lê também o formato do comando sha256sum ("<hash>  <caminho>").
 * Os arquivos são lidos no aparelho e não saem dele. O manifesto prova que os bytes são os mesmos; não diz de onde o
 * dado veio nem refaz o experimento.
 */
export const MAX_ARQUIVOS = 5000, MAX_ENTRADA = 2_000_000, MAX_BYTES = 200 * 1024 * 1024;
export type Registro = { caminho: string; bytes: number | null; sha256: string };
export type Manifesto = { versao: 1; feitoEm: string; nota: string; arquivos: Registro[] };
export type Comparacao = { iguais: string[]; mudaram: { caminho: string; antes: string; agora: string }[]; movidos: { de: string; para: string }[]; faltam: string[]; novos: string[]; igual: boolean };

const HEX = /^[0-9a-f]{64}$/, caminho = (s: string) => s.replace(/[\u0000-\u001f]+/g, " ").replace(/\\/g, "/").replace(/^\.\//, "").trim().slice(0, 500);
export async function sha256Hex(dados: ArrayBuffer | Uint8Array): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", dados as BufferSource); return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
/** Ordena por caminho e fica com o primeiro de cada caminho; registro com hash inválido cai fora. */
export function montarManifesto(rs: readonly Registro[], o: { agora?: Date; nota?: string } = {}): Manifesto {
  const visto = new Set<string>(), arquivos: Registro[] = [];
  for (const r of rs) { const c = caminho(String(r.caminho ?? "")), h = String(r.sha256 ?? "").toLowerCase(); if (!c || !HEX.test(h) || visto.has(c) || arquivos.length >= MAX_ARQUIVOS) continue; visto.add(c); arquivos.push({ caminho: c, bytes: typeof r.bytes === "number" && Number.isInteger(r.bytes) && r.bytes >= 0 ? r.bytes : null, sha256: h }); }
  arquivos.sort((a, b) => (a.caminho < b.caminho ? -1 : a.caminho > b.caminho ? 1 : 0));
  return { versao: 1, feitoEm: (o.agora ?? new Date()).toISOString(), nota: String(o.nota ?? "").replace(/[\u0000-\u001f]+/g, " ").trim().slice(0, 500), arquivos };
}
export const manifestoEmJson = (m: Manifesto): string => JSON.stringify(m, null, 2) + "\n";
export const manifestoEmSha256sum = (m: Manifesto): string => m.arquivos.map((a) => `${a.sha256}  ${a.caminho}`).join("\n") + (m.arquivos.length ? "\n" : "");
export function lerManifesto(texto: string): { manifesto: Manifesto; ignoradas: number } | { erro: string } {
  const t = String(texto ?? "").slice(0, MAX_ENTRADA).trim(); if (!t) return { erro: "O manifesto está vazio." };
  if (t.startsWith("{")) {
    let j: unknown; try { j = JSON.parse(t); } catch { return { erro: "O manifesto parece JSON, mas não consegui ler. Confira se foi colado inteiro." }; }
    const arq = (j as { arquivos?: unknown })?.arquivos; if (!Array.isArray(arq)) return { erro: "Este JSON não tem a lista de arquivos de um manifesto." };
    const bons = arq.filter((a): a is Registro => !!a && typeof a === "object" && typeof (a as Registro).caminho === "string" && typeof (a as Registro).sha256 === "string"), m = montarManifesto(bons, { nota: String((j as Manifesto).nota ?? "") });
    const quando = String((j as Manifesto).feitoEm ?? ""); if (!Number.isNaN(Date.parse(quando))) m.feitoEm = new Date(quando).toISOString();
    return m.arquivos.length ? { manifesto: m, ignoradas: arq.length - m.arquivos.length } : { erro: "Não achei nenhum arquivo com impressão digital válida neste manifesto." };
  }
  const rs: Registro[] = []; let linhas = 0;
  for (const l of t.split(/\r?\n/)) { const s = l.trim(); if (!s || s.startsWith("#")) continue; linhas++; const m = /^([0-9a-fA-F]{64})\s+\*?(.+)$/.exec(s); if (m) rs.push({ caminho: m[2], bytes: null, sha256: m[1] }); }
  const m = montarManifesto(rs, { agora: new Date(0) });
  return m.arquivos.length ? { manifesto: m, ignoradas: linhas - m.arquivos.length } : { erro: "Não reconheci o manifesto. Cole o JSON baixado aqui ou a saída do comando sha256sum." };
}
export function comparar(m: Manifesto, atuais: readonly Registro[]): Comparacao {
  const agora = new Map(montarManifesto(atuais).arquivos.map((a) => [a.caminho, a.sha256])), antes = new Map(m.arquivos.map((a) => [a.caminho, a.sha256]));
  const iguais: string[] = [], mudaram: Comparacao["mudaram"] = [], sumiram: string[] = [];
  for (const [c, h] of antes) { const a = agora.get(c); if (a === undefined) sumiram.push(c); else if (a === h) iguais.push(c); else mudaram.push({ caminho: c, antes: h, agora: a }); }
  const sobram = [...agora.keys()].filter((c) => !antes.has(c)), movidos: Comparacao["movidos"] = [], usados = new Set<string>(), faltam: string[] = [];
  for (const c of sumiram) { const para = sobram.find((n) => !usados.has(n) && agora.get(n) === antes.get(c)); if (para) { usados.add(para); movidos.push({ de: c, para }); } else faltam.push(c); }
  const novos = sobram.filter((n) => !usados.has(n));
  return { iguais, mudaram, movidos, faltam, novos, igual: !mudaram.length && !movidos.length && !faltam.length && !novos.length };
}
const n = (q: number, um: string, varios: string) => `${q} ${q === 1 ? um : varios}`;
export function comparacaoEmTexto(c: Comparacao): string {
  if (c.igual) return `Os ${c.iguais.length === 1 ? "dados são os mesmos: 1 arquivo confere" : `dados são os mesmos: ${c.iguais.length} arquivos conferem`} com o manifesto.`;
  const p = [c.mudaram.length ? n(c.mudaram.length, "mudou", "mudaram") : "", c.faltam.length ? n(c.faltam.length, "sumiu", "sumiram") : "", c.novos.length ? n(c.novos.length, "é novo", "são novos") : "", c.movidos.length ? n(c.movidos.length, "só mudou de nome", "só mudaram de nome") : ""].filter(Boolean);
  return `Os dados não são os mesmos: ${p.join(", ")}; ${n(c.iguais.length, "confere", "conferem")}.`;
}
