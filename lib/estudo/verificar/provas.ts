/**
 * lib/estudo/verificar/provas — as PROVAS de uma afirmação (o acervo da lição na enciclopédia, a busca na web e os
 * artigos), sabendo se a busca funcionou. "Não achei prova" não é o mesmo
 * que "é suposição": se a busca caiu, a afirmação volta para a fila em vez de ganhar etiqueta. Só o termo de busca sai
 * daqui (nada da pessoa). O texto que volta é dado, nunca instrução. Nunca lança.
 */
import type { Prova } from "@/lib/estudo/gerador/conferencia";
import { paragrafosSobre } from "@/lib/search/enciclopedia";
import { palavras, type ProvasAchadas } from "./tipos";

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

/** só a busca na web (onde houver uma configurada): é a NOSSA instância, serve às poucas afirmações centrais e às propostas */
export async function provasComEstado(busca: string): Promise<ProvasAchadas> {
  if (!busca.trim()) return { provas: [], ok: true };
  const { webSearch, webSearchConfigurada } = await import("@/lib/search/web");
  if (!webSearchConfigurada()) return { provas: [], ok: true };
  const web = await webSearch(busca, { max: 4, timeoutMs: 6_000 }).catch(() => null);
  return { provas: web?.ok ? web.results.map((r) => ({ titulo: r.title, texto: r.snippet, url: r.url })) : [], ok: !!web?.ok };
}

/**
 * O ACERVO da lição: os poucos artigos da enciclopédia que tratam do assunto, lidos UMA vez. A Wikipédia limita o pedido
 * anônimo (cerca de 10 por janela de ~40 s, medido em dez/2026): buscar afirmação por afirmação estoura o limite na
 * primeira lição. Aqui são no máximo MAX_PEDIDOS pedidos por lição, um de cada vez, respeitando o "Retry-After".
 * `ok` = a enciclopédia respondeu (mesmo que sem artigo). Em inglês (os artigos técnicos são mais completos). Nunca lança.
 */
export const MAX_BUSCAS_ACERVO = 5, MAX_INTEIROS = 3, MAX_PEDIDOS = MAX_BUSCAS_ACERVO + MAX_INTEIROS, PAUSA_MS = 350, MAX_ESPERA_MS = 45_000;
export type Acervo = { artigos: Prova[]; ok: boolean };
export async function acervoDaLicao(buscas: string[], o: { fetchImpl?: Fetch; esperar?: (ms: number) => Promise<void> } = {}): Promise<Acervo> {
  const f = o.fetchImpl ?? fetch, esperar = o.esperar ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const base = "https://en.wikipedia.org";
  let respondeu = false, jaEsperou = false, parou = false;
  const pedir = async (p: Record<string, string>): Promise<any> => {
    if (parou) return null;
    for (let vez = 0; vez < 2; vez++) {
      try {
        const r = await f(`${base}/w/api.php?${new URLSearchParams({ action: "query", format: "json", ...p })}`, { signal: AbortSignal.timeout(8_000), headers: { Accept: "application/json", "User-Agent": "study-fact-check/1.0" } });
        if (r.ok) { respondeu = true; await esperar(PAUSA_MS); return await r.json(); }
        const volta = Number(r.headers.get("retry-after")) * 1_000;
        // limite atingido: espera UMA vez o que a enciclopédia pede; depois disso para de pedir nesta lição
        if (r.status === 429 && !jaEsperou && volta > 0 && volta <= MAX_ESPERA_MS) { jaEsperou = true; await esperar(volta + 500); continue; }
        if (r.status === 429 || r.status >= 500) parou = true;
        return null;
      } catch { parou = true; return null; }
    }
    parou = true;
    return null;
  };
  const artigos = new Map<string, { texto: string; nota: number }>();
  for (const q of [...new Set(buscas.map((b) => b.replace(/\s+/g, " ").trim().slice(0, 200)).filter(Boolean))].slice(0, MAX_BUSCAS_ACERVO)) {
    // os achados da busca já com a abertura de cada artigo: um pedido só
    const j = await pedir({ generator: "search", gsrsearch: q, gsrlimit: "4", prop: "extracts", exintro: "1", explaintext: "1", exlimit: "max" });
    for (const pg of Object.values((j?.query?.pages ?? {}) as Record<string, { title?: string; extract?: string; index?: number }>)) {
      if (!pg.title) continue;
      const a = artigos.get(pg.title) ?? { texto: "", nota: 0 };
      artigos.set(pg.title, { texto: a.texto || String(pg.extract ?? ""), nota: a.nota + 5 - Math.min(4, pg.index ?? 4) });
    }
  }
  // os artigos que mais apareceram são lidos inteiros (o detalhe costuma estar fora da abertura)
  for (const [titulo] of [...artigos].sort((a, b) => b[1].nota - a[1].nota).slice(0, MAX_INTEIROS)) {
    const j = await pedir({ prop: "extracts", explaintext: "1", redirects: "1", titles: titulo });
    const inteiro = String(Object.values((j?.query?.pages ?? {}) as Record<string, { extract?: string }>)[0]?.extract ?? "");
    if (inteiro) artigos.set(titulo, { ...artigos.get(titulo)!, texto: inteiro.slice(0, 120_000) });
  }
  return { artigos: [...artigos].filter(([, a]) => a.texto).map(([titulo, a]) => ({ titulo, texto: a.texto, url: `${base}/wiki/${encodeURIComponent(titulo.replace(/ /g, "_"))}` })), ok: respondeu };
}

/** PURO: do acervo, os parágrafos que falam do que a afirmação diz (o que não tem relação não entra) */
export function provasDoAcervo(acervo: Prova[], busca: string, max = 3): Prova[] {
  if (!busca.trim()) return [];
  const q = new Set(palavras(busca).filter((w) => w.length >= 3));
  return acervo.flatMap((a) => paragrafosSobre(a.texto, busca, 2).map((texto) => ({ titulo: a.titulo, texto, ...(a.url ? { url: a.url } : {}), nota: palavras(texto).filter((w) => q.has(w)).length + (palavras(a.titulo).some((w) => q.has(w)) ? 2 : 0) })))
    .sort((x, y) => y.nota - x.nota).slice(0, max).map(({ nota: _n, ...p }) => p);
}

/** artigos (resumos) para o que é central ou é proposta: a enciclopédia não cobre a fronteira */
export async function artigosDaBusca(busca: string): Promise<Prova[]> {
  if (!busca.trim()) return [];
  try {
    const { retrievePapers } = await import("@/lib/scholar/retrieve");
    const { papers } = await retrievePapers(busca, { minResults: 3, prazoFonteMs: 6_000 });
    return papers.filter((p) => p.abstract && p.abstract.length > 80).slice(0, 3)
      .map((p) => ({ titulo: `${p.authors[0] ?? "s.a."} (${p.year ?? "s.d."}). ${p.title}`, texto: p.abstract!.slice(0, 1_200), ...(p.url ? { url: p.url } : p.doi ? { url: `https://doi.org/${p.doi}` } : {}) }));
  } catch { return []; }
}

/** PURO: a frase citada está MESMO na prova? (o modelo que inventa a citação não comprova nada) */
export function citacaoConfere(citacao: string, prova: string): boolean {
  const c = palavras(citacao).filter((w) => w.length >= 3);
  if (c.length < 4) return false;
  const p = new Set(palavras(prova));
  return c.filter((w) => p.has(w)).length / c.length >= 0.85;
}
