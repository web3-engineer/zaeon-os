/** ATA DA CONVERSA: ao fechar uma conversa, um resumo curto em Markdown que a pessoa pode editar e guardar. É montado por regra,
 *  sem modelo: o que foi perguntado, o começo de cada resposta, as fontes citadas, o que ficou combinado para depois e o que
 *  ficou sem resposta. Nada aqui é inventado: toda linha sai de um trecho da própria conversa. */
import type { MsgExport } from "./exportarMd";

export const MAX_PERGUNTAS = 12, MAX_FONTES = 20, MAX_LINHA = 220;
const limpar = (t: string) => t.replace(/```[\s\S]*?```/g, " ").replace(/!\[[^\]]*\]\([^)]*\)/g, " ").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/^#{1,6}\s+/gm, "").replace(/[*_`>]+/g, "").replace(/\s+/g, " ").trim();
const cortar = (t: string, n = MAX_LINHA) => (t.length <= n ? t : `${t.slice(0, n - 1).replace(/\s+\S*$/, "")}…`);
/** a primeira frase que diz algo (pula saudação e frase de uma palavra) */
export function primeiraFrase(md: string): string {
  // cada linha é lida sozinha: a frase não atravessa para o item de lista ou o parágrafo de baixo
  const frases = md.replace(/```[\s\S]*?```/g, "\n").split(/\n+/).map((l) => limpar(l.replace(/^\s*(?:[-•]|\d+[.)])\s+/, ""))).filter(Boolean).flatMap((l) => l.split(/(?<=[.!?])\s+(?=[A-ZÀ-Ú0-9"“(])/));
  return cortar(frases.find((f) => f.length >= 25 && !/^(claro|certo|ótimo|otimo|boa pergunta|com certeza|olá|ola|oi)\b/i.test(f)) ?? frases[0] ?? "");
}
const RE_DEPOIS = /\b(próximo passo|proximo passo|em seguida|depois disso|fica faltando|falta (ainda )?(fazer|conferir|ver)|vale conferir|recomendo|sugiro|a fazer)\b/i;
const RE_URL = /https?:\/\/[^\s)<>\]"']+/g;

export type Ata = { perguntas: { pergunta: string; resposta: string }[]; fontes: { titulo: string; url: string }[]; depois: string[]; semResposta: string[]; trocas: number };
export function ataDaConversa(msgs: readonly MsgExport[]): Ata {
  const perguntas: Ata["perguntas"] = [], depois: string[] = [], semResposta: string[] = [], fontes = new Map<string, string>();
  let trocas = 0;
  for (let i = 0; i < msgs.length; i++) {
    const m = msgs[i]!;
    if (m.role === "assistant") {
      for (const f of m.fontes ?? []) if (f.url && /^https?:\/\//.test(f.url) && !fontes.has(f.url)) fontes.set(f.url, limpar(f.titulo) || f.url);
      for (const u of m.text.match(RE_URL) ?? []) { const url = u.replace(/[.,;:]+$/, ""); if (!fontes.has(url)) fontes.set(url, url); }
      for (const l of m.text.split(/\n+/)) { const t = limpar(l.replace(/^\s*(?:[-•]|\d+[.)])\s+/, "")); if (t.length >= 20 && RE_DEPOIS.test(t) && !depois.includes(cortar(t))) depois.push(cortar(t)); }
      continue;
    }
    const pergunta = cortar(limpar(m.text)); if (!pergunta) continue;
    const prox = msgs[i + 1], resposta = prox?.role === "assistant" ? primeiraFrase(prox.text) : "";
    if (resposta) { trocas++; perguntas.push({ pergunta, resposta }); } else semResposta.push(pergunta);
  }
  return { perguntas: perguntas.slice(-MAX_PERGUNTAS), fontes: [...fontes].slice(0, MAX_FONTES).map(([url, titulo]) => ({ titulo, url })), depois: depois.slice(-8), semResposta: semResposta.slice(-5), trocas };
}
const dia = (ms: number) => new Date(ms).toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" });
export function ataEmMarkdown(titulo: string, msgs: readonly MsgExport[], o: { feitoEm?: number } = {}): string {
  const a = ataDaConversa(msgs), out = [`# Resumo da conversa: ${titulo.trim() || "sem título"}`, ""];
  out.push(`${o.feitoEm ? `Feito em ${dia(o.feitoEm)}. ` : ""}${a.trocas} ${a.trocas === 1 ? "pergunta respondida" : "perguntas respondidas"}. Este resumo foi montado com trechos da própria conversa; edite à vontade.`, "");
  if (a.perguntas.length) { out.push("## O que foi visto", ""); if (a.trocas > a.perguntas.length) out.push(`Só as ${a.perguntas.length} últimas entram aqui.`, ""); for (const p of a.perguntas) out.push(`- **${p.pergunta}**`, `  ${p.resposta}`); out.push(""); }
  if (a.depois.length) { out.push("## Ficou para depois", "", ...a.depois.map((d) => `- [ ] ${d}`), ""); }
  if (a.semResposta.length) { out.push("## Ficou sem resposta", "", ...a.semResposta.map((d) => `- ${d}`), ""); }
  if (a.fontes.length) { out.push("## Fontes citadas", "", ...a.fontes.map((f) => (f.titulo === f.url ? `- <${f.url}>` : `- [${f.titulo.replace(/[[\]]/g, "")}](${f.url})`)), ""); }
  out.push("## Minhas anotações", "", "");
  return out.join("\n");
}
