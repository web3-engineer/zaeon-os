/**
 * lib/agent/arquivosDoCodigo-server.ts — GUARDAR E ENTREGAR OS ARQUIVOS DO SANDBOX (SERVIDOR).
 * Irmão de figurasDoCodigo-server, para o que se BAIXA (planilha, Word, CSV, PDF). Mesmo desenho: o identificador
 * carrega a marca do dono (HMAC com o segredo do servidor), a rota só entrega a quem gerou, sem banco.
 * O conteúdo é conferido pelos bytes antes de guardar: o nome que o código deu ao arquivo não basta.
 */
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { readStudioFile, writeStudioFile } from "@/lib/studio/storage";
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

type Gravar = (id: string, ext: string, dados: Buffer) => Promise<unknown>;
/** guarda os arquivos válidos do turno e devolve as referências que vão para a resposta; falha de disco não derruba o turno */
export async function guardarArquivos(userId: string | undefined, arquivos: readonly { nome: string; base64: string }[], o: { env?: Env; gravar?: Gravar } = {}): Promise<RefDeArquivo[]> {
  const marca = userId ? marcaDoDonoDoArquivo(userId, o.env ?? process.env) : null;
  if (!marca) return [];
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
