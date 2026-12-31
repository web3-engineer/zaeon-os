/**
 * PERGUNTAR AO CADERNO (PURO): três perguntas respondidas só com as ligações que a pessoa fez no caderno
 * (lib/docs/cadernoDaPesquisa), sem modelo e sem inventar nada:
 *  - por quê: de onde uma nota vem, seguindo o que ela cita até o fim (com a distância de cada apoio);
 *  - e se cair: o que depende dela, seguindo quem a cita até o fim, e quais achados ficam sem nenhuma evidência;
 *  - e agora: os próximos passos, tirados do que ficou solto, na ordem em que mais destravam o resto.
 * A resposta é sobre a estrutura das notas. Não diz se a evidência é boa nem se a conclusão está certa.
 */
import { MARCA, type Caderno, type Nota, type Tipo } from "./cadernoDaPesquisa";

export type Passo = { id: string; tipo: Tipo; texto: string; distancia: number };
const alcance = (c: Caderno, id: string, lado: "cita" | "citadaPor"): Passo[] => {
  const porId = new Map(c.notas.map((n) => [n.id, n])), visto = new Set([id]), saida: Passo[] = []; let fila = [id], d = 0;
  while (fila.length && d < 50) { d++; const prox: string[] = []; for (const x of fila) for (const y of porId.get(x)?.[lado] ?? []) { if (visto.has(y)) continue; visto.add(y); const n = porId.get(y); if (n) { saida.push({ id: y, tipo: n.tipo, texto: n.texto, distancia: d }); prox.push(y); } } fila = prox; }
  return saida;
};
export type PorQue = { nota: Nota; apoios: Passo[]; base: string[]; frase: string } | null;
/** de onde a nota vem; `base` são os apoios que não citam mais nada (o chão da cadeia) */
export function porQue(c: Caderno, id: string): PorQue {
  const nota = c.notas.find((n) => n.id === id); if (!nota) return null;
  const apoios = alcance(c, id, "cita"), porId = new Map(c.notas.map((n) => [n.id, n])), base = apoios.filter((p) => !(porId.get(p.id)?.cita.length)).map((p) => p.id);
  const diretos = apoios.filter((p) => p.distancia === 1).map((p) => p.id), ev = apoios.filter((p) => p.tipo === "E" || p.tipo === "L").length;
  const frase = !apoios.length ? `${id} não cita nenhuma outra nota: no caderno, nada a sustenta.` : `${id} se apoia direto em ${diretos.join(", ")}${apoios.length > diretos.length ? ` e, por meio delas, em mais ${apoios.length - diretos.length}` : ""}. ${ev ? `Na cadeia há ${ev} ${ev === 1 ? "nota de experimento ou leitura" : "notas de experimento ou leitura"}.` : "Na cadeia não há nenhum experimento nem leitura."}`;
  return { nota, apoios, base, frase };
}
export type ESeCair = { nota: Nota; dependentes: Passo[]; semEvidencia: string[]; frase: string } | null;
/** o que depende da nota; `semEvidencia` são os achados que ficariam sem nenhum experimento ou leitura de pé */
export function eSeCair(c: Caderno, id: string): ESeCair {
  const nota = c.notas.find((n) => n.id === id); if (!nota) return null;
  const dependentes = alcance(c, id, "citadaPor"), caem = new Set([id, ...dependentes.map((p) => p.id)]);
  const semEvidencia = c.notas.filter((n) => n.tipo === "A" && caem.has(n.id) && n.id !== id && !n.cita.some((x) => (x[0] === "E" || x[0] === "L") && !caem.has(x))).map((n) => n.id);
  const frase = !dependentes.length ? `Nada no caderno depende de ${id}.` : `${dependentes.length === 1 ? "1 nota depende" : `${dependentes.length} notas dependem`} de ${id}: ${dependentes.map((p) => p.id).join(", ")}.${semEvidencia.length ? ` ${semEvidencia.join(", ")} ${semEvidencia.length === 1 ? "ficaria" : "ficariam"} sem nenhuma evidência de pé.` : " Nenhum achado ficaria sem evidência só por isso."}`;
  return { nota, dependentes, semEvidencia, frase };
}
export type Proximo = { id: string; fazer: string; destrava: number };
/** os próximos passos: um por nota solta, primeiro o que mais notas dependem */
export function eAgora(c: Caderno): Proximo[] {
  const fazer = (n: Nota): string | null => {
    const tem = (ts: Tipo[], lado: "cita" | "citadaPor") => n[lado].some((x) => ts.includes(x[0] as Tipo));
    if (!n.texto) return `Escrever ${n.id}, que está vazia.`;
    if (n.tipo === "A" && !tem(["E", "L"], "cita")) return `Ligar ${n.id} ao experimento ou à leitura que o sustenta, ou fazer o experimento que falta.`;
    if (n.tipo === "E" && !tem(["A"], "citadaPor")) return `Registrar o resultado de ${n.id} como um achado.`;
    if (n.tipo === "P" && !tem(["A"], "citadaPor")) return `Responder ${n.id}: ainda não há achado que a cite.`;
    if (n.tipo === "D" && !n.cita.length) return `Anotar o motivo de ${n.id}: a leitura, o achado ou a pergunta que levou a ela.`;
    return null;
  };
  return c.notas.flatMap((n) => { const f = fazer(n); return f ? [{ id: n.id, fazer: f, destrava: alcance(c, n.id, "citadaPor").length }] : []; }).sort((a, b) => b.destrava - a.destrava || c.notas.findIndex((n) => n.id === a.id) - c.notas.findIndex((n) => n.id === b.id));
}
export const rotulo = (p: Passo): string => `${p.id} (${MARCA[p.tipo].toLowerCase()})`;
