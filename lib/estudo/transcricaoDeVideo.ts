/**
 * ESTUDAR UM VÍDEO PELA TRANSCRIÇÃO (PURO): lê a transcrição colada (SRT, VTT, ou o formato de copiar do YouTube, com
 * o tempo na frente ou numa linha só dele), junta as falas em trechos de cerca de um minuto, busca nelas, prende notas
 * ao minuto e monta a pergunta com o trecho em volta, para levar ao chat. Não baixa nada: a pessoa cola o texto.
 */
export type Fala = { t: number; texto: string };
export type Trecho = { de: number; ate: number; texto: string };
export type Nota = { t: number; texto: string };

export const MAX_ENTRADA = 600_000, MAX_FALAS = 6000;
const TEMPO = /(?:(\d{1,2}):)?(\d{1,2}):(\d{2})(?:[.,]\d{1,3})?/;
const seg = (m: RegExpMatchArray) => Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]);
const limpa = (s: string) => s.replace(/<[^>]{1,40}>/g, "").replace(/\{\\an\d\}/g, "").replace(/\s+/g, " ").trim();

export function lerTranscricao(texto: string): Fala[] {
  const out: Fala[] = []; let atual: Fala | null = null;
  const fecha = () => { if (atual && atual.texto) { const u = out[out.length - 1]; if (!(u && u.texto === atual.texto)) out.push(atual); } atual = null; };
  for (const bruta of String(texto ?? "").slice(0, MAX_ENTRADA).split(/\r?\n/)) {
    const l = bruta.trim();
    if (!l) { fecha(); continue; }
    if (/^WEBVTT|^NOTE\b|^Kind:|^Language:/i.test(l) || /^\d+$/.test(l)) continue;
    const faixa = l.match(new RegExp(`^${TEMPO.source}\\s*-->`));
    if (faixa) { fecha(); atual = { t: seg(faixa), texto: "" }; continue; }
    const frente = l.match(new RegExp(`^[\\[(]?${TEMPO.source}[\\])]?\\s*[-–:]?\\s*(.*)$`));
    if (frente) { fecha(); atual = { t: seg(frente), texto: limpa(frente[4] ?? "") }; continue; }
    if (atual) atual.texto = limpa(`${atual.texto} ${l}`);
  }
  fecha();
  return out.sort((a, b) => a.t - b.t).slice(0, MAX_FALAS);
}
const p2 = (n: number) => String(n).padStart(2, "0");
export function relogio(t: number): string { const s = Math.max(0, Math.floor(t)), h = Math.floor(s / 3600); return h ? `${h}:${p2(Math.floor(s / 60) % 60)}:${p2(s % 60)}` : `${Math.floor(s / 60)}:${p2(s % 60)}`; }
/** junta as falas em trechos de até `janela` segundos, para ler em blocos e não linha a linha */
export function trechos(falas: readonly Fala[], janela = 60): Trecho[] {
  const out: Trecho[] = []; const j = Math.max(10, janela);
  for (const f of falas) { const u = out[out.length - 1]; if (u && f.t - u.de < j) { u.texto = `${u.texto} ${f.texto}`; u.ate = f.t; } else out.push({ de: f.t, ate: f.t, texto: f.texto }); }
  return out;
}
const sem = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
export function buscar<T extends { texto: string }>(itens: readonly T[], termo: string): T[] { const q = sem(termo.trim()); return q.length < 2 ? [...itens] : itens.filter((i) => sem(i.texto).includes(q)); }
export function idDoYoutube(url: string): string | null { const m = String(url ?? "").trim().match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})(?![A-Za-z0-9_-])/); return m ? m[1] : null; }
export const linkNoTempo = (id: string, t: number): string => `https://www.youtube.com/watch?v=${id}&t=${Math.max(0, Math.floor(t))}s`;
/** o que é dito em volta do instante t (de t-antes até t+depois) */
export function emVolta(falas: readonly Fala[], t: number, antes = 20, depois = 40): string { return falas.filter((f) => f.t >= t - antes && f.t <= t + depois).map((f) => f.texto).join(" ").slice(0, 1500); }
export function perguntaNoTempo(falas: readonly Fala[], t: number, pergunta: string, titulo = ""): string {
  const dito = emVolta(falas, t), q = pergunta.replace(/\s+/g, " ").trim();
  return [`No vídeo${titulo.trim() ? ` “${titulo.trim()}”` : ""}, por volta de ${relogio(t)}, é dito:`, dito ? `“${dito}”` : "(sem fala registrada nesse ponto)", "", `Minha dúvida: ${q || "explique esse trecho com outras palavras."}`, "Responda com base nesse trecho; se ele não bastar, diga o que falta."].join("\n");
}
export function notasEmMarkdown(titulo: string, notas: readonly Nota[], falas: readonly Fala[], id: string | null = null): string {
  const l = [`# Notas do vídeo${titulo.trim() ? `: ${titulo.trim()}` : ""}`, ""];
  if (!notas.length) l.push("(nenhuma nota)");
  for (const n of [...notas].sort((a, b) => a.t - b.t)) { const dito = emVolta(falas, n.t, 5, 25); l.push(`## ${id ? `[${relogio(n.t)}](${linkNoTempo(id, n.t)})` : relogio(n.t)}`, "", n.texto.trim() || "(sem texto)", "", ...(dito ? [`> ${dito}`, ""] : [])); }
  return `${l.join("\n").trim()}\n`;
}
