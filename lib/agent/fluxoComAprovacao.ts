/**
 * FLUXO COM ETAPAS E APROVAÇÕES (PURO): a pessoa descreve um fluxo, uma etapa por linha:
 *   treinar <- coletar, limpar [aprovar]
 * ("<-" diz de quem a etapa depende; "[aprovar]" marca que alguém precisa aprovar antes dela). Sai a conferência
 * (etapa repetida, dependência que não existe, dependência em círculo), a ordem em rodadas, onde a execução para em
 * cada modo (automático, só nas aprovações, passo a passo) e o que deixa de rodar se uma aprovação for negada.
 * É o desenho do fluxo: não executa, não guarda histórico nem retoma depois de pausa.
 */
export const MAX_ENTRADA = 100_000, MAX_ETAPAS = 200;
export type Etapa = { nome: string; chave: string; depende: string[]; aprovar: boolean; linha: number };
export type Modo = "automatico" | "aprovacoes" | "passo";
export const NOME_MODO: Record<Modo, string> = { automatico: "Automático", aprovacoes: "Só nas aprovações", passo: "Passo a passo" };
export type Fluxo = { etapas: Etapa[]; erros: string[]; rodadas: string[][]; ciclo: string[]; valido: boolean };

const chave = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " "), limpa = (s: string) => s.replace(/[\u0000-\u001f]+/g, " ").trim().slice(0, 80);
export function lerFluxo(texto: string): Fluxo {
  const etapas: Etapa[] = [], erros: string[] = [], vistas = new Map<string, Etapa>();
  String(texto ?? "").slice(0, MAX_ENTRADA).split(/\r?\n/).forEach((l, i) => {
    let t = l.trim(); if (!t || t.startsWith("#")) return; const aprovar = /\[\s*aprova(r|ção|cao)\s*\]/i.test(t); t = t.replace(/\[[^\]]*\]/g, " ");
    const [esq, dir = ""] = t.split("<-"), nome = limpa(esq), k = chave(nome); if (!k) { erros.push(`Linha ${i + 1}: falta o nome da etapa.`); return; }
    if (vistas.has(k)) { erros.push(`A etapa ${nome} aparece duas vezes (linhas ${vistas.get(k)!.linha} e ${i + 1}); fiquei com a primeira.`); return; }
    if (etapas.length >= MAX_ETAPAS) { if (!erros.some((e) => e.startsWith("São etapas demais"))) erros.push(`São etapas demais; li as primeiras ${MAX_ETAPAS}.`); return; }
    const e: Etapa = { nome, chave: k, depende: [...new Set(dir.split(/[,;]/).map(chave).filter(Boolean))], aprovar, linha: i + 1 }; vistas.set(k, e); etapas.push(e);
  });
  for (const e of etapas) { const boas: string[] = []; for (const d of e.depende) { if (d === e.chave) erros.push(`${e.nome} depende de si mesma.`); else if (!vistas.has(d)) erros.push(`${e.nome} depende de "${d}", que não é uma etapa do fluxo.`); else boas.push(d); } e.depende = boas; }
  const feito = new Set<string>(), rodadas: string[][] = []; let resto = [...etapas];
  while (resto.length) { const agora = resto.filter((e) => e.depende.every((d) => feito.has(d))); if (!agora.length) break; rodadas.push(agora.map((e) => e.nome)); for (const e of agora) feito.add(e.chave); resto = resto.filter((e) => !feito.has(e.chave)); }
  const ciclo = resto.map((e) => e.nome); if (ciclo.length) erros.push(`Dependência em círculo: ${ciclo.join(", ")} nunca podem começar, porque cada uma espera por outra do grupo.`);
  return { etapas, erros, rodadas, ciclo, valido: etapas.length > 0 && !ciclo.length && !erros.some((e) => e.includes("depende de")) };
}
/** As etapas diante das quais a execução para e espera uma pessoa, na ordem em que acontecem. */
export function paradas(f: Fluxo, modo: Modo): string[] {
  if (modo === "automatico") return []; const porNome = new Map(f.etapas.map((e) => [e.nome, e]));
  return f.rodadas.flat().filter((n) => modo === "passo" || porNome.get(n)!.aprovar);
}
/** Se a aprovação diante da etapa for negada: ela e tudo que depende dela, direta ou indiretamente, não rodam. */
export function seNegar(f: Fluxo, nome: string): string[] {
  const alvo = f.etapas.find((e) => e.chave === chave(nome)); if (!alvo) return []; const fora = new Set([alvo.chave]); let mudou = true;
  while (mudou) { mudou = false; for (const e of f.etapas) if (!fora.has(e.chave) && e.depende.some((d) => fora.has(d))) { fora.add(e.chave); mudou = true; } }
  return f.etapas.filter((e) => fora.has(e.chave)).map((e) => e.nome);
}
export function fluxoEmTexto(f: Fluxo, modo: Modo): string {
  const p = new Set(paradas(f, modo)), l = [`Fluxo de ${f.etapas.length} ${f.etapas.length === 1 ? "etapa" : "etapas"} em ${f.rodadas.length} ${f.rodadas.length === 1 ? "rodada" : "rodadas"}. Modo: ${NOME_MODO[modo].toLowerCase()}.`, ""];
  f.rodadas.forEach((r, i) => l.push(`Rodada ${i + 1}: ${r.map((n) => (p.has(n) ? `${n} (para antes)` : n)).join(", ")}`));
  if (f.erros.length) l.push("", "Problemas:", ...f.erros.map((e) => `- ${e}`));
  return l.join("\n") + "\n";
}
