/**
 * CONFERÊNCIA DE CONFIGURAÇÃO (PURO): compara o modelo de configuração de um projeto (um `.env.example`) com os
 * NOMES das variáveis que a pessoa já definiu e diz o que falta, o que o modelo marca como obrigatório e o que
 * parece erro de digitação. Obrigatória é a variável com "obrigatória" no comentário logo acima dela, ou a primeira
 * de uma seção cujo título diz isso; o comentário vale só para a variável seguinte. Só nomes: `soNomes` joga fora tudo que vem depois do "=" antes de qualquer outra coisa,
 * para um valor colado por engano não ficar guardado em lugar nenhum.
 * É a conferência. Não é um assistente que pergunta e grava a configuração, nem configura por conversa.
 */
export const MAX_ENTRADA = 500_000;
export type Variavel = { nome: string; secao: string; obrigatoria: boolean; comentada: boolean; nota: string };
export type Conferencia = { definidas: number; faltamObrigatorias: Variavel[]; faltamOpcionais: { secao: string; nomes: string[] }[]; desconhecidas: { nome: string; parecida: string | null }[] };

const NOME = /^[A-Z][A-Z0-9_]{1,80}$/;
export function lerModelo(texto: string): Variavel[] {
  const vars: Variavel[] = [], vistos = new Set<string>(); let secao = "Geral", secaoObrig = false, primeira = true, bloco: string[] = [];
  for (const bruta of String(texto ?? "").slice(0, MAX_ENTRADA).split(/\r?\n/)) {
    const l = bruta.trim(); if (!l) { bloco = []; continue; }
    const titulo = l.match(/^#\s*[─=-]{3,}\s*(.+?)\s*[─=-]{3,}\s*$/); if (titulo && /[A-Za-zÀ-ú]/.test(titulo[1])) { secao = titulo[1].replace(/\s*[—(].*$/, "").trim().slice(0, 60) || secao; secaoObrig = /OBRIGAT[ÓO]RI/i.test(titulo[1]); primeira = true; bloco = []; continue; }
    const m = l.match(/^(#\s*)?([A-Z][A-Z0-9_]{1,80})=/);
    if (m && !(m[1] && /\s/.test(l.slice(m[0].length).split("#")[0].trim()) && !/^["']/.test(l.slice(m[0].length)))) {
      if (!vistos.has(m[2])) { vistos.add(m[2]); const comentada = !!m[1]; vars.push({ nome: m[2], secao, obrigatoria: !comentada && (primeira && secaoObrig || bloco.some((c) => /OBRIGAT[ÓO]RI/i.test(c))), comentada, nota: (bloco[0] ?? "").slice(0, 200) }); if (!comentada) primeira = false; }
      bloco = []; continue;
    }
    if (l.startsWith("#")) { const c = l.replace(/^#+\s*/, ""); if (c && !/^[─=-]+$/.test(c)) bloco.push(c); }
  }
  return vars;
}
/** Fica só com os nomes; `tinhaValores` avisa que veio valor junto (já descartado). */
export function soNomes(texto: string): { nomes: string[]; tinhaValores: boolean } {
  const nomes: string[] = []; let tinhaValores = false;
  for (const bruta of String(texto ?? "").slice(0, MAX_ENTRADA).split(/[\r\n,;]+/)) { const l = bruta.trim().replace(/^export\s+/, ""); if (!l || l.startsWith("#")) continue; const i = l.indexOf("="), n = (i < 0 ? l : l.slice(0, i)).trim(); if (i >= 0 && l.slice(i + 1).trim()) tinhaValores = true; if (NOME.test(n) && !nomes.includes(n)) nomes.push(n); }
  return { nomes, tinhaValores };
}
function distancia(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 9; let ant = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) { const at = [i]; for (let j = 1; j <= b.length; j++) at[j] = Math.min(ant[j] + 1, at[j - 1] + 1, ant[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); ant = at; }
  return ant[b.length];
}
export function conferirConfiguracao(modelo: Variavel[], nomes: string[]): Conferencia {
  const tem = new Set(nomes), conhecidas = new Map(modelo.map((v) => [v.nome, v])), faltam = modelo.filter((v) => !tem.has(v.nome)), porSecao = new Map<string, string[]>();
  for (const v of faltam) if (!v.obrigatoria) porSecao.set(v.secao, [...(porSecao.get(v.secao) ?? []), v.nome]);
  const desconhecidas = nomes.filter((n) => !conhecidas.has(n)).map((nome) => { const perto = faltam.map((v) => ({ n: v.nome, d: distancia(nome, v.nome) })).filter((x) => x.d <= 2).sort((x, y) => x.d - y.d)[0]; return { nome, parecida: perto?.n ?? null }; });
  return { definidas: nomes.filter((n) => conhecidas.has(n)).length, faltamObrigatorias: faltam.filter((v) => v.obrigatoria), faltamOpcionais: [...porSecao].map(([secao, ns]) => ({ secao, nomes: ns })), desconhecidas };
}
export function conferenciaEmTexto(c: Conferencia, total: number): string {
  const l = [`${c.definidas} de ${total} variáveis do modelo estão definidas.`];
  if (c.faltamObrigatorias.length) l.push("", "Faltam, e o modelo marca como obrigatórias:", ...c.faltamObrigatorias.map((v) => `- ${v.nome} (${v.secao})${v.nota ? `: ${v.nota}` : ""}`));
  if (c.desconhecidas.length) l.push("", "Não estão no modelo:", ...c.desconhecidas.map((d) => `- ${d.nome}${d.parecida ? ` (seria ${d.parecida}?)` : ""}`));
  if (c.faltamOpcionais.length) l.push("", "Opcionais ainda sem valor, por seção:", ...c.faltamOpcionais.map((s) => `- ${s.secao}: ${s.nomes.join(", ")}`));
  return l.join("\n") + "\n";
}
