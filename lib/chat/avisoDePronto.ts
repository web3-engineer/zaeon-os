/**
 * AVISO DE RESPOSTA PRONTA (PURO). Uma pesquisa leva minutos, e a pessoa vai para outra aba. Quando o turno acaba com a
 * aba escondida, o título da aba ganha uma marca até a pessoa voltar; e, se ela ligou nos ajustes e o navegador deixou,
 * sai um aviso do sistema. O aviso do sistema não leva texto da conversa (ele aparece com a tela bloqueada).
 * Só funciona com a página aberta em alguma aba: não é aviso por e-mail, celular ou outro canal.
 */
export const CHAVE_AVISAR_PRONTO = "zaeon:chat:avisar-quando-pronta";
export const MARCA_DE_PRONTA = "(resposta pronta) ";
export const TITULO_DO_AVISO = "Zaeon", CORPO_DO_AVISO = "A resposta que você pediu ficou pronta.";
type Guarda = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export type Permissao = "granted" | "denied" | "default" | "sem-suporte";

export const tituloSemMarca = (titulo: string): string => { let t = String(titulo ?? ""); while (t.startsWith(MARCA_DE_PRONTA)) t = t.slice(MARCA_DE_PRONTA.length); return t; };
export const tituloComMarca = (titulo: string): string => `${MARCA_DE_PRONTA}${tituloSemMarca(titulo)}`;

export const avisoLigado = (guarda: Pick<Storage, "getItem">): boolean => guarda.getItem(CHAVE_AVISAR_PRONTO) === "1";
export function gravarAvisoLigado(guarda: Guarda, ligado: boolean): void { if (ligado) guarda.setItem(CHAVE_AVISAR_PRONTO, "1"); else guarda.removeItem(CHAVE_AVISAR_PRONTO); }

/** o que fazer quando um turno acaba: com a aba à vista, nada; escondida, a marca no título, e o aviso do sistema só com o sim da pessoa e do navegador */
export function aoFicarPronta(e: { escondida: boolean; ligado: boolean; permissao: Permissao }): { marca: boolean; aviso: boolean } {
  if (!e.escondida) return { marca: false, aviso: false };
  return { marca: true, aviso: e.ligado && e.permissao === "granted" };
}
/** a frase ao lado da caixa, para a pessoa saber por que o aviso não vai sair */
export function estadoEmFrase(ligado: boolean, permissao: Permissao): string {
  if (permissao === "sem-suporte") return "Este navegador não mostra avisos do sistema. A aba ainda ganha a marca “(resposta pronta)”.";
  if (permissao === "denied") return "O navegador está bloqueando avisos deste site. Libere nas permissões do site para receber; a aba ainda ganha a marca “(resposta pronta)”.";
  if (ligado && permissao === "granted") return "Ligado: com a página em outra aba, sai um aviso do sistema quando a resposta terminar.";
  return "";
}
