/**
 * lib/docs/latexServico.ts — O CLIENTE DO COMPILADOR DE LaTeX (services/latex).
 * O web não compila nada: manda o texto para o contêiner do Tectonic, que não tem rede nem credencial, e recebe o
 * PDF ou a lista de erros. O endereço vem só de `LATEX_URL` (configuração do operador, nunca do pedido).
 * Fora da rede interna do compose o token é obrigatório, e sem ele o cliente nem tenta.
 */
type Env = Record<string, string | undefined>;
export type ErroDeLatex = { arquivo: string | null; linha: number | null; texto: string; trecho: string | null };
export type Estouro = "tempo" | "memoria" | "arquivo" | "disco" | "sinal";
export type Compilacao = {
  ok: boolean; /** o PDF em base64, só quando compilou */ pdf: string | null; bytes: number;
  erros: ErroDeLatex[]; avisos: ErroDeLatex[]; /** arquivos que o documento pediu e não existem (pacote, figura, .bib) */ faltou: string[];
  estourou: Estouro | null; /** compilou, mas o PDF passou do teto do serviço */ grande: boolean; /** o fim do .log, só quando não compilou */ log: string; ms: number;
};
export type Falha = "desligado" | "sem_token" | "ocupado" | "recusado" | "fora_do_ar";
export type ArquivoDeTexto = { nome: string; texto: string };
export type Imagem = { nome: string; base64: string };

/** os mesmos tetos do serviço (services/latex/server.py): conferidos aqui para a recusa sair com frase, não com 400 */
export const MAX_TEX = 1_000_000, MAX_BIB = 1_000_000;
/** espera da vez (20 s) + compilação (45 s) + folga */
export const PRAZO_MS = 75_000;
export const NOME_DO_BIB = "referencias.bib";

export const latexUrl = (env: Env = process.env): string | null => env.LATEX_URL?.trim().replace(/\/+$/, "") || null;
export const tokenDoLatex = (env: Env = process.env): string | null => env.LATEX_TOKEN?.trim() || null;
/** nome de serviço do compose não tem ponto; qualquer domínio, IP público ou https atravessa rede que não é nossa */
export function latexEhExterno(env: Env = process.env): boolean {
  const u = latexUrl(env); if (!u) return false;
  let h: URL; try { h = new URL(u); } catch { return true; }
  const host = h.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (host === "localhost" || host === "::1" || /^127\./.test(host)) return false;
  return h.protocol === "https:" || host.includes(".") || host.includes(":");
}
/** fora da rede interna o documento e o token atravessam rede que não é nossa: só por https */
export function latexSemHttps(env: Env = process.env): boolean {
  const u = latexUrl(env); if (!u || !latexEhExterno(env)) return false;
  try { return new URL(u).protocol !== "https:"; } catch { return true; }
}
/** a casa compila LaTeX? Só com o endereço configurado e, fora da rede interna, com o token e por https. */
export const latexLigado = (env: Env = process.env): boolean => !!latexUrl(env) && (!latexEhExterno(env) || (!!tokenDoLatex(env) && !latexSemHttps(env)));
/** para quem opera: POR QUE a chamada falhou, em nome fixo. Nada do documento nem do endereço entra aqui. */
const anotar = (falha: string): void => { console.warn(JSON.stringify({ servico: "latex", onde: "cliente", falha })); };

const texto = (v: unknown, max: number): string => (typeof v === "string" ? v.slice(0, max) : "");
function lerErros(v: unknown, max: number): ErroDeLatex[] {
  return (Array.isArray(v) ? v : []).filter((e): e is Record<string, unknown> => !!e && typeof e === "object" && typeof (e as any).texto === "string").slice(0, max).map((e) => ({
    arquivo: typeof e.arquivo === "string" ? e.arquivo.slice(0, 80) : null, linha: typeof e.linha === "number" && Number.isInteger(e.linha) && e.linha > 0 ? e.linha : null,
    texto: texto(e.texto, 300), trecho: typeof e.trecho === "string" && e.trecho ? e.trecho.slice(0, 200) : null,
  }));
}
/** o que o serviço devolveu, conferido campo a campo (o serviço é nosso, mas a saída vem do documento da pessoa) */
export function lerCompilacao(j: unknown): Compilacao | null {
  if (!j || typeof j !== "object") return null;
  const o = j as Record<string, unknown>;
  if (typeof o.ok !== "boolean") return null;
  const pdf = typeof o.pdf === "string" && /^JVBERi0[A-Za-z0-9+/]*={0,2}$/.test(o.pdf) ? o.pdf : null;   // "%PDF-" em base64
  const motivos = ["tempo", "memoria", "arquivo", "disco", "sinal"] as const;
  return {
    ok: o.ok && !!pdf, pdf: o.ok ? pdf : null, bytes: pdf && o.ok ? Math.floor((pdf.length * 3) / 4) - (pdf.endsWith("==") ? 2 : pdf.endsWith("=") ? 1 : 0) : 0,
    erros: lerErros(o.erros, 20), avisos: lerErros(o.avisos, 10),
    faltou: (Array.isArray(o.faltou) ? o.faltou : []).filter((f): f is string => typeof f === "string").slice(0, 10).map((f) => f.slice(0, 80)),
    estourou: motivos.find((m) => m === o.estourou) ?? null, grande: o.grande === true, log: texto(o.log, 4000), ms: typeof o.ms === "number" && o.ms >= 0 ? Math.round(o.ms) : 0,
  };
}

export async function compilarLatex(p: { tex: string; arquivos?: ArquivoDeTexto[]; imagens?: Imagem[] }, o: { env?: Env; buscar?: typeof fetch; prazoMs?: number } = {}): Promise<{ ok: true; compilacao: Compilacao } | { ok: false; motivo: Falha }> {
  const env = o.env ?? process.env, base = latexUrl(env), token = tokenDoLatex(env);
  if (!base) return { ok: false, motivo: "desligado" };
  if (latexEhExterno(env) && (!token || latexSemHttps(env))) return { ok: false, motivo: "sem_token" };
  try {
    const r = await (o.buscar ?? fetch)(`${base}/compilar`, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(o.prazoMs ?? PRAZO_MS),
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ tex: p.tex, arquivos: p.arquivos ?? [], imagens: p.imagens ?? [] }),
    });
    if (r.status === 429) return { ok: false, motivo: "ocupado" };
    // token errado ou serviço sem isolamento é defeito de configuração, não do documento da pessoa
    if (r.status === 401 || r.status === 403) { anotar("nao_autorizado"); return { ok: false, motivo: "fora_do_ar" }; }
    if (r.status >= 400 && r.status < 500) return { ok: false, motivo: "recusado" };
    if (!r.ok) { anotar(`http_${r.status}`); return { ok: false, motivo: "fora_do_ar" }; }
    const compilacao = lerCompilacao(await r.json());
    if (!compilacao) anotar("resposta_invalida");
    return compilacao ? { ok: true, compilacao } : { ok: false, motivo: "fora_do_ar" };
  } catch (e) {
    const nome = e instanceof Error ? e.name : "";
    anotar(nome === "TimeoutError" || nome === "AbortError" ? "tempo" : nome === "SyntaxError" ? "resposta_invalida" : "rede");
    return { ok: false, motivo: "fora_do_ar" };
  }
}

export const RECADO_DA_FALHA: Record<Falha, string> = {
  desligado: "Esta instalação não compila LaTeX (o serviço não está configurado).",
  sem_token: "O compilador de LaTeX está configurado fora da rede interna sem token ou sem https: não foi chamado.",
  ocupado: "O compilador de LaTeX está ocupado com outros documentos. Tente de novo em instantes.",
  recusado: "O compilador recusou o pedido (documento vazio, grande demais ou arquivo com nome ou tipo não aceito).",
  fora_do_ar: "O compilador de LaTeX não respondeu.",
};
const MOTIVO: Record<Estouro, string> = { tempo: "a compilação passou do tempo permitido e foi interrompida (laço sem fim ou documento pesado demais)", memoria: "a compilação passou da memória permitida e foi interrompida", arquivo: "a compilação tentou gravar um arquivo maior que o permitido", disco: "a compilação gravou mais arquivos do que o permitido e foi interrompida", sinal: "a compilação foi interrompida pelo sistema" };
const umErro = (e: ErroDeLatex): string => `${e.linha ? `linha ${e.linha}${e.arquivo && e.arquivo !== "documento.tex" ? ` de ${e.arquivo}` : ""}: ` : ""}${e.texto}${e.trecho ? ` (em: ${e.trecho})` : ""}`;

/** por que não compilou, em frases: o estouro, o que faltou e cada erro com a linha */
export function motivosDaFalha(c: Compilacao): string[] {
  const linhas: string[] = [];
  if (c.estourou) linhas.push(MOTIVO[c.estourou]);
  if (c.grande) linhas.push("o PDF saiu maior que o teto do serviço");
  for (const f of c.faltou) linhas.push(`o documento pede "${f}", que não existe aqui (pacote que o TeX Live 2022 não tem, ou arquivo que não foi enviado junto)`);
  for (const e of c.erros) if (!c.faltou.some((f) => e.texto.includes(f))) linhas.push(umErro(e));
  if (!linhas.length) linhas.push("o compilador não gerou o PDF e não disse o motivo");
  return linhas;
}
/** tira a cerca de markdown quando o texto vem dentro de um bloco ```latex */
export const semCerca = (c: string): string => { const m = /^\s*```[a-zA-Z0-9_-]*\n([\s\S]*?)\n?```\s*$/.exec(c); return m ? m[1] : c; };
/** é um documento inteiro (tem \documentclass e \begin{document})? O compilador não adivinha o preâmbulo. */
export const ehDocumentoInteiro = (tex: string): boolean => /\\documentclass\b/.test(tex) && /\\begin\{document\}/.test(tex);
/** nome de arquivo para o PDF: só letras, números, traço e sublinhado */
export const nomeDoPdf = (n: unknown): string => `${(typeof n === "string" ? n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\.pdf$/i, "").replace(/[^A-Za-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) : "") || "documento"}.pdf`;
