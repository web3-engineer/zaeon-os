/**
 * RIGOR DOS RESULTADOS (PURO): lê a seção de resultados ou a discussão de um trabalho e aponta, frase por frase, onde
 * o texto promete mais do que o que foi medido sustenta. São seis sinais de formato, sem modelo e sem rede:
 *   causa        afirma causa, mas o próprio texto descreve um estudo observacional e não fala em sorteio nem controle;
 *   significancia fala em significância ou valor de p sem dizer o tamanho do efeito nem o intervalo na mesma frase;
 *   quase        “marginalmente significativo”, “tendência à significância”, p entre 0,05 e 0,10 tratado como achado;
 *   absoluto     “prova”, “comprova”, “sempre”, “todos” (a não ser negado: “não prova”);
 *   amostra      n menor que 30 em algum grupo;
 *   e dois avisos do texto inteiro: não há limitações declaradas; há média sem medida de variação.
 * É triagem para a pessoa reler a frase: não julga se a conclusão está certa.
 */
export type TipoDeAchado = "causa" | "significancia" | "quase" | "absoluto" | "amostra";
export type AvisoGeral = "sem_limitacoes" | "media_sem_variacao";
export type Achado = { tipo: TipoDeAchado; frase: string; gatilho: string };
export type RigorDosResultados = { frases: number; achados: Achado[]; avisos: AvisoGeral[]; desenho: "experimental" | "observacional" | "indefinido" };

export const NOME: Record<TipoDeAchado, string> = { causa: "Causa afirmada em estudo observacional", significancia: "Significância sem tamanho do efeito", quase: "Quase significativo tratado como achado", absoluto: "Afirmação absoluta", amostra: "Amostra pequena" };
export const CONSELHO: Record<TipoDeAchado, string> = {
  causa: "Troque por “está associado a” ou diga que desenho permitiria falar em causa.",
  significancia: "Acrescente o tamanho do efeito (diferença, d, r, razão) e o intervalo de confiança.",
  quase: "Relate o valor de p como está e não conclua a partir dele.",
  absoluto: "Diga o que os dados mostram, nesta amostra e nestas condições.",
  amostra: "Diga que o resultado é preliminar e não generalize para a população.",
};
export const NOME_DO_AVISO: Record<AvisoGeral, string> = { sem_limitacoes: "O texto não declara limitações nem ameaças à validade.", media_sem_variacao: "Há média sem medida de variação (desvio padrão, erro padrão ou intervalo)." };

const sem = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const EXPERIMENTAL = /randomizad|aleatorizad|aleatoriamente|sorteio|sortead|grupo[- ]controle|grupo de controle|ensaio clinico|experimento controlado|duplo[- ]cego|randomi[sz]ed|control group|placebo/;
const OBSERVACIONAL = /correlac|associac|transversal|observacional|questionario|survey|levantamento|coorte|caso[- ]controle|cross[- ]sectional|observational|regressao/;
const CAUSA = /\b(causa(?:m|ram|ou)?|provoca(?:m|ram|ou)?|leva(?:m|ram|ou)? a|faz(?:em)? com que|resulta(?:m|ram|ou)? em|e responsavel por|sao responsaveis por|por causa d[aeo]s?|gera(?:m|ram|ou)?|produz(?:em|iu|iram)?|causes?|caused|leads? to|results? in)\b/;
const SIGNIF = /significativ|significan|\bp\s*[<=>]\s*0?[.,]\d+|p-?valor|p-?value/;
const EFEITO = /tamanho d[eo] efeito|effect size|\bd\s*=|\br\s*=|\br2\s*=|\beta\s*=|odds|razao de (chances|risco|prevalencia)|\b(or|rr|hr)\s*=|ic\s*(de\s*)?9\d|intervalo de confianca|confidence interval|\bci\b|diferenca (media )?de\s*[\d-]|\d+([.,]\d+)?\s*(%|pontos|p\.p\.)/;
const QUASE = /marginalmente significativ|tendencia (a|de|para a?) significancia|quase significativ|proxim[oa] d[ae] significancia|borderline|approached significance|marginally significant|\bp\s*[=<]\s*0?[.,]0[6-9]\d*|\bp\s*=\s*0?[.,]10?\b/;
const ABSOLUTO = /\b(prova(?:m|ram|ou)? que|comprova(?:m|ram|ou)?|fica provado|demonstra(?:m)? definitivamente|sem duvida|inquestionavel|sempre|nunca|todos os|todas as|garante(?:m)?|proves?|always|never|undoubtedly)\b/;
const NEGADO = /\b(nao|nem|not|sem)\s+(\w+\s+){0,2}$/;

export function frasesDe(texto: string): string[] {
  return String(texto ?? "").slice(0, 200_000).replace(/\r\n?/g, "\n").replace(/(\d)\.(\d)/g, "$1\u0001$2").split(/(?<=[.!?])\s+|\n{2,}/).map((f) => f.replace(/\u0001/g, ".").replace(/\s+/g, " ").trim()).filter((f) => f.length > 8);
}
const achar = (re: RegExp, s: string): string | null => { const m = s.match(re); if (!m || m.index === undefined) return null; return NEGADO.test(s.slice(0, m.index)) ? null : m[0]; };
/** `desenho` informa o desenho do estudo quando ele está declarado FORA do trecho (ex.: no Método, lendo só os Resultados) */
export function rigorDosResultados(texto: string, opc: { desenho?: "experimental" | "observacional" } = {}): RigorDosResultados {
  const frases = frasesDe(texto), tudo = sem(frases.join(" ")), exp = opc.desenho ? opc.desenho === "experimental" : EXPERIMENTAL.test(tudo), obs = opc.desenho ? opc.desenho === "observacional" : OBSERVACIONAL.test(tudo), achados: Achado[] = [];
  const por = (tipo: TipoDeAchado, frase: string, gatilho: string) => achados.push({ tipo, frase: frase.length > 320 ? `${frase.slice(0, 320)}…` : frase, gatilho });
  for (const f of frases) {
    const s = sem(f);
    if (obs && !exp) { const g = achar(CAUSA, s); if (g) por("causa", f, g); }
    const q = s.match(QUASE); if (q) por("quase", f, q[0]); else if (SIGNIF.test(s) && !EFEITO.test(s)) por("significancia", f, s.match(SIGNIF)![0]);
    const a = achar(ABSOLUTO, s); if (a) por("absoluto", f, a);
    const ns = [...s.matchAll(/\bn\s*=\s*(\d{1,6})\b/g)].map((m) => Number(m[1])).filter((n) => n > 0 && n < 30); if (ns.length) por("amostra", f, `n = ${Math.min(...ns)}`);
  }
  const avisos: AvisoGeral[] = [];
  if (frases.length >= 3 && !/limitac|limitation|ameacas? a validade|threats? to validity|ressalva/.test(tudo)) avisos.push("sem_limitacoes");
  if (/\bmedi[ao]s?\b|\bmean\b/.test(tudo) && !/desvio[- ]padrao|\bdp\s*=|\bsd\s*=|±|erro[- ]padrao|intervalo de confianca|ic\s*(de\s*)?9\d|standard deviation|variancia|amplitude/.test(tudo)) avisos.push("media_sem_variacao");
  return { frases: frases.length, achados, avisos, desenho: exp ? "experimental" : obs ? "observacional" : "indefinido" };
}
const pl = (n: number, um: string, mais: string) => `${n} ${n === 1 ? um : mais}`;
export function resumoDoRigor(r: RigorDosResultados): string {
  const n = r.achados.length + r.avisos.length;
  return n ? `${pl(r.frases, "frase lida", "frases lidas")}: ${pl(r.achados.length, "apontamento", "apontamentos")}${r.avisos.length ? ` e ${pl(r.avisos.length, "aviso geral", "avisos gerais")}` : ""}.` : `${pl(r.frases, "frase lida", "frases lidas")}: nenhum dos sinais apareceu.`;
}
export function rigorEmTexto(r: RigorDosResultados): string {
  const l = ["Rigor dos resultados", resumoDoRigor(r), ""];
  for (const t of Object.keys(NOME) as TipoDeAchado[]) { const as = r.achados.filter((a) => a.tipo === t); if (!as.length) continue; l.push(`${NOME[t]} (${as.length}). ${CONSELHO[t]}`); for (const a of as) l.push(`  - “${a.frase}” [${a.gatilho}]`); l.push(""); }
  for (const a of r.avisos) l.push(`Aviso: ${NOME_DO_AVISO[a]}`);
  return `${l.join("\n").trim()}\n`;
}
