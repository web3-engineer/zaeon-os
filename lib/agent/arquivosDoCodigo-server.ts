/**
 * lib/agent/arquivosDoCodigo-server.ts — GUARDAR E ENTREGAR OS ARQUIVOS DO SANDBOX (SERVIDOR).
 * Irmão de figurasDoCodigo-server, para o que se BAIXA (planilha, Word, CSV, PDF). Mesmo desenho: o identificador
 * carrega a marca do dono (HMAC com o segredo do servidor), a rota só entrega a quem gerou, sem banco.
 * O conteúdo é conferido pelos bytes antes de guardar: o nome que o código deu ao arquivo não basta.
 */
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { readStudioFile, studioDir, writeStudioFile } from "@/lib/studio/storage";
import { ID_DE_ARQUIVO, MAX_ARQUIVOS_POR_TURNO, extensaoDoId, extensaoDoNome, type RefDeArquivo } from "@/lib/chat/arquivoDoCodigo";

type Env = Record<string, string | undefined>;
export const MAX_BYTES_DO_ARQUIVO = 2_000_000;
const ZIP = Buffer.from([0x50, 0x4b, 0x03, 0x04]), PDF = Buffer.from("%PDF-");
/** os bytes são do tipo que a extensão diz? Office novo é um zip; PDF tem cabeçalho; o resto é texto sem byte nulo */
export function bytesConferem(ext: string, b: Buffer): boolean {
  if (!b.length || b.length > MAX_BYTES_DO_ARQUIVO) return false;
  if (ext === "xlsx" || ext === "docx" || ext === "pptx") return b.subarray(0, 4).equals(ZIP);
  if (ext === "pdf") return b.subarray(0, 5).equals(PDF);
  return !b.includes(0) && !Buffer.from(b.toString("utf8"), "utf8").compare(b);
}
const segredo = (env: Env): string | null => env.NEXTAUTH_SECRET?.trim() || null;
export function marcaDoDonoDoArquivo(userId: string, env: Env = process.env): string | null {
  const s = segredo(env);
  return s && userId ? createHmac("sha256", s).update(`arquivo-do-codigo:${userId}`).digest("hex").slice(0, 20) : null;
}
/** o caderno de cada pessoa no sandbox: um nome que o sandbox não consegue ligar a ninguém */
export function sessaoDoSandbox(userId: string | undefined, env: Env = process.env): string | null {
  const s = segredo(env);
  return s && userId ? createHmac("sha256", s).update(`sessao-do-sandbox:${userId}`).digest("hex").slice(0, 32) : null;
}
export function arquivoEhDe(id: string, userId: string, env: Env = process.env): boolean {
  const m = marcaDoDonoDoArquivo(userId, env);
  if (!m || !ID_DE_ARQUIVO.test(id)) return false;
  return timingSafeEqual(Buffer.from(id.slice(2, 22)), Buffer.from(m));
}

/** quanto tempo o que o código gerou (arquivo e figura) fica guardado, e o teto de tudo somado */
export const DIAS_GUARDADO = 30, MAX_BYTES_GUARDADOS = 2_000_000_000;
const DO_CODIGO = /^(?:aq|fg)[0-9a-f]{20}_[0-9a-f]{24}(?:_[a-z0-9]{1,5})?\.[a-z0-9]{1,5}$/;
let ultimaLimpeza = 0;
/**
 * apaga o que o código gerou há mais de DIAS_GUARDADO e, se ainda passar do teto, o mais antigo primeiro.
 * Só toca arquivo com nome de figura ou de arquivo do código: o resto do Studio (podcast, imagem) não é daqui.
 */
export async function limparGerados(o: { dir?: string; agora?: number; dias?: number; maxBytes?: number } = {}): Promise<number> {
  const dir = o.dir ?? studioDir(), agora = o.agora ?? Date.now(), limite = agora - (o.dias ?? DIAS_GUARDADO) * 86_400_000;
  let nomes: string[]; try { nomes = await fs.readdir(dir); } catch { return 0; }
  const vivos: { c: string; t: number; b: number }[] = []; let apagados = 0;
  for (const n of nomes.filter((x) => DO_CODIGO.test(x))) {
    const c = path.join(dir, n);
    try { const st = await fs.lstat(c); if (!st.isFile()) continue; if (st.mtimeMs < limite) { await fs.unlink(c); apagados++; } else vivos.push({ c, t: st.mtimeMs, b: st.size }); } catch { /* sumiu no meio: tudo bem */ }
  }
  let total = vivos.reduce((s, v) => s + v.b, 0);
  for (const v of vivos.sort((a, b) => a.t - b.t)) { if (total <= (o.maxBytes ?? MAX_BYTES_GUARDADOS)) break; try { await fs.unlink(v.c); apagados++; total -= v.b; } catch { /* idem */ } }
  return apagados;
}
/** no máximo uma limpeza por hora por processo, sem segurar o turno */
function limparDeVezEmQuando(): void {
  if (Date.now() - ultimaLimpeza < 3_600_000) return;
  ultimaLimpeza = Date.now();
  void limparGerados().catch(() => undefined);
}

type Gravar = (id: string, ext: string, dados: Buffer) => Promise<unknown>;
/** guarda os arquivos válidos do turno e devolve as referências que vão para a resposta; falha de disco não derruba o turno */
export async function guardarArquivos(userId: string | undefined, arquivos: readonly { nome: string; base64: string }[], o: { env?: Env; gravar?: Gravar } = {}): Promise<RefDeArquivo[]> {
  const marca = userId ? marcaDoDonoDoArquivo(userId, o.env ?? process.env) : null;
  if (!marca) return [];
  if (!o.gravar) limparDeVezEmQuando();
  const refs: RefDeArquivo[] = [];
  for (const f of arquivos.slice(0, 16)) {
    if (refs.length >= MAX_ARQUIVOS_POR_TURNO) break;
    const ext = extensaoDoNome(f.nome), bytes = Buffer.from(f.base64, "base64");
    if (!ext || !bytesConferem(ext, bytes)) continue;
    const id = `aq${marca}_${randomBytes(12).toString("hex")}_${ext}`;
    try { await (o.gravar ?? writeStudioFile)(id, ext, bytes); refs.push({ id, nome: f.nome }); } catch { /* sem disco: o turno segue sem o arquivo */ }
  }
  return refs;
}
export async function lerArquivo(id: string, userId: string, o: { env?: Env; ler?: (id: string, ext: string) => Promise<Buffer> } = {}): Promise<{ bytes: Buffer; ext: string } | null> {
  const ext = extensaoDoId(id);
  if (!ext || !arquivoEhDe(id, userId, o.env ?? process.env)) return null;
  try { const bytes = await (o.ler ?? readStudioFile)(id, ext); return bytesConferem(ext, bytes) ? { bytes, ext } : null; } catch { return null; }
}
