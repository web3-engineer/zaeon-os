/**
 * CADERNO DA PESQUISA (PURO): notas soltas, uma por linha e marcadas pelo tipo, viram uma base estruturada:
 * perguntas (P), leituras (L), decisões (D), experimentos (E), achados (A) e revisões (R), cada uma com um código
 * (P1, E2…) e ligada às outras pelas citações desses códigos no texto. A conferência aponta o que ficou solto:
 * achado sem evidência, pergunta sem resposta, experimento sem resultado, decisão sem motivo, código que não existe.
 * Não interpreta o conteúdo: só organiza o que a pessoa escreveu e mostra as ligações que ela mesma fez.
 */
export type Tipo = "P" | "L" | "D" | "E" | "A" | "R";
export const TIPOS: Tipo[] = ["P", "L", "D", "E", "A", "R"];
export const NOME_TIPO: Record<Tipo, string> = { P: "Perguntas", L: "Leituras", D: "Decisões", E: "Experimentos", A: "Achados", R: "Revisões" };
export const MARCA: Record<Tipo, string> = { P: "Pergunta", L: "Leitura", D: "Decisão", E: "Experimento", A: "Achado", R: "Revisão" };
export const MAX_ENTRADA = 300_000, MAX_NOTAS = 500;
export type Nota = { id: string; tipo: Tipo; linha: number; texto: string; cita: string[]; citadaPor: string[] };
export type Aviso = { id?: string; linha: number; texto: string };
export type Caderno = { notas: Nota[]; avisos: Aviso[]; contagem: Record<Tipo, number>; ignoradas: number; cortado: boolean };

const ROTULOS: [Tipo, RegExp][] = [
  ["P", /^(pergunta|quest[aã]o|question|hip[oó]tese|hypothesis)\b/i], ["L", /^(leitura|literatura|refer[eê]ncia|literature|reading|fonte)\b/i], ["D", /^(decis[aã]o|decision)\b/i],
  ["E", /^(experimento|ensaio|teste|experiment)\b/i], ["A", /^(achado|resultado|finding|result)\b/i], ["R", /^(revis[aã]o|cr[ií]tica|review)\b/i],
];
const CODIGO = /\b([PLDEAR])(\d{1,3})\b/g;

export function lerCaderno(texto: string): Caderno {
  const bruto = String(texto ?? ""), notas: Nota[] = [], avisos: Aviso[] = [], contagem = { P: 0, L: 0, D: 0, E: 0, A: 0, R: 0 } as Record<Tipo, number>; let ignoradas = 0, cortado = bruto.length > MAX_ENTRADA, atual: Nota | null = null;
  bruto.slice(0, MAX_ENTRADA).split(/\r?\n/).forEach((l, i) => {
    const t = l.replace(/^\s*(?:[-*+•]|\d+[.)])\s+/, "").replace(/\*\*|__/g, "").trim(); if (!t || /^#{1,6}\s/.test(t)) { if (!t) atual = null; return; }
    const m = /^([^:：]{3,14})\s*[:：]\s*(.*)$/.exec(t), tipo = m ? ROTULOS.find(([, re]) => re.test(m[1].trim()) && m[1].trim().split(/\s+/).length === 1)?.[0] : undefined;
    if (tipo && m) { if (notas.length >= MAX_NOTAS) { cortado = true; atual = null; return; } contagem[tipo]++; atual = { id: `${tipo}${contagem[tipo]}`, tipo, linha: i + 1, texto: m[2].trim(), cita: [], citadaPor: [] }; notas.push(atual); return; }
    if (atual) atual.texto = `${atual.texto} ${t}`.trim(); else ignoradas++;
  });
  const porId = new Map(notas.map((n) => [n.id, n]));
  for (const n of notas) {
    if (!n.texto) avisos.push({ id: n.id, linha: n.linha, texto: `${n.id} está vazia.` });
    for (const m of n.texto.matchAll(CODIGO)) { const id = `${m[1]}${Number(m[2])}`; if (id === n.id || n.cita.includes(id)) continue; const alvo = porId.get(id); if (alvo) { n.cita.push(id); alvo.citadaPor.push(n.id); } else avisos.push({ id: n.id, linha: n.linha, texto: `${n.id} cita ${id}, que não existe no caderno.` }); }
  }
  const tem = (n: Nota, ts: Tipo[], lado: "cita" | "citadaPor") => n[lado].some((id) => ts.includes(id[0] as Tipo));
  for (const n of notas) {
    if (n.tipo === "A" && !tem(n, ["E", "L"], "cita")) avisos.push({ id: n.id, linha: n.linha, texto: `${n.id} é um achado sem evidência ligada: cite o experimento ou a leitura que o sustenta.` });
    if (n.tipo === "P" && !tem(n, ["A"], "citadaPor")) avisos.push({ id: n.id, linha: n.linha, texto: `${n.id} segue em aberto: nenhum achado a cita.` });
    if (n.tipo === "E" && !tem(n, ["A"], "citadaPor")) avisos.push({ id: n.id, linha: n.linha, texto: `${n.id} não tem resultado registrado: nenhum achado o cita.` });
    if (n.tipo === "D" && !n.cita.length) avisos.push({ id: n.id, linha: n.linha, texto: `${n.id} é uma decisão sem motivo ligado: cite a leitura, o achado ou a pergunta que levou a ela.` });
  }
  avisos.sort((a, b) => a.linha - b.linha);
  return { notas, avisos, contagem, ignoradas, cortado };
}

const md = (s: string) => s.replace(/[\u0000-\u001f]+/g, " ").replace(/([\\`*_[\]<>|#])/g, "\\$1");
export function cadernoEmMarkdown(c: Caderno, o: { agora?: Date; titulo?: string } = {}): string {
  const titulo = String(o.titulo ?? "").replace(/[\u0000-\u001f]+/g, " ").trim().slice(0, 120), s = [`# Caderno da pesquisa${titulo ? `: ${md(titulo)}` : ""}`, "", `Organizado em ${(o.agora ?? new Date()).toISOString().slice(0, 10)}, na Zaeon. ${c.notas.length} ${c.notas.length === 1 ? "nota" : "notas"}.`, ""];
  for (const t of TIPOS) { const ns = c.notas.filter((n) => n.tipo === t); if (!ns.length) continue; s.push(`## ${NOME_TIPO[t]}`, "");
    for (const n of ns) { s.push(`- **${n.id}.** ${md(n.texto) || "(vazia)"}`); if (n.cita.length) s.push(`  - Liga a: ${n.cita.join(", ")}`); if (n.citadaPor.length) s.push(`  - Citada por: ${n.citadaPor.join(", ")}`); }
    s.push(""); }
  if (c.avisos.length) { s.push("## O que ficou solto", ""); for (const a of c.avisos) s.push(`- ${md(a.texto)}`); s.push(""); }
  return s.join("\n");
}
/** a mesma base em JSON, para outro programa ou outro agente ler */
export const cadernoEmJson = (c: Caderno): string => JSON.stringify({ tipo: "zaeon-caderno-da-pesquisa", versao: 1, notas: c.notas.map(({ id, tipo, texto, cita, citadaPor }) => ({ id, tipo: MARCA[tipo], texto, cita, citadaPor })), avisos: c.avisos.map((a) => a.texto) }, null, 1);
