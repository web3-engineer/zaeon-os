/**
 * lib/agent/figurasDoCodigo-server.ts — GUARDAR E ENTREGAR AS FIGURAS DO SANDBOX (SERVIDOR).
 * Cada figura vira um arquivo no volume do Studio (.studio, dividido entre web e worker). O identificador carrega
 * uma marca do dono (HMAC do id da pessoa com o segredo do servidor) e um sorteio: a rota só entrega quando a
 * marca bate com a sessão de quem pede, sem consultar banco. Só PNG de verdade entra (conferido pelos bytes).
 */
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { readStudioFile, writeStudioFile } from "@/lib/studio/storage";
import { ID_DE_FIGURA, MAX_FIGURAS_POR_TURNO, type RefDeFigura } from "@/lib/chat/figuraDoCodigo";

type Env = Record<string, string | undefined>;
export const MAX_BYTES_DA_FIGURA = 1_500_000;
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
export const ehPng = (b: Buffer): boolean => b.length > 24 && b.subarray(0, 8).equals(PNG);
const segredo = (env: Env): string | null => env.NEXTAUTH_SECRET?.trim() || null;
/** a marca do dono dentro do identificador; sem segredo no servidor não há marca (e nada é guardado) */
export function marcaDoDono(userId: string, env: Env = process.env): string | null {
  const s = segredo(env);
  return s && userId ? createHmac("sha256", s).update(`figura-do-codigo:${userId}`).digest("hex").slice(0, 20) : null;
}
export function figuraEhDe(id: string, userId: string, env: Env = process.env): boolean {
  const m = marcaDoDono(userId, env);
  if (!m || !ID_DE_FIGURA.test(id)) return false;
  return timingSafeEqual(Buffer.from(id.slice(2, 22)), Buffer.from(m));
}

type Gravar = (id: string, ext: string, dados: Buffer) => Promise<unknown>;
/** guarda as figuras válidas do turno e devolve as referências que vão para a resposta; falha de disco não derruba o turno */
export async function guardarFiguras(userId: string | undefined, figuras: readonly { nome: string; base64: string }[], o: { env?: Env; gravar?: Gravar } = {}): Promise<RefDeFigura[]> {
  const marca = userId ? marcaDoDono(userId, o.env ?? process.env) : null;
  if (!marca) return [];
  if (!o.gravar) void import("@/lib/agent/arquivosDoCodigo-server").then((m) => m.limparGerados()).catch(() => undefined); // figura velha sai junto (30 dias)
  const refs: RefDeFigura[] = [];
  for (const f of figuras.slice(0, MAX_FIGURAS_POR_TURNO)) {
    const bytes = Buffer.from(f.base64, "base64");
    if (bytes.length > MAX_BYTES_DA_FIGURA || !ehPng(bytes)) continue;
    const id = `fg${marca}_${randomBytes(12).toString("hex")}`;
    try { await (o.gravar ?? writeStudioFile)(id, "png", bytes); refs.push({ id, nome: f.nome }); } catch { /* sem disco: o turno segue sem a figura */ }
  }
  return refs;
}
export async function lerFigura(id: string, userId: string, o: { env?: Env; ler?: (id: string, ext: string) => Promise<Buffer> } = {}): Promise<Buffer | null> {
  if (!figuraEhDe(id, userId, o.env ?? process.env)) return null;
  try { const b = await (o.ler ?? readStudioFile)(id, "png"); return ehPng(b) ? b : null; } catch { return null; }
}
