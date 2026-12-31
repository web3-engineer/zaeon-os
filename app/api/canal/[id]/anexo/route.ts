/**
 * POST /api/canal/[id]/anexo (multipart: arquivo) — #991 PR 2 (item 13): subir um PDF para mandar nesta conversa.
 * #998 PR 2 (item 9): ou uma foto (JPG, PNG, WebP ou GIF; com `largura` e `altura`), até 10 MB — a tela já manda reduzida.
 * O tipo vem dos primeiros bytes, nunca do nome. PDF de verdade (começa com %PDF), até 20 MB. Devolve { anexo: { id, nome, bytes, paginas } }; a mensagem leva os ids
 * (POST /mensagem { anexos }) e o servidor confere que são desta conversa e de quem manda.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { prisma, sessaoUsuario, exigirFlag, isObjectId } from "@/lib/canal/server";
import { podeEscrever } from "@/lib/canal/gate";
import { jsonSemCache } from "@/lib/mensagens/acoesServidor";
import { ANEXO_MAX_BYTES, FOTO_MAX_BYTES, contarPaginasPdf, ehPdf, medidaDaFoto, miniDaFoto, tipoDaFoto } from "@/lib/mensagens/extras";
import { guardarAnexo, nomeSeguro } from "@/lib/mensagens/anexosServidor";
import { mesmaOrigem } from "@/lib/estudo/rota";

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const off = exigirFlag(); if (off) return off;
  if (!mesmaOrigem(req)) return jsonSemCache({ error: "Forbidden" }, 403);
  const u = await sessaoUsuario();
  if (!u) return jsonSemCache({ error: "Unauthorized" }, 401);
  if (!isObjectId(params.id)) return jsonSemCache({ error: "Not found" }, 404);
  const canal = await prisma.canal.findUnique({ where: { id: params.id } });
  if (!canal) return jsonSemCache({ error: "Not found" }, 404);
  if (!podeEscrever(canal, u.id)) return jsonSemCache({ error: "Forbidden" }, 403);
  // o tamanho que o navegador diz vem antes de ler o corpo (não lê 200 MB para depois recusar)
  const declarado = Number(req.headers.get("content-length") || 0);
  if (declarado > ANEXO_MAX_BYTES + 64 * 1024) return jsonSemCache({ error: "O arquivo pode ter até 20 MB." }, 413);
  const form = await req.formData().catch(() => null);
  const arq = form?.get("arquivo");
  if (!arq || typeof arq === "string") return jsonSemCache({ error: "Escolha um PDF ou uma foto." }, 400);
  if (arq.size > ANEXO_MAX_BYTES) return jsonSemCache({ error: "O arquivo pode ter até 20 MB." }, 413);
  const bytes = new Uint8Array(await arq.arrayBuffer());
  const foto = tipoDaFoto(bytes);
  if (foto) {
    if (bytes.byteLength > FOTO_MAX_BYTES) return jsonSemCache({ error: "A foto pode ter até 10 MB." }, 413);
    const [largura, altura] = [medidaDaFoto(form?.get("largura")), medidaDaFoto(form?.get("altura"))], mini = miniDaFoto(form?.get("mini"));
    const anexo = await guardarAnexo(bytes, { canalId: canal.id, autorId: u.id, nome: nomeSeguro(arq.name || "foto", foto), paginas: null, tipo: foto, ...(largura && altura ? { largura, altura } : {}), ...(mini ? { mini } : {}) });
    return jsonSemCache({ anexo }, 201);
  }
  if (!ehPdf(bytes)) return jsonSemCache({ error: "Só dá para mandar PDF ou foto (JPG, PNG, WebP ou GIF)." }, 415);
  const anexo = await guardarAnexo(bytes, { canalId: canal.id, autorId: u.id, nome: nomeSeguro(arq.name || "arquivo.pdf"), paginas: contarPaginasPdf(bytes) });
  return jsonSemCache({ anexo }, 201);
}
