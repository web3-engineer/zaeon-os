/** VISTORIA DE SEGURANÇA DE UMA SKILL IMPORTADA (PURO): lê o texto da skill e dos arquivos dela, aponta o que é perigoso
 *  e dá um veredito. Não executa nada. Também devolve a impressão digital (SHA-256) para travar a versão conferida:
 *  se o conteúdo mudar depois, a trava não bate e a skill volta para a vistoria. */
import { createHash } from "node:crypto";

import { achadosDaSkill, type AchadoDaSkill } from "./skillRegras";
export type { AchadoDaSkill, Gravidade } from "./skillRegras";
export type Vistoria = { veredito: "aprovada" | "com_ressalvas" | "recusada"; achados: AchadoDaSkill[]; impressao: string };

export const impressaoDigital = (arquivos: Readonly<Record<string, string>>): string => { const h = createHash("sha256"); for (const k of Object.keys(arquivos).sort()) h.update(`${k}\0${arquivos[k]}\0`); return h.digest("hex"); };
/** `arquivos`: caminho → conteúdo (o SKILL.md e o que vier junto) */
export function vistoriar(arquivos: Readonly<Record<string, string>>): Vistoria {
  const achados = achadosDaSkill(arquivos);
  return { veredito: achados.some((a) => a.gravidade === "bloqueia") ? "recusada" : achados.length ? "com_ressalvas" : "aprovada", achados, impressao: impressaoDigital(arquivos) };
}
export type Trava = { nome: string; origem: string; impressao: string; veredito: Vistoria["veredito"]; conferidaEm: string };
export const travar = (nome: string, origem: string, v: Vistoria, agora: Date = new Date()): Trava => ({ nome, origem, impressao: v.impressao, veredito: v.veredito, conferidaEm: agora.toISOString() });
/** a skill instalada ainda é a que foi conferida? */
export const travaBate = (t: Trava, arquivos: Readonly<Record<string, string>>): boolean => t.veredito !== "recusada" && t.impressao === impressaoDigital(arquivos);
