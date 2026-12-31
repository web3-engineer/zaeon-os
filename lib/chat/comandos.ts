/** COMANDOS DE BARRA DA PESSOA (PURO): "/resumo" vira o pedido que ela guardou, com o resto da linha no lugar de {texto}.
 *  Guardados neste aparelho, no armazém da conta. Nome: letras minúsculas, números e hífen, até 24. */
import type { Armazem } from "./threads";

export type Comando = { nome: string; pedido: string };
export const MAX_COMANDOS = 30;
export const MAX_PEDIDO = 2000;
export const CHAVE_COMANDOS = "zaeon.chat.comandos.v1";
export const DE_FABRICA: readonly Comando[] = [
  { nome: "resumo", pedido: "Resuma em até 5 tópicos, com o mais importante primeiro: {texto}" },
  { nome: "simples", pedido: "Explique como para quem nunca viu o assunto, com um exemplo do dia a dia: {texto}" },
  { nome: "critica", pedido: "Aponte os pontos fracos, o que falta provar e o que um revisor exigente perguntaria: {texto}" },
  { nome: "perguntas", pedido: "Faça 5 perguntas de prova, da mais fácil à mais difícil, com gabarito no fim, sobre: {texto}" },
];
export const nomeValido = (n: string): string => n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/^\/+/, "").replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 24);

export function lerComandos(a: Armazem): Comando[] {
  try {
    const v = JSON.parse(a.getItem(CHAVE_COMANDOS) || "null");
    if (!Array.isArray(v)) return [...DE_FABRICA];
    const vistos = new Set<string>();
    return v.map((c) => ({ nome: nomeValido(String(c?.nome ?? "")), pedido: String(c?.pedido ?? "").trim().slice(0, MAX_PEDIDO) })).filter((c) => c.nome && c.pedido && !vistos.has(c.nome) && !!vistos.add(c.nome)).slice(0, MAX_COMANDOS);
  } catch { return [...DE_FABRICA]; }
}
export function guardarComando(a: Armazem, c: Comando): Comando[] | { erro: string } {
  const nome = nomeValido(c.nome), pedido = c.pedido.trim().slice(0, MAX_PEDIDO);
  if (!nome) return { erro: "Dê um nome com letras ou números." };
  if (!pedido) return { erro: "Escreva o pedido que o comando faz." };
  const atuais = lerComandos(a), outros = atuais.filter((x) => x.nome !== nome);
  if (outros.length >= MAX_COMANDOS) return { erro: `O limite é de ${MAX_COMANDOS} comandos.` };
  const novos = [...outros, { nome, pedido }].sort((x, y) => x.nome.localeCompare(y.nome));
  try { a.setItem(CHAVE_COMANDOS, JSON.stringify(novos)); } catch { return { erro: "Não consegui guardar neste aparelho." }; }
  return novos;
}
export function apagarComando(a: Armazem, nome: string): Comando[] {
  const novos = lerComandos(a).filter((c) => c.nome !== nomeValido(nome));
  try { a.setItem(CHAVE_COMANDOS, JSON.stringify(novos)); } catch { /* fica como estava */ }
  return novos;
}
/** a mensagem começa com "/nome"? devolve o pedido já montado; comando desconhecido ou texto comum devolve null (vai como foi escrito) */
export function expandir(mensagem: string, comandos: readonly Comando[]): { comando: string; texto: string } | null {
  const m = /^\/([^\s/]{1,40})(?:\s+([\s\S]*))?$/.exec(mensagem.trim());
  if (!m) return null;
  const c = comandos.find((x) => x.nome === nomeValido(m[1]));
  if (!c) return null;
  const resto = (m[2] ?? "").trim();
  return { comando: c.nome, texto: c.pedido.includes("{texto}") ? c.pedido.split("{texto}").join(resto).trim() : [c.pedido, resto].filter(Boolean).join("\n\n") };
}
/** para a lista de sugestões enquanto a pessoa digita "/re…" */
export const sugerir = (mensagem: string, comandos: readonly Comando[]): Comando[] => { const m = /^\/([^\s/]{0,40})$/.exec(mensagem); if (!m) return []; const p = nomeValido(m[1]); return comandos.filter((c) => c.nome.startsWith(p)).slice(0, 6); };
