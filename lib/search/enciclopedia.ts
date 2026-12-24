/**
 * lib/search/enciclopedia — a Wikipédia como PROVA: dado um termo de busca, os parágrafos dos artigos que falam dele.
 * Serve à conferência das lições (lib/estudo/gerador/conferencia): o juiz decide lendo isto, não só de memória. Em inglês
 * por padrão (os artigos técnicos são mais completos). Host fixo, sem chave, nada da pessoa no pedido. Nunca lança.
 */
export type TextoAchado = { titulo: string; url: string; texto: string };

const PALAVRAS_CURTAS = new Set("the and for with from that this what which how many number are was were does between into".split(" "));
const termos = (s: string) => new Set(s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !PALAVRAS_CURTAS.has(w)).map((w) => w.slice(0, 6)));

/** PURO: os parágrafos do artigo que mais falam do que foi perguntado (o que não tem relação não entra) */
export function paragrafosSobre(artigo: string, consulta: string, max = 3, letras = 700): string[] {
  const q = termos(consulta);
  return artigo.split(/\n+/).map((p) => p.trim()).filter((p) => p.length > 30 && !/^=+.*=+$/.test(p))
    .map((p, i) => { const t = termos(p); return { p, i, nota: [...q].filter((x) => t.has(x)).length }; })
    .filter((x) => x.nota >= Math.min(2, q.size))
    .sort((a, b) => b.nota - a.nota || a.i - b.i).slice(0, max).map((x) => x.p.slice(0, letras));
}

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;
export async function buscarEnciclopedia(consulta: string, o: { idioma?: "en" | "pt"; paginas?: number; timeoutMs?: number; fetchImpl?: Fetch } = {}): Promise<TextoAchado[]> {
  const q = consulta.replace(/\s+/g, " ").trim().slice(0, 200);
  if (!q) return [];
  const base = `https://${o.idioma ?? "en"}.wikipedia.org`;
  const f: Fetch = o.fetchImpl ?? fetch;
  const signal = AbortSignal.timeout(o.timeoutMs ?? 7_000);
  const pedir = async (p: Record<string, string>) => {
    const r = await f(`${base}/w/api.php?${new URLSearchParams({ action: "query", format: "json", ...p })}`, { signal, headers: { Accept: "application/json", "User-Agent": "study-fact-check/1.0" } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json() as Promise<any>;
  };
  try {
    const achadas = ((await pedir({ list: "search", srsearch: q, srlimit: String(o.paginas ?? 2) }))?.query?.search ?? []) as { title?: string }[];
    // o texto inteiro só vem de uma página por pedido
    const lidas = await Promise.all(achadas.filter((x) => x.title).map(async ({ title }) => {
      const j = await pedir({ prop: "extracts", explaintext: "1", redirects: "1", titles: title! }).catch(() => null);
      const pagina = Object.values((j?.query?.pages ?? {}) as Record<string, { extract?: string }>)[0];
      const texto = paragrafosSobre(String(pagina?.extract ?? ""), q).join("\n");
      return { titulo: title!, url: `${base}/wiki/${encodeURIComponent(title!.replace(/ /g, "_"))}`, texto };
    }));
    return lidas.filter((x) => x.texto);
  } catch { return []; }
}
