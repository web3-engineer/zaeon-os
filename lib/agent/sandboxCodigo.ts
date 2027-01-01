/**
 * lib/agent/sandboxCodigo.ts — O CLIENTE DO SANDBOX DE CÓDIGO (services/sandbox-codigo).
 * O web não roda código de ninguém: manda o texto para o contêiner do sandbox, que não tem rede de saída nem
 * credencial, e recebe a saída. O endereço vem só de `SANDBOX_URL` (configuração do operador, nunca do pedido).
 * Fora da rede interna do compose o token é obrigatório, e sem ele o cliente nem tenta.
 */
type Env = Record<string, string | undefined>;
export type Figura = { nome: string; base64: string };
export type Rodada = { ok: boolean; codigoDeSaida: number; saida: string; erro: string; cortado: boolean; estourou: "tempo" | "memoria" | "arquivo" | "sinal" | null; ms: number; figuras: Figura[]; arquivos: { nome: string; bytes: number }[] };
export type Falha = "desligado" | "sem_token" | "ocupado" | "recusado" | "fora_do_ar";
export type ArquivoDeEntrada = { nome: string; texto: string };

export const MAX_CODIGO = 100_000, MAX_ENTRADA = 400_000, MAX_SAIDA_NO_RELATORIO = 6_000, PRAZO_MS = 55_000;
export const sandboxUrl = (env: Env = process.env): string | null => env.SANDBOX_URL?.trim().replace(/\/+$/, "") || null;
export const tokenDoSandbox = (env: Env = process.env): string | null => env.SANDBOX_TOKEN?.trim() || null;
/** nome de serviço do compose não tem ponto; qualquer domínio, IP público ou https atravessa rede que não é nossa */
export function sandboxEhExterno(env: Env = process.env): boolean {
  const u = sandboxUrl(env); if (!u) return false;
  let h: URL; try { h = new URL(u); } catch { return true; }
  const host = h.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (host === "localhost" || host === "::1" || /^127\./.test(host)) return false;
  return h.protocol === "https:" || host.includes(".") || host.includes(":");
}
/** a agente pode rodar código? Só com o endereço configurado e, fora da rede interna, com o token. */
export const sandboxLigado = (env: Env = process.env): boolean => !!sandboxUrl(env) && (!sandboxEhExterno(env) || !!tokenDoSandbox(env));

export async function sandboxVivo(env: Env = process.env, buscar: typeof fetch = fetch, prazoMs = 600): Promise<boolean> {
  const base = sandboxUrl(env); if (!base) return false;
  try { return (await buscar(`${base}/health`, { signal: AbortSignal.timeout(prazoMs) })).ok; } catch { return false; }
}

const texto = (v: unknown, max: number): string => (typeof v === "string" ? v.slice(0, max) : "");
/** o que o serviço devolveu, conferido campo a campo (o serviço é nosso, mas a saída é do código da pessoa) */
export function lerRodada(j: unknown): Rodada | null {
  if (!j || typeof j !== "object") return null;
  const o = j as Record<string, unknown>;
  if (typeof o.ok !== "boolean" || typeof o.saida !== "string" || typeof o.erro !== "string") return null;
  const motivos = ["tempo", "memoria", "arquivo", "sinal"] as const;
  return {
    ok: o.ok, codigoDeSaida: typeof o.codigoDeSaida === "number" ? o.codigoDeSaida : o.ok ? 0 : 1, saida: texto(o.saida, 20_000), erro: texto(o.erro, 20_000), cortado: o.cortado === true,
    estourou: motivos.find((m) => m === o.estourou) ?? null, ms: typeof o.ms === "number" && o.ms >= 0 ? Math.round(o.ms) : 0,
    figuras: (Array.isArray(o.figuras) ? o.figuras : []).filter((f): f is Figura => !!f && typeof f.nome === "string" && typeof f.base64 === "string" && /^[A-Za-z0-9+/=]+$/.test(f.base64)).slice(0, 4).map((f) => ({ nome: f.nome.slice(0, 80), base64: f.base64 })),
    arquivos: (Array.isArray(o.arquivos) ? o.arquivos : []).filter((a): a is { nome: string; bytes: number } => !!a && typeof a.nome === "string" && typeof a.bytes === "number").slice(0, 20).map((a) => ({ nome: a.nome.slice(0, 80), bytes: a.bytes })),
  };
}

export async function rodarNoSandbox(p: { codigo: string; entrada?: string; arquivos?: ArquivoDeEntrada[] }, o: { env?: Env; buscar?: typeof fetch; prazoMs?: number } = {}): Promise<{ ok: true; rodada: Rodada } | { ok: false; motivo: Falha }> {
  const env = o.env ?? process.env, base = sandboxUrl(env), token = tokenDoSandbox(env);
  if (!base) return { ok: false, motivo: "desligado" };
  if (sandboxEhExterno(env) && !token) return { ok: false, motivo: "sem_token" };
  try {
    const r = await (o.buscar ?? fetch)(`${base}/rodar`, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(o.prazoMs ?? PRAZO_MS),
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ codigo: p.codigo, entrada: p.entrada ?? "", arquivos: p.arquivos ?? [] }),
    });
    if (r.status === 429) return { ok: false, motivo: "ocupado" };
    if (r.status >= 400 && r.status < 500) return { ok: false, motivo: "recusado" };
    const rodada = r.ok ? lerRodada(await r.json()) : null;
    return rodada ? { ok: true, rodada } : { ok: false, motivo: "fora_do_ar" };
  } catch { return { ok: false, motivo: "fora_do_ar" }; }
}

const MOTIVO: Record<NonNullable<Rodada["estourou"]>, string> = { tempo: "passou do tempo permitido e foi interrompido", memoria: "passou da memória permitida e foi interrompido", arquivo: "tentou gravar um arquivo maior que o permitido", sinal: "foi interrompido pelo sistema" };
export const RECADO_DA_FALHA: Record<Falha, string> = {
  desligado: "O ambiente de rodar código não está ligado nesta instalação.", sem_token: "O ambiente de rodar código está sem a credencial do serviço.",
  ocupado: "O ambiente de rodar código está ocupado com outra rodada. Tente de novo em instantes.", recusado: "O ambiente de rodar código recusou o pedido (código vazio ou grande demais).",
  fora_do_ar: "O ambiente de rodar código não respondeu.",
};
const fim = (t: string, max: number) => (t.length > max ? `[…começo cortado…]\n${t.slice(-max)}` : t);
/** o que a agente lê da rodada: o que saiu, o que deu errado e o que ficou de fora. Nada além do que o código imprimiu. */
export function relatorioDaRodada(r: Rodada): string {
  const linhas = [r.ok ? `O código rodou até o fim em ${r.ms} ms.` : r.estourou ? `O código ${MOTIVO[r.estourou]} (${r.ms} ms).` : `O código terminou com erro (saída ${r.codigoDeSaida}, ${r.ms} ms).`];
  linhas.push(r.saida.trim() ? `SAÍDA:\n${fim(r.saida.trimEnd(), MAX_SAIDA_NO_RELATORIO)}` : "SAÍDA: (nada foi impresso)");
  if (r.erro.trim()) linhas.push(`ERRO:\n${fim(r.erro.trimEnd(), 2_500)}`);
  if (r.cortado) linhas.push("A saída era maior que o limite e foi cortada.");
  if (r.figuras.length) linhas.push(`Figuras geradas: ${r.figuras.map((f) => f.nome).join(", ")}. Só as PNG entram, sozinhas, no fim da resposta.`);
  if (r.arquivos.length) linhas.push(`Outros arquivos gravados (apagados no fim da rodada): ${r.arquivos.map((a) => `${a.nome} (${a.bytes} bytes)`).join(", ")}.`);
  return linhas.join("\n\n");
}
