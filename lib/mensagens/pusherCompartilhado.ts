/**
 * lib/mensagens/pusherCompartilhado.ts — UMA conexão do Pusher para as Mensagens (#988).
 *
 * Antes cada conversa aberta criava a sua conexão e, ao trocar de conversa, desligava a anterior ainda conectando — o
 * console mostrava "WebSocket is already in CLOSING or CLOSED state" a cada troca. Agora a conexão fica e só os canais
 * entram e saem (cada canal conta quantos estão usando, e só sai quando ninguém usa).
 * Também diz se a conexão caiu (o aviso "Sem conexão" da conversa).
 */
import PusherClient from "pusher-js";

let cliente: PusherClient | null = null;
const usos = new Map<string, number>();

/** a conexão (criada na primeira vez); sem as chaves do Pusher, null (a tela fica no intervalo de sempre) */
export function pusherCompartilhado(): PusherClient | null {
  const key = process.env.NEXT_PUBLIC_PUSHER_KEY, cluster = process.env.NEXT_PUBLIC_PUSHER_CLUSTER;
  if (!key || !cluster) return null;
  if (!cliente) cliente = new PusherClient(key, { cluster, channelAuthorization: { endpoint: "/api/canal/pusher-auth", transport: "ajax" } });
  return cliente;
}

type Ouvinte = [evento: string, fn: (d: any) => void];

/** entra no canal com os ouvintes; devolve a função que sai (tira os ouvintes e, se ninguém mais usa, sai do canal) */
export function assinar(canal: string, ouvintes: Ouvinte[]): () => void {
  const p = pusherCompartilhado();
  if (!p) return () => undefined;
  const ch = p.subscribe(canal);
  usos.set(canal, (usos.get(canal) ?? 0) + 1);
  for (const [ev, fn] of ouvintes) ch.bind(ev, fn);
  let saiu = false;
  return () => {
    if (saiu) return;
    saiu = true;
    for (const [ev, fn] of ouvintes) { try { (ch as { unbind?: (e: string, f: unknown) => void }).unbind?.(ev, fn); } catch { /* ignore */ } }
    const n = (usos.get(canal) ?? 1) - 1;
    if (n > 0) { usos.set(canal, n); return; }
    usos.delete(canal);
    try { p.unsubscribe(canal); } catch { /* ignore */ }
  };
}

/** os estados do Pusher que querem dizer "caiu" (o "connecting" do começo não conta) */
const CAIU = new Set(["unavailable", "failed", "disconnected"]);

/** avisa quando a conexão do Pusher cai (true) ou volta (false); sem Pusher, nunca avisa */
export function aoMudarConexao(fn: (caiu: boolean) => void): () => void {
  const conn = (pusherCompartilhado() as { connection?: { bind?: (e: string, f: (s: { current: string }) => void) => void; unbind?: (e: string, f: unknown) => void } } | null)?.connection;
  if (!conn?.bind) return () => undefined;
  const f = (s: { current: string }) => { if (s?.current === "connected") fn(false); else if (CAIU.has(s?.current)) fn(true); };
  conn.bind("state_change", f);
  return () => { try { conn.unbind?.("state_change", f); } catch { /* ignore */ } };
}

/** só para os testes: esquece a conexão */
export function _zerarPusherCompartilhado(): void { cliente = null; usos.clear(); }
