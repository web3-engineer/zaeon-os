/** AVISOS PARA FORA (webhooks): quando algo acontece (uma resposta termina, uma memória é guardada, um estudo fica pronto),
 *  a Zaeon manda um POST assinado para o endereço que a pessoa cadastrou.
 *  Assinatura HMAC-SHA256 sobre "<momento>.<corpo>", no cabeçalho X-Zaeon-Assinatura: "t=<segundos>,v1=<hex>".
 *  Só endereços públicos http(s) (isSafePublicHttpUrl), sem seguir redirecionamento, com prazo e novas tentativas espaçadas. */
import { createHmac, timingSafeEqual } from "node:crypto";
import { isSafePublicHttpUrl } from "@/lib/scholar/ssrf";

export const TIPOS = ["turno.terminou", "turno.falhou", "memoria.guardada", "estudo.pronto", "tarefa.rodou"] as const;
export type TipoDeAviso = (typeof TIPOS)[number];
export type Aviso = { id: string; tipo: TipoDeAviso; em: string; dados: Record<string, unknown> };
export type Destino = { url: string; segredo: string; /** vazio = todos */ tipos?: readonly TipoDeAviso[]; ativo?: boolean };

export const CABECALHO = "X-Zaeon-Assinatura";
export const TOLERANCIA_S = 300;

export function montarAviso(tipo: TipoDeAviso, dados: Record<string, unknown>, agora: Date = new Date(), id: string = `av_${agora.getTime().toString(36)}${Math.random().toString(36).slice(2, 8)}`): Aviso {
  return { id, tipo, em: agora.toISOString(), dados };
}
export function assinar(corpo: string, segredo: string, segundos: number): string {
  return `t=${segundos},v1=${createHmac("sha256", segredo).update(`${segundos}.${corpo}`).digest("hex")}`;
}
/** para quem recebe: confere a assinatura e recusa aviso velho (repetição) */
export function conferirAssinatura(corpo: string, cabecalho: string | null | undefined, segredo: string, agoraS: number = Math.floor(Date.now() / 1000)): boolean {
  const m = /^t=(\d+),v1=([0-9a-f]{64})$/.exec(cabecalho ?? "");
  if (!m || Math.abs(agoraS - Number(m[1])) > TOLERANCIA_S) return false;
  const a = Buffer.from(m[2], "hex"), b = Buffer.from(assinar(corpo, segredo, Number(m[1])).split("v1=")[1], "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}
export const querEste = (d: Destino, tipo: TipoDeAviso): boolean => d.ativo !== false && (!d.tipos?.length || d.tipos.includes(tipo));
/** espera antes de cada nova tentativa, em ms */
export const ESPERAS = [1_000, 5_000, 30_000] as const;

export type Entrega = { ok: boolean; tentativas: number; status: number | null; motivo?: "endereco_recusado" | "segredo_curto" | "nao_quer" | "falhou" };
type Deps = { fetch?: typeof fetch; esperar?: (ms: number) => Promise<void>; agora?: () => Date; prazoMs?: number };

export async function entregar(d: Destino, aviso: Aviso, deps: Deps = {}): Promise<Entrega> {
  if (!querEste(d, aviso.tipo)) return { ok: false, tentativas: 0, status: null, motivo: "nao_quer" };
  if (!isSafePublicHttpUrl(d.url)) return { ok: false, tentativas: 0, status: null, motivo: "endereco_recusado" };
  if (d.segredo.length < 16) return { ok: false, tentativas: 0, status: null, motivo: "segredo_curto" };
  const f = deps.fetch ?? fetch, esperar = deps.esperar ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const corpo = JSON.stringify(aviso);
  let status: number | null = null;
  for (let i = 0; i <= ESPERAS.length; i++) {
    if (i) await esperar(ESPERAS[i - 1]);
    const s = Math.floor((deps.agora?.() ?? new Date()).getTime() / 1000);
    try {
      const r = await f(d.url, { method: "POST", redirect: "manual", signal: AbortSignal.timeout(deps.prazoMs ?? 8_000), headers: { "Content-Type": "application/json", [CABECALHO]: assinar(corpo, d.segredo, s), "X-Zaeon-Aviso": aviso.id }, body: corpo });
      status = r.status;
      if (r.status >= 200 && r.status < 300) return { ok: true, tentativas: i + 1, status };
      // erro de quem recebe (4xx, fora 408 e 429) não melhora tentando de novo
      if (r.status >= 400 && r.status < 500 && r.status !== 408 && r.status !== 429) return { ok: false, tentativas: i + 1, status, motivo: "falhou" };
    } catch { status = null; }
  }
  return { ok: false, tentativas: ESPERAS.length + 1, status, motivo: "falhou" };
}
