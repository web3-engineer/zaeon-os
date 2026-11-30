/**
 * blocoLegivel — o resultado do Studio que volta SEM número de artefato (guia, FAQ, cartões, linha do tempo,
 * podcast…) vira um markdown simples pra aparecer na conversa da lição. Sem número ele ainda não fica guardado
 * na lição (o salvar automático precisa do artifactId); a conversa avisa isso.
 */
import type { BlocoStudio } from "@/lib/studio/studioClient";

type Obj = Record<string, any>;
const txt = (v: unknown) => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");
const lista = (v: unknown): Obj[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : []);

export function blocoEmMarkdown(b: BlocoStudio): string {
  const partes: string[] = [];
  if (txt(b.title)) partes.push(`## ${txt(b.title)}`);
  const d = b.data;
  if (typeof d === "string") { if (d.trim()) partes.push(d.trim()); return partes.join("\n\n"); }
  if (!d || typeof d !== "object") return partes.join("\n\n");
  const o = d as Obj;
  if (txt(o.resumo)) partes.push(txt(o.resumo));
  const conceitos = lista(o.conceitos).map((c) => `- **${txt(c.termo)}**: ${txt(c.definicao)}`);
  if (conceitos.length) partes.push(conceitos.join("\n"));
  const revisao = (Array.isArray(o.revisao) ? o.revisao : []).map(txt).filter(Boolean).map((r: string) => `- ${r}`);
  if (revisao.length) partes.push(revisao.join("\n"));
  for (const f of lista(o.faq)) partes.push(`**${txt(f.q)}**\n\n${txt(f.a)}`);
  const cartoes = lista(o.cards).map((c) => `- **${txt(c.front)}**: ${txt(c.back)}`);
  if (cartoes.length) partes.push(cartoes.join("\n"));
  const eventos = lista(o.events).map((e) => `- ${txt(e.when) ? `**${txt(e.when)}** ` : ""}${txt(e.title)}${txt(e.detail) ? `: ${txt(e.detail)}` : ""}`);
  if (eventos.length) partes.push(eventos.join("\n"));
  const falas = lista(o.transcript).map((t) => `**${txt(t.speaker)}**: ${txt(t.text)}`);
  if (falas.length) partes.push(falas.join("\n\n"));
  return partes.join("\n\n");
}
