/**
 * lib/mensagens/anexosServidor.ts — #991 PR 2 (item 13): onde fica o PDF mandado numa conversa (SERVER).
 *
 * Antes o PDF ia para a base de estudo de QUEM MANDOU (/api/rag/minha-base): na conversa só chegava o texto
 * "📎 arquivo.pdf", sem link — quem recebia não tinha como abrir. Agora o arquivo fica no próprio banco (GridFS, balde
 * `mensagem_anexos`), preso à conversa: só quem lê a conversa abre (rota /api/canal/[id]/anexo/[aid]).
 * A conversa com um agente continua mandando para a base (é lá que o agente lê).
 */
import type { AnexoWire } from "@/lib/canal/wire";

export const BALDE_ANEXOS = "mensagem_anexos";

type Meta = { canalId: string; autorId: string; nome: string; paginas: number | null; tipo: "application/pdf" };
type ArquivoGuardado = { _id: { toHexString(): string }; length: number; metadata?: Partial<Meta> };

async function balde() {
  const [{ clientPromise }, { GridFSBucket }] = await Promise.all([import("@/src/lib/db"), import("mongodb")]);
  return new GridFSBucket((await clientPromise).db(), { bucketName: BALDE_ANEXOS });
}

const paraWire = (f: ArquivoGuardado): AnexoWire => ({ id: f._id.toHexString(), nome: f.metadata?.nome ?? "arquivo.pdf", bytes: f.length, paginas: f.metadata?.paginas ?? null });

/** guarda o PDF; devolve como ele vai na mensagem */
export async function guardarAnexo(bytes: Uint8Array, meta: Omit<Meta, "tipo">): Promise<AnexoWire> {
  const b = await balde();
  const up = b.openUploadStream(meta.nome, { metadata: { ...meta, tipo: "application/pdf" } });
  await new Promise<void>((ok, falhou) => { up.once("finish", () => ok()); up.once("error", falhou); up.end(Buffer.from(bytes)); });
  return { id: up.id.toString(), nome: meta.nome, bytes: bytes.byteLength, paginas: meta.paginas };
}

/** os anexos que ESTA pessoa subiu NESTA conversa, na ordem pedida (id de outra conversa ou de outra pessoa é ignorado) */
export async function meusAnexos(ids: readonly string[], canalId: string, autorId: string): Promise<AnexoWire[]> {
  if (!ids.length) return [];
  const [b, { ObjectId }] = await Promise.all([balde(), import("mongodb")]);
  const achados = (await b.find({ _id: { $in: ids.map((i) => new ObjectId(i)) }, "metadata.canalId": canalId, "metadata.autorId": autorId }).toArray()) as unknown as ArquivoGuardado[];
  const porId = new Map(achados.map((f) => [f._id.toHexString(), f]));
  return ids.flatMap((i) => (porId.has(i) ? [paraWire(porId.get(i)!)] : []));
}

/** o arquivo para abrir (só desta conversa) — null se não existe */
export async function abrirAnexo(id: string, canalId: string): Promise<{ info: AnexoWire; corpo: ReadableStream<Uint8Array> } | null> {
  const [b, { ObjectId }, { Readable }] = await Promise.all([balde(), import("mongodb"), import("node:stream")]);
  const [f] = (await b.find({ _id: new ObjectId(id), "metadata.canalId": canalId }).limit(1).toArray()) as unknown as ArquivoGuardado[];
  if (!f) return null;
  const corpo = Readable.toWeb(b.openDownloadStream(f._id as never)) as unknown as ReadableStream<Uint8Array>;
  return { info: paraWire(f), corpo };
}

/** o nome que o navegador usa ao baixar (sem barra, aspas nem controle; termina em .pdf) */
export function nomeSeguro(nome: string): string {
  const limpo = nome.replace(/[\u0000-\u001f\u007f"\\/]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 120) || "arquivo";
  return /\.pdf$/i.test(limpo) ? limpo : `${limpo}.pdf`;
}

/** Content-Disposition com o nome em UTF-8 (acentos) e um nome ASCII de reserva */
export function disposicao(nome: string, baixar: boolean): string {
  const n = nomeSeguro(nome);
  const ascii = n.normalize("NFD").replace(/[^\x20-\x7e]/g, "").replace(/[%;]/g, "") || "arquivo.pdf";
  return `${baixar ? "attachment" : "inline"}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(n)}`;
}
