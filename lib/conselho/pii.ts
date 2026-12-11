/**
 * lib/conselho/pii.ts — o filtro de dados pessoais dos PADRÕES da referência (PURO; C9).
 * Um Padrão sai do estudo de uma pessoa e vai para o tenant do SISTEMA, onde outros conselhos o leem: por isso não
 * pode carregar e-mail, telefone, link, @perfil, nome de quem participou nem o título literal do estudo.
 * Na dúvida, reprova (um padrão a menos custa pouco; um nome vazado custa caro).
 */
export type ContextoPII = { nomes?: (string | null | undefined)[]; titulo?: string | null };
export type AchadoPII = "email" | "telefone" | "link" | "perfil" | "nome" | "titulo";

const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/;
const LINK = /\b(?:https?:\/\/|www\.)\S+|\b[\w-]+\.(?:com|net|org|io|app|dev|br|edu)(?:\.[a-z]{2})?\b/i;
const PERFIL = /(?:^|\s)@[\w.]{2,}/;
/** 8 dígitos ou mais em sequência (com espaço, ponto, traço ou parênteses no meio): telefone, CPF, matrícula */
const TELEFONE = /(?:\d[\s().-]?){8,}/;
/** palavras de nome curtas ou que são só ligação não contam ("da", "de", "dos") */
const LIGACAO = new Set(["da", "de", "do", "das", "dos", "e"]);

/** as palavras de cada nome que valem como identificação (≥ 3 letras, sem as de ligação) */
export function palavrasDeNome(nomes: ContextoPII["nomes"]): string[] {
  const out = new Set<string>();
  for (const n of nomes ?? []) for (const p of semAcento(String(n ?? "")).split(/[^a-z]+/)) if (p.length >= 3 && !LIGACAO.has(p)) out.add(p);
  return [...out];
}

export function achadosDePII(texto: string, cx: ContextoPII = {}): AchadoPII[] {
  const t = String(texto ?? ""), plano = semAcento(t), out: AchadoPII[] = [];
  if (EMAIL.test(t)) out.push("email");
  if (LINK.test(t)) out.push("link");
  if (PERFIL.test(t)) out.push("perfil");
  if (TELEFONE.test(t)) out.push("telefone");
  const palavras = new Set(plano.split(/[^a-z]+/));
  if (palavrasDeNome(cx.nomes).some((p) => palavras.has(p))) out.push("nome");
  const titulo = semAcento(String(cx.titulo ?? "")).replace(/\s+/g, " ").trim();
  if (titulo.length >= 4 && plano.replace(/\s+/g, " ").includes(titulo)) out.push("titulo");
  return out;
}
export const semPII = (texto: string, cx: ContextoPII = {}): boolean => achadosDePII(texto, cx).length === 0;
