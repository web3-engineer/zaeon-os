/**
 * lib/chat/figuraDoCodigo.ts — A FIGURA QUE O CÓDIGO DA AGENTE DESENHOU, NA CONVERSA (PURO).
 * O sandbox devolve a imagem; o servidor guarda e põe no fim da resposta um bloco ```figura-codigo com o
 * identificador e o nome. O chat troca o bloco pela imagem, buscada em /api/ai/figura/<id> (só o dono abre).
 * O bloco é sempre do CÓDIGO: um que o modelo tenha escrito por conta própria é retirado antes.
 */
export type RefDeFigura = { id: string; nome: string };
export const LANG_DA_FIGURA = "figura-codigo", MAX_FIGURAS_POR_TURNO = 4;
/** fg + 20 hex do dono + _ + 24 hex do sorteio (lib/agent/figurasDoCodigo-server) */
export const ID_DE_FIGURA = /^fg[0-9a-f]{20}_[0-9a-f]{24}$/;
const nomeLimpo = (n: unknown): string => (typeof n === "string" ? n.replace(/[^\w .-]/g, "").trim().slice(0, 80) : "") || "figura.png";

export const blocoDaFigura = (r: RefDeFigura): string => "```" + LANG_DA_FIGURA + "\n" + JSON.stringify({ id: r.id, nome: nomeLimpo(r.nome) }) + "\n```";
export function figuraDoBlocoDeCodigo(lang: string | undefined, conteudo: string): RefDeFigura | null {
  if ((lang ?? "").toLowerCase() !== LANG_DA_FIGURA) return null;
  try { const j = JSON.parse(conteudo) as { id?: unknown; nome?: unknown }; return typeof j?.id === "string" && ID_DE_FIGURA.test(j.id) ? { id: j.id, nome: nomeLimpo(j.nome) } : null; } catch { return null; }
}
export const enderecoDaFigura = (id: string): string => `/api/ai/figura/${id}`;

const BLOCO_DO_MODELO = /```figura-codigo[\s\S]*?(?:```|$)/g;
const semBloco = (t: string) => t.replace(BLOCO_DO_MODELO, "").replace(/\n{3,}/g, "\n\n").trim();
/** tira qualquer bloco de figura que esteja no texto e põe, no fim do núcleo, os das figuras guardadas neste turno */
export function anexarFiguras<T extends { nucleo?: string; desenvolvimento?: string }>(a: T, figuras: readonly RefDeFigura[]): T {
  const limpo = { ...a, nucleo: semBloco(a.nucleo ?? ""), ...(a.desenvolvimento !== undefined ? { desenvolvimento: semBloco(a.desenvolvimento) } : {}) } as T;
  const blocos = figuras.filter((f) => ID_DE_FIGURA.test(f.id)).slice(0, MAX_FIGURAS_POR_TURNO).map(blocoDaFigura);
  return blocos.length ? { ...limpo, nucleo: [limpo.nucleo, ...blocos].filter(Boolean).join("\n\n") } : limpo;
}
