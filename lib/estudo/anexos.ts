/**
 * Anexos do estudo — PDF e imagem que a pessoa sobe pelo "Seu espaço" do Conselho. Os bytes vão para o disco
 * persistente (o mesmo do Studio); o estudo guarda um arquivo de texto com UMA linha apontando para eles
 * (`[nome](/api/estudo/<id>/anexos/<arq>)`, ou `![nome](…)` se for imagem) e a `chave` `anexo:<arq>`.
 * Tudo aqui é puro (sem disco, sem banco): o tipo é conferido pelos primeiros bytes, nunca pelo que o navegador diz.
 */
import { extDaAssinatura } from "@/lib/estudos/curadoria";

export const MAX_BYTES_ANEXO_IMAGEM = 4 * 1024 * 1024, MAX_BYTES_ANEXO_PDF = 10 * 1024 * 1024;
export const MIME_ANEXO: Record<string, string> = { pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", gif: "image/gif", webp: "image/webp", avif: "image/avif" };
/** o nome do arquivo no disco: `eanx_<32 hex>.<ext>` */
export const ARQ_ANEXO_RE = /^eanx_[a-f0-9]{32}\.(pdf|png|jpg|gif|webp|avif)$/;
export const EXT_BINARIA = new Set(["pdf", "png", "jpg", "jpeg", "gif", "webp", "avif"]);

/** a extensão REAL (pela assinatura), ou null: SVG e HTML nunca passam (podem carregar script) */
export function extDoAnexo(b: Uint8Array): string | null {
  if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46 && b[4] === 0x2d) return "pdf"; // %PDF-
  return extDaAssinatura(b);
}
export const ehImagem = (ext: string) => ext !== "pdf";
export const tetoDoAnexo = (ext: string) => (ext === "pdf" ? MAX_BYTES_ANEXO_PDF : MAX_BYTES_ANEXO_IMAGEM);
export const urlDoAnexo = (estudoId: string, arq: string) => `/api/estudo/${estudoId}/anexos/${arq}`;
export const chaveDoAnexo = (arq: string) => `anexo:${arq}`;

/** o nome que a pessoa vê: sem caminho, sem colchetes/quebras (vai dentro de um link markdown), até 120 letras */
export function nomeDoAnexo(cru: string, ext: string): string {
  const n = String(cru ?? "").split(/[\\/]/).pop()!.replace(/[\[\]()\n\r]/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);
  return n || `anexo.${ext}`;
}
/** a linha que o arquivo do estudo guarda */
export const conteudoDoAnexo = (estudoId: string, arq: string, nome: string) =>
  `${ehImagem(arq.slice(arq.lastIndexOf(".") + 1)) ? "!" : ""}[${nome}](${urlDoAnexo(estudoId, arq)})\n`;

/** o arquivo do estudo é um anexo? (uma linha só, apontando para a rota de anexos) */
export function anexoDoConteudo(conteudo: string): { url: string; arq: string; nome: string; imagem: boolean } | null {
  const m = /^\s*(!?)\[([^\]\n]{1,200})\]\((\/api\/estudo\/[a-f0-9]{24}\/anexos\/(eanx_[a-f0-9]{32}\.[a-z0-9]+))\)\s*$/.exec(conteudo ?? "");
  return m && ARQ_ANEXO_RE.test(m[4]) ? { url: m[3], arq: m[4], nome: m[2], imagem: m[1] === "!" } : null;
}
