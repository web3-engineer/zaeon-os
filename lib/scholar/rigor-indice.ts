/**
 * RIGOR, SEGUNDA PARTE (PURO): o que se tira das afirmações e das fontes de uma pesquisa sem chamar ninguém.
 *   • índice de afirmações: cada afirmação com as provas (fonte, trecho, onde está) e busca por palavras;
 *   • conflitos: pares de afirmações sobre o mesmo assunto em que uma nega a outra, ordenados pelo peso das fontes.
 *     É um sinal por palavras, não um julgamento: a tela chama de "possível conflito";
 *   • ficha da fonte: o que já sabemos de cada obra (citações, acesso aberto, veículo) e quanto ela sustentou;
 *   • manifesto: o registro do que entrou na pesquisa, em texto estável, para conferir depois com uma soma.
 */
import { licencaDaObra, type Licenca } from "./licenca";
import { gruposDependentes, retratada, sinaisDoVeiculo, type SinalDoVeiculo } from "./rigor";
import type { EvidenceRecord, Locator, Paper } from "./types";

const semAcento = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const VAZIAS = new Set("a o as os um uma de do da dos das e em no na nos nas por para com que se ao aos the of and in on to is are be by for with an it its this that como mais sao foi ser tem ha sobre entre".split(" "));
const NEGA = new Set("nao nem nunca jamais sem nenhum nenhuma not never without neither cannot".split(" "));
/** pares de sentido oposto: se cada afirmação tem um lado, elas se opõem */
const OPOSTOS: [string[], string[]][] = [
  [["aument", "elev", "increas", "rais", "maior", "higher", "cresc"], ["reduz", "diminu", "decreas", "lower", "menor", "cai", "queda", "reduc"]],
  [["melhor", "improv", "benef"], ["pior", "worsen", "prejudic", "harm"]],
  [["eficaz", "effective", "funciona"], ["ineficaz", "ineffective", "inefic"]],
];
const palavras = (t: string) => semAcento(t).replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter(Boolean);
const lado = (ps: string[], radicais: string[]) => ps.some((p) => radicais.some((r) => p.startsWith(r)));

/**
 * Duas frases se opõem? Mesmo assunto (metade ou mais das palavras de conteúdo em comum) e uma nega o que a outra
 * afirma, ou cada uma usa um lado de um par oposto. "aumenta" × "não reduz" concordam e dão null.
 */
export function oposicao(a: string, b: string): "negacao" | "sentido_oposto" | null {
  const pa = palavras(a), pb = palavras(b);
  const assunto = (ps: string[]) => new Set(ps.filter((p) => p.length > 2 && !VAZIAS.has(p) && !NEGA.has(p) && !OPOSTOS.some(([x, y]) => [...x, ...y].some((r) => p.startsWith(r)))));
  const ax = assunto(pa), ay = assunto(pb);
  let comum = 0; for (const p of ax) if (ay.has(p)) comum += 1;
  const menor = Math.min(ax.size, ay.size);
  if (menor < 2 || comum / menor < 0.5) return null;
  const nega = (ps: string[]) => ps.filter((p) => NEGA.has(p)).length % 2 === 1;
  const opostos = OPOSTOS.some(([p, n]) => (lado(pa, p) && lado(pb, n) && !lado(pa, n) && !lado(pb, p)) || (lado(pa, n) && lado(pb, p) && !lado(pa, p) && !lado(pb, n)));
  return opostos && nega(pa) === nega(pb) ? "sentido_oposto" : !opostos && nega(pa) !== nega(pb) ? "negacao" : null;
}

export type Prova = { paperId: string; trecho: string; onde: string; conferida: boolean };
export type Afirmacao = { texto: string; provas: Prova[]; conferida: boolean };

export function ondeEsta(l?: Locator): string {
  if (!l) return "";
  if (l.kind === "pdf") return `página ${l.page}${l.paragraph != null ? `, parágrafo ${l.paragraph + 1}` : ""}`;
  if (l.kind === "fulltext") return `${l.section ? `${l.section}, ` : ""}parágrafo ${l.paragraph + 1}`;
  return "resumo";
}

/** cada afirmação da pesquisa com as suas provas; fonte retratada não entra como prova */
export function indiceDeAfirmacoes(references: Paper[], evidence: EvidenceRecord[]): Afirmacao[] {
  const vivas = new Set(references.filter((p) => !retratada(p)).map((p) => p.id));
  const m = new Map<string, Prova[]>();
  for (const e of evidence) {
    const k = e.claim.replace(/\s+/g, " ").trim();
    if (!k) continue;
    const provas = m.get(k) ?? [];
    if (vivas.has(e.paperId)) provas.push({ paperId: e.paperId, trecho: e.quote.trim(), onde: ondeEsta(e.locator), conferida: e.verified });
    m.set(k, provas);
  }
  return [...m.entries()].map(([texto, provas]) => ({ texto, provas, conferida: provas.some((p) => p.conferida) }));
}

/** busca por palavras na afirmação e nos trechos: todas as palavras do pedido têm de aparecer */
export function buscarAfirmacoes(indice: Afirmacao[], pedido: string): Afirmacao[] {
  const q = palavras(pedido).filter((p) => !VAZIAS.has(p));
  if (!q.length) return indice;
  return indice.filter((a) => { const alvo = palavras(`${a.texto} ${a.provas.map((p) => p.trecho).join(" ")}`); return q.every((p) => alvo.some((x) => x.startsWith(p))); });
}

export type Conflito = { a: string; b: string; fontesA: string[]; fontesB: string[]; peso: number; motivo: "negacao" | "sentido_oposto" };

/**
 * Pares de afirmações que falam do mesmo assunto (metade ou mais das palavras de conteúdo em comum) e se opõem:
 * uma nega e a outra não, ou cada uma usa um lado de um par oposto (aumenta × reduz). O peso é o número de origens
 * independentes do lado mais fraco: conflito entre duas afirmações bem apoiadas vem primeiro.
 */
export function conflitos(references: Paper[], evidence: EvidenceRecord[]): Conflito[] {
  const origem = new Map<string, string>();
  for (const g of gruposDependentes(references)) for (const id of g.ids) origem.set(id, g.ids[0]);
  const indice = indiceDeAfirmacoes(references, evidence).filter((a) => a.provas.length);
  const dados = indice.map((a) => { const fontes = [...new Set(a.provas.map((p) => p.paperId))]; return { a, fontes, origens: new Set(fontes.map((f) => origem.get(f) ?? f)).size }; });
  const saida: Conflito[] = [];
  for (let i = 0; i < dados.length; i++) for (let j = i + 1; j < dados.length; j++) {
    const x = dados[i], y = dados[j], motivo = oposicao(x.a.texto, y.a.texto);
    if (motivo) saida.push({ a: x.a.texto, b: y.a.texto, fontesA: x.fontes, fontesB: y.fontes, peso: Math.min(x.origens, y.origens), motivo });
  }
  return saida.sort((p, q) => q.peso - p.peso);
}

export type Ficha = {
  id: string; titulo: string; autores: string; ano?: number; veiculo?: string; doi?: string;
  /** undefined = o catálogo não informou (não é zero) */
  citacoes?: number;
  acessoAberto: boolean; temTexto: boolean;
  /** só quando o catálogo informou uma licença que reconhecemos */
  licenca?: Licenca;
  sinais: SinalDoVeiculo[];
  afirmacoes: number; conferidas: number;
};

/** o que já sabemos de cada obra e quanto ela sustentou nesta pesquisa; a mais usada primeiro */
export function fichasDasFontes(references: Paper[], evidence: EvidenceRecord[]): Ficha[] {
  return references.map((p) => {
    const es = evidence.filter((e) => e.paperId === p.id);
    const claims = new Set(es.map((e) => e.claim.replace(/\s+/g, " ").trim()));
    return {
      id: p.id, titulo: p.title, autores: p.authors.slice(0, 3).join("; ") + (p.authors.length > 3 ? " e outros" : ""), ano: p.year, veiculo: p.venue?.trim() || undefined, doi: p.doi,
      citacoes: typeof p.citationCount === "number" ? p.citationCount : undefined, acessoAberto: p.openAccess, licenca: licencaDaObra(p.license) ?? undefined, temTexto: es.some((e) => e.fullTextAvailable) || !!p.retrievedText,
      sinais: sinaisDoVeiculo(p), afirmacoes: claims.size, conferidas: new Set(es.filter((e) => e.verified).map((e) => e.claim.replace(/\s+/g, " ").trim())).size,
    };
  }).sort((a, b) => b.afirmacoes - a.afirmacoes || (b.citacoes ?? -1) - (a.citacoes ?? -1));
}

export type Manifesto = {
  versao: 1; pergunta: string; feitoEm: string;
  fontes: { id: string; titulo: string; ano?: number; doi?: string; url?: string; catalogos: string[]; retratada: boolean }[];
  afirmacoes: { texto: string; provas: { fonte: string; onde: string; conferida: boolean }[] }[];
  contagem: { fontes: number; afirmacoes: number; conferidas: number };
};

/** o registro do que entrou na pesquisa; a ordem é estável (por id e por texto) para a soma não mudar à toa */
export function manifestoDaPesquisa(dados: { pergunta: string; references: Paper[]; evidence: EvidenceRecord[] }, feitoEm: string): Manifesto {
  const indice = indiceDeAfirmacoes(dados.references, dados.evidence).sort((a, b) => a.texto.localeCompare(b.texto));
  return {
    versao: 1, pergunta: dados.pergunta.trim(), feitoEm,
    fontes: [...dados.references].sort((a, b) => a.id.localeCompare(b.id)).map((p) => ({ id: p.id, titulo: p.title, ano: p.year, doi: p.doi, url: p.url, catalogos: [...p.sources].sort(), retratada: retratada(p) })),
    afirmacoes: indice.map((a) => ({ texto: a.texto, provas: a.provas.map((p) => ({ fonte: p.paperId, onde: p.onde, conferida: p.conferida })).sort((x, y) => x.fonte.localeCompare(y.fonte)) })),
    contagem: { fontes: dados.references.length, afirmacoes: indice.length, conferidas: indice.filter((a) => a.conferida).length },
  };
}

/** o texto que é somado: tudo menos a data, para duas pesquisas iguais darem a mesma soma */
export const textoParaSoma = (m: Manifesto): string => JSON.stringify({ ...m, feitoEm: undefined });

/** soma SHA-256 em hexadecimal (navegador e servidor) */
export async function somaDe(texto: string): Promise<string> {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
