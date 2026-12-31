/**
 * CARTA DE RESPOSTA AOS REVISORES (PURO): o parecer colado é separado por revisor e por ponto (itens numerados,
 * marcadores ou parágrafos), cada ponto ganha número (1.1, 1.2, 2.1), peso (maior ou menor, pelo título da seção ou
 * pelas palavras) e vira um bloco da carta com a citação do comentário e dois espaços: a resposta e a mudança no
 * manuscrito. `faltaResponder` lê uma carta em andamento e diz quais pontos ainda estão em branco.
 * É a estrutura. Não escreve as respostas nem altera o manuscrito.
 */
export const MAX_ENTRADA = 300_000, MAX_PONTOS = 300;
export type Peso = "maior" | "menor";
export type Ponto = { id: string; texto: string; peso: Peso };
export type Parecer = { revisores: { nome: string; pontos: Ponto[] }[]; total: number; maiores: number };
export const VAGA_RESPOSTA = "[escreva a resposta]", VAGA_MUDANCA = "[seção e página da mudança, ou por que não mudou]";

const CAB = /^(?:#+\s*)?(reviewer|revisor[a]?|referee|parecerista|avaliador[a]?|editor[a]?)\b\s*#?\s*(\d{1,2}|[A-Z])?\s*[:.\-–]?\s*$/i;
const SEC_MAIOR = /^(?:#+\s*)?(major|principais|maiores|coment[aá]rios (?:maiores|principais)|pontos (?:maiores|principais))\b.{0,30}$/i, SEC_MENOR = /^(?:#+\s*)?(minor|menores|coment[aá]rios menores|pontos menores|detalhes)\b.{0,30}$/i;
const MARCA = /^(?:\(?\d{1,3}[.)]|[-*•])\s+/;
const pesoPorTexto = (t: string): Peso => (/\b(typo|erro de digita|ortogr|v[ií]rgula|formata[cç]|refer[eê]ncia \d|figura \d+ .{0,20}legenda|minor|pequen[oa])/i.test(t) && !/\b(must|major|fundamental|n[aã]o sustenta|invalida|falta .{0,20}(controle|an[aá]lise)|metodol)/i.test(t) ? "menor" : "maior");
export function lerParecer(texto: string): Parecer {
  const revisores: { nome: string; pontos: Ponto[] }[] = []; let atual: { nome: string; blocos: { t: string; peso: Peso | null }[] } | null = null, sec: Peso | null = null, aberto = false, total = 0;
  const fecha = () => { if (!atual) return; const i = revisores.length + 1, pontos = atual.blocos.map((b) => b.t.replace(/\s+/g, " ").trim()).map((t, k) => ({ t, peso: atual!.blocos[k].peso })).filter((b) => b.t.length >= 8).slice(0, Math.max(0, MAX_PONTOS - total)).map((b, k) => ({ id: `${i}.${k + 1}`, texto: b.t.slice(0, 2000), peso: b.peso ?? pesoPorTexto(b.t) })); if (pontos.length) { revisores.push({ nome: atual.nome, pontos }); total += pontos.length; } atual = null; };
  for (const bruta of String(texto ?? "").slice(0, MAX_ENTRADA).split(/\r?\n/)) {
    const l = bruta.trim(), cab = l.match(CAB);
    if (cab) { fecha(); const papel = /^edit/i.test(cab[1]) ? "Editor" : "Revisor"; atual = { nome: cab[2] ? `${papel} ${cab[2]}` : papel === "Editor" ? "Editor" : `Revisor ${revisores.length + 1}`, blocos: [] }; sec = null; aberto = false; continue; }
    if (SEC_MAIOR.test(l)) { sec = "maior"; aberto = false; continue; } if (SEC_MENOR.test(l)) { sec = "menor"; aberto = false; continue; }
    if (!l) { aberto = false; continue; } if (!atual) atual = { nome: "Revisor 1", blocos: [] };
    if (MARCA.test(l) || !aberto) { atual.blocos.push({ t: l.replace(MARCA, ""), peso: sec }); aberto = true; } else atual.blocos[atual.blocos.length - 1].t += " " + l;
  }
  fecha(); return { revisores, total, maiores: revisores.reduce((n, r) => n + r.pontos.filter((p) => p.peso === "maior").length, 0) };
}
export function cartaEmMarkdown(p: Parecer, titulo = ""): string {
  const t = titulo.replace(/\s+/g, " ").trim().slice(0, 200), l = ["# Resposta aos revisores", "", ...(t ? [`Manuscrito: ${t}`, ""] : []), `Agradecemos a leitura cuidadosa. Respondemos abaixo a cada um dos ${p.total} pontos, na ordem em que foram feitos, e indicamos onde o manuscrito mudou.`];
  for (const r of p.revisores) { l.push("", `## ${r.nome}`); for (const pt of r.pontos) l.push("", `### Ponto ${pt.id} (${pt.peso})`, "", `> ${pt.texto}`, "", `**Resposta:** ${VAGA_RESPOSTA}`, "", `**Mudança no manuscrito:** ${VAGA_MUDANCA}`); }
  return l.join("\n") + "\n";
}
/** Numa carta em andamento: os pontos cuja resposta ou mudança ainda está em branco (vaga intocada ou vazio). */
export function faltaResponder(carta: string): { pontos: number; faltam: { id: string; resposta: boolean; mudanca: boolean }[] } {
  const partes = String(carta ?? "").slice(0, MAX_ENTRADA).split(/^### Ponto\s+/m).slice(1), faltam: { id: string; resposta: boolean; mudanca: boolean }[] = [];
  for (const parte of partes) {
    const id = parte.match(/^([\d.]+)/)?.[1] ?? "?", campo = (rot: string) => { const m = parte.match(new RegExp(`\\*\\*${rot}:\\*\\*([\\s\\S]*?)(?=\\n\\*\\*|\\n##|$)`)); return m ? m[1].trim() : ""; };
    const vazio = (v: string, vaga: string) => !v || v === vaga, r = vazio(campo("Resposta"), VAGA_RESPOSTA), m = vazio(campo("Mudança no manuscrito"), VAGA_MUDANCA); if (r || m) faltam.push({ id, resposta: r, mudanca: m });
  }
  return { pontos: partes.length, faltam };
}
