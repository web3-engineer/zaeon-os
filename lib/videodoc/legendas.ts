/** LEGENDAS E CAPÍTULOS DO VÍDEO (PURO): a partir do roteiro e de onde cada frase começa, os arquivos SRT e VTT. */
import { frasesEmOrdem, type Roteiro } from "./roteiro";

const p2 = (n: number): string => String(n).padStart(2, "0");
export function relogio(s: number, sep: "," | "."): string {
  const ms = Math.max(0, Math.round(s * 1000));
  return `${p2(Math.floor(ms / 3_600_000))}:${p2(Math.floor(ms / 60_000) % 60)}:${p2(Math.floor(ms / 1000) % 60)}${sep}${String(ms % 1000).padStart(3, "0")}`;
}
export type Deixa = { de: number; ate: number; texto: string };
/** uma deixa por frase: começa no tempo dela e vai até a próxima (ou até o fim do vídeo) */
export function deixas(r: Roteiro, tempos: readonly number[], total: number): Deixa[] {
  const fs = frasesEmOrdem(r);
  return fs.map((f, i) => ({ de: tempos[i] ?? 0, ate: tempos[i + 1] ?? total, texto: (f.legenda || f.fala).replace(/\s+/g, " ").trim() })).filter((d) => d.texto && d.ate > d.de);
}
export const legendasSrt = (ds: readonly Deixa[]): string => ds.map((d, i) => `${i + 1}\n${relogio(d.de, ",")} --> ${relogio(d.ate, ",")}\n${d.texto}\n`).join("\n");
export const legendasVtt = (ds: readonly Deixa[]): string => `WEBVTT\n\n${ds.map((d) => `${relogio(d.de, ".")} --> ${relogio(d.ate, ".")}\n${d.texto}\n`).join("\n")}`;
/** um capítulo por slide: onde começa e o título */
export function capitulos(r: Roteiro, tempos: readonly number[]): { em: number; titulo: string }[] {
  const fs = frasesEmOrdem(r);
  return r.slides.map((s, si) => ({ em: tempos[fs.findIndex((f) => f.slide === si)] ?? 0, titulo: s.titulo })).filter((c, i, a) => i === 0 || c.em > a[i - 1].em);
}
export const capitulosVtt = (cs: readonly { em: number; titulo: string }[], total: number): string => `WEBVTT\n\n${cs.map((c, i) => `${relogio(c.em, ".")} --> ${relogio(cs[i + 1]?.em ?? total, ".")}\n${c.titulo}\n`).join("\n")}`;
