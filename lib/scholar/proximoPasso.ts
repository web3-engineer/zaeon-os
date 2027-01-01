/**
 * PRÓXIMO PASSO DO EXPERIMENTO (PURO): depois de algumas tentativas, a pessoa informa o resultado de cada uma (a primeira
 * é a linha de base) e recebe uma de quatro decisões, com a regra que levou a ela:
 *  - seguir: a meta foi atingida além do ruído;
 *  - mudar de rumo: nada ganhou da base em três tentativas ou mais, ou as três últimas não melhoraram o melhor anterior;
 *  - ramificar: as duas melhores empatam dentro do ruído e as duas ganham da base: vale repetir as duas antes de escolher;
 *  - refinar: ainda está melhorando (ou há poucas tentativas para dizer o contrário).
 * O ruído é o maior desvio informado; sem desvio nenhum, usa 1% da base e diz isso. São regras simples sobre os números
 * digitados: não substituem um teste estatístico nem conhecem o custo de cada tentativa.
 */
export const MAX_ENTRADA = 100_000, MAX_TENTATIVAS = 200;
export type Tentativa = { nome: string; valor: number; desvio: number | null; linha: number };
export type Decisao = "seguir" | "refinar" | "mudar" | "ramificar";
export const NOME_DECISAO: Record<Decisao, string> = { seguir: "Seguir em frente", refinar: "Refinar", mudar: "Mudar de rumo", ramificar: "Ramificar e comparar" };
export type Passo = { decisao: Decisao; motivo: string; fazer: string; base: Tentativa; melhor: Tentativa; ganho: number; ruido: number; ruidoEstimado: boolean; faltam: number | null; avisos: string[] };

const n = (s: string) => { const t = s.trim().replace(/%$/, "").replace(/\s/g, ""), v = /^-?\d{1,3}(\.\d{3})+,\d+$/.test(t) ? t.replace(/\./g, "").replace(",", ".") : t.replace(",", "."); return /^-?(\d+\.?\d*|\.\d+)(e-?\d+)?$/i.test(v) ? Number(v) : NaN; };
export function lerTentativas(texto: string): { tentativas: Tentativa[]; ignoradas: number[]; cortado: boolean } {
  const bruto = String(texto ?? ""), tentativas: Tentativa[] = [], ignoradas: number[] = []; let cortado = bruto.length > MAX_ENTRADA;
  bruto.slice(0, MAX_ENTRADA).split(/\r?\n/).forEach((l, i) => {
    const t = l.trim(); if (!t || t.startsWith("#")) return;
    const p = t.split(/[;\t|]/).map((x) => x.trim()), [nome, v, d] = p.length >= 2 ? p : (() => { const m = /^(.*\S)\s+(-?[\d.,]+%?(?:e-?\d+)?)$/i.exec(t); return m ? [m[1], m[2]] : [t]; })();
    const valor = n(v ?? ""), desvio = d ? Math.abs(n(d.replace(/^±\s*/, ""))) : null;
    if (!nome || !Number.isFinite(valor)) { if (!(tentativas.length === 0 && ignoradas.length === 0 && /[a-z]/i.test(v ?? "x"))) ignoradas.push(i + 1); return; } // a primeira linha pode ser o cabeçalho
    if (tentativas.length >= MAX_TENTATIVAS) { cortado = true; return; }
    tentativas.push({ nome: nome.replace(/[\u0000-\u001f]+/g, " ").slice(0, 80), valor, desvio: desvio !== null && Number.isFinite(desvio) ? desvio : null, linha: i + 1 });
  });
  return { tentativas, ignoradas, cortado };
}

const fmt = (x: number) => (Math.abs(x) >= 100 ? x.toFixed(1) : Math.abs(x) >= 1 ? x.toFixed(2) : x.toPrecision(3)).replace(/\.?0+$/, "").replace(".", ",") || "0";
export function proximoPasso(ts: Tentativa[], o: { maiorMelhor?: boolean; alvo?: number | null } = {}): Passo | null {
  if (ts.length < 2) return null;
  const sinal = o.maiorMelhor === false ? -1 : 1, v = (t: Tentativa) => sinal * t.valor, base = ts[0], avisos: string[] = [];
  const desvios = ts.map((t) => t.desvio).filter((d): d is number => d !== null), ruidoEstimado = !desvios.length, ruido = ruidoEstimado ? Math.abs(base.valor) * 0.01 : Math.max(...desvios);
  if (ruidoEstimado) avisos.push(`Nenhuma tentativa traz o desvio; usei 1% da base (${fmt(ruido)}) como ruído. Com repetições de verdade a decisão fica mais firme.`);
  const ordem = [...ts].sort((a, b) => v(b) - v(a) || a.linha - b.linha), melhor = ordem[0], segundo = ordem[1], ganho = v(melhor) - v(base);
  const alvo = typeof o.alvo === "number" && Number.isFinite(o.alvo) ? o.alvo : null, faltam = alvo === null ? null : Math.max(0, sinal * alvo - v(melhor));
  const ult = ts.slice(-3), antes = ts.slice(0, -3), melhorAntes = antes.length ? Math.max(...antes.map(v)) : -Infinity, avancoRecente = Math.max(...ult.map(v)) - melhorAntes;
  const r = (decisao: Decisao, motivo: string, fazer: string): Passo => ({ decisao, motivo, fazer, base, melhor, ganho, ruido, ruidoEstimado, faltam, avisos });
  if (ts.length < 3) avisos.push("Com duas tentativas só dá para comparar uma com a outra; a tendência ainda não aparece.");
  if (alvo !== null && faltam === 0 && ganho > ruido) return r("seguir", `${melhor.nome} chegou a ${fmt(melhor.valor)}, que atinge a meta de ${fmt(alvo)} e ganha da base por ${fmt(ganho)}, mais que o ruído de ${fmt(ruido)}.`, `Repetir ${melhor.nome} para confirmar e passar à etapa seguinte.`);
  if (alvo !== null && faltam === 0) avisos.push("A meta já era atingida pela base, ou o ganho não passa do ruído: a meta não distingue as tentativas.");
  if (ts.length >= 4 && ganho <= ruido) return r("mudar", `Em ${ts.length - 1} tentativas nenhuma ganhou da base (${fmt(base.valor)}) por mais que o ruído de ${fmt(ruido)}.`, "Rever a hipótese: o que foi tentado não mexe no resultado.");
  if (ts.length >= 5 && avancoRecente <= ruido) return r("mudar", `As três últimas tentativas não passaram do melhor anterior por mais que o ruído de ${fmt(ruido)}: o ganho parou em ${fmt(melhor.valor)}.`, `Guardar ${melhor.nome} como o melhor desta linha e tentar outra abordagem.`);
  if (melhor !== base && segundo !== base && ganho > ruido && v(segundo) - v(base) > ruido && v(melhor) - v(segundo) <= ruido) return r("ramificar", `${melhor.nome} (${fmt(melhor.valor)}) e ${segundo.nome} (${fmt(segundo.valor)}) ganham da base e diferem em ${fmt(v(melhor) - v(segundo))}, dentro do ruído de ${fmt(ruido)}.`, `Repetir as duas mais vezes, ou testar as duas juntas, antes de escolher uma.`);
  const passos = ts.slice(1).map((t, i) => v(t) - Math.max(...ts.slice(0, i + 1).map(v))).filter((d) => d > 0), medio = passos.length ? passos.reduce((s, d) => s + d, 0) / passos.length : 0;
  const quantas = faltam && medio > 0 ? Math.ceil(faltam / medio) : null;
  return r("refinar", ganho > ruido ? `${melhor.nome} ganha da base por ${fmt(ganho)}, mais que o ruído de ${fmt(ruido)}, e ainda há avanço recente.` : `Ainda não há ganho além do ruído de ${fmt(ruido)}, mas são poucas tentativas para desistir.`, quantas ? `Continuar ajustando a partir de ${melhor.nome}. No ritmo médio dos avanços, faltam cerca de ${quantas} ${quantas === 1 ? "tentativa" : "tentativas"} para a meta.` : `Continuar ajustando a partir de ${melhor.nome}.`);
}
export const passoEmTexto = (p: Passo): string => [`${NOME_DECISAO[p.decisao]}.`, p.motivo, p.fazer, ...p.avisos].join(" ");
