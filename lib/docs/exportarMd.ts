/** A CONVERSA EM MARKDOWN (PURO): quem disse o quê, na ordem, com as fontes de cada resposta no fim dela. */
export type MsgExport = { role: "user" | "assistant"; text: string; at?: number; fontes?: { titulo: string; url?: string | null }[] };
const dia = (ms: number): string => new Date(ms).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });
export function conversaEmMarkdown(titulo: string, msgs: readonly MsgExport[], o: { agente?: string; feitoEm?: number } = {}): string {
  const out = [`# ${titulo.trim() || "Conversa"}`, ""];
  if (o.feitoEm) out.push(`Exportada em ${dia(o.feitoEm)}.`, "");
  for (const m of msgs) {
    const t = m.text.trim();
    if (!t) continue;
    out.push(`## ${m.role === "user" ? "Você" : o.agente ?? "Aura"}${m.at ? ` (${dia(m.at)})` : ""}`, "", t, "");
    if (m.fontes?.length) out.push("Fontes:", "", ...m.fontes.map((f, i) => `${i + 1}. ${f.url ? `[${f.titulo}](${f.url})` : f.titulo}`), "");
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n");
}
export const nomeDoArquivo = (titulo: string, ext = "md"): string => `${(titulo.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60)) || "conversa"}.${ext}`;
