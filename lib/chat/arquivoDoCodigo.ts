/**
 * lib/chat/arquivoDoCodigo.ts — O ARQUIVO QUE O CÓDIGO DA AGENTE GRAVOU, NA CONVERSA (PURO).
 * Planilha, documento do Word, CSV, PDF: o sandbox devolve o arquivo; o servidor guarda e põe no fim da resposta
 * um bloco ```arquivo-codigo com o identificador e o nome. O chat troca o bloco por um botão de baixar, que busca
 * em /api/ai/arquivo/<id> (só o dono abre). O bloco é sempre do CÓDIGO: um que o modelo escreva é retirado antes.
 */
export type RefDeArquivo = { id: string; nome: string };
export const LANG_DO_ARQUIVO = "arquivo-codigo", MAX_ARQUIVOS_POR_TURNO = 4;
/** o que pode ser entregue para baixar, e como o navegador deve tratar cada um (sempre como anexo, nunca como página) */
export const TIPO_DO_ARQUIVO: Record<string, string> = {
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation", pdf: "application/pdf",
  csv: "text/csv; charset=utf-8", txt: "text/plain; charset=utf-8", json: "application/json; charset=utf-8", md: "text/markdown; charset=utf-8", tex: "text/plain; charset=utf-8",
};
export const EXTENSOES = Object.keys(TIPO_DO_ARQUIVO);
/** aq + 20 hex do dono + _ + 24 hex do sorteio + _ + extensão (lib/agent/arquivosDoCodigo-server) */
export const ID_DE_ARQUIVO = new RegExp(`^aq[0-9a-f]{20}_[0-9a-f]{24}_(?:${EXTENSOES.join("|")})$`);
export const extensaoDoId = (id: string): string | null => (ID_DE_ARQUIVO.test(id) ? id.slice(id.lastIndexOf("_") + 1) : null);
export const extensaoDoNome = (nome: string): string | null => { const e = /\.([A-Za-z0-9]{1,5})$/.exec(nome)?.[1]?.toLowerCase(); return e && e in TIPO_DO_ARQUIVO ? e : null; };
const nomeLimpo = (n: unknown, id: string): string => (typeof n === "string" ? n.replace(/[^\w .-]/g, "").trim().slice(0, 80) : "") || `arquivo.${extensaoDoId(id) ?? "txt"}`;

export const blocoDoArquivo = (r: RefDeArquivo): string => "```" + LANG_DO_ARQUIVO + "\n" + JSON.stringify({ id: r.id, nome: nomeLimpo(r.nome, r.id) }) + "\n```";
export function arquivoDoBlocoDeCodigo(lang: string | undefined, conteudo: string): RefDeArquivo | null {
  if ((lang ?? "").toLowerCase() !== LANG_DO_ARQUIVO) return null;
  try { const j = JSON.parse(conteudo) as { id?: unknown; nome?: unknown }; return typeof j?.id === "string" && ID_DE_ARQUIVO.test(j.id) ? { id: j.id, nome: nomeLimpo(j.nome, j.id) } : null; } catch { return null; }
}
export const enderecoDoArquivo = (id: string): string => `/api/ai/arquivo/${id}`;

const BLOCO_DO_MODELO = /```arquivo-codigo[\s\S]*?(?:```|$)/g;
const semBloco = (t: string) => t.replace(BLOCO_DO_MODELO, "").replace(/\n{3,}/g, "\n\n").trim();
/** tira qualquer bloco de arquivo que esteja no texto e põe, no fim do núcleo, os dos arquivos guardados neste turno */
export function anexarArquivos<T extends { nucleo?: string; desenvolvimento?: string }>(a: T, arquivos: readonly RefDeArquivo[]): T {
  const limpo = { ...a, nucleo: semBloco(a.nucleo ?? ""), ...(a.desenvolvimento !== undefined ? { desenvolvimento: semBloco(a.desenvolvimento) } : {}) } as T;
  const blocos = arquivos.filter((f) => ID_DE_ARQUIVO.test(f.id)).slice(0, MAX_ARQUIVOS_POR_TURNO).map(blocoDoArquivo);
  return blocos.length ? { ...limpo, nucleo: [limpo.nucleo, ...blocos].filter(Boolean).join("\n\n") } : limpo;
}
