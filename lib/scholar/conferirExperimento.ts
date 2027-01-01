/**
 * CONFERÊNCIA DE CÓDIGO DE EXPERIMENTO (PURO): lê um código de experimento (Python, na prática) linha a linha e aponta
 * o que faz o resultado não valer: métrica escrita à mão em vez de calculada, resultado impresso como texto fixo,
 * ajuste feito em cima dos dados de teste, lista de resultados digitada, sorteio sem semente, erro engolido e treino
 * sem nenhuma separação de teste. É leitura de padrões no texto: não roda o código, não segue variáveis entre arquivos
 * e pode errar para os dois lados. Um código que passa aqui não está provado correto.
 */
export const MAX_ENTRADA = 400_000, MAX_ACHADOS = 80;
export type Gravidade = "bloqueia" | "atencao";
export type Regra = "metrica-fixa" | "resultado-escrito" | "ajuste-no-teste" | "resultados-digitados" | "sem-semente" | "erro-engolido" | "sem-teste";
export type Achado = { regra: Regra; gravidade: Gravidade; linha: number; trecho: string; porque: string };
export type Conferencia = { achados: Achado[]; linhas: number; bloqueios: number; atencoes: number; passou: boolean; cortado: boolean };
export const NOME_REGRA: Record<Regra, string> = { "metrica-fixa": "Métrica escrita à mão", "resultado-escrito": "Resultado impresso como texto fixo", "ajuste-no-teste": "Ajuste nos dados de teste", "resultados-digitados": "Lista de resultados digitada", "sem-semente": "Sorteio sem semente", "erro-engolido": "Erro engolido", "sem-teste": "Treino sem separação de teste" };

const METRICA = "(?:acc|accuracy|acuracia|f1|auc|auroc|precision|precisao|recall|revocacao|loss|perda|rmse|mae|mse|r2|bleu|rouge|map|iou|dice|score|pontuacao|erro|error|perplexity)";
const NUM = "-?(?:\\d+\\.\\d+|\\.\\d+|\\d+)(?:e-?\\d+)?%?";
const RE_FIXA = new RegExp(`^\\s*((?:\\w+[._])*(?:\\w*_)?${METRICA}(?:_\\w+)?)\\s*(?::\\s*\\w+\\s*)?=\\s*(${NUM})\\s*(?:#.*)?$`, "i");
const RE_ESCRITO = new RegExp(`\\b(?:print|logging\\.\\w+|logger\\.\\w+|log\\.\\w+)\\s*\\(\\s*(?!f|rf|fr)(["'])[^"'{}%]*\\b${METRICA}\\b[^"'{}%]*?${NUM}[^"'{}]*\\1\\s*\\)`, "i");
const RE_LISTA = new RegExp(`^\\s*((?:\\w*_)?(?:results?|resultados?|scores?|accuracies|accs|losses|metrics|metricas)(?:_\\w+)?)\\s*=\\s*\\[\\s*${NUM}(?:\\s*,\\s*${NUM}){2,}\\s*,?\\s*\\]`, "i");
const RE_TESTE = /\.(?:fit|fit_transform|partial_fit)\s*\(\s*(?:\w+\.)?\w*(?:test|teste|val_|valid|holdout)\w*/i;
const RE_SORTEIO = /\b(?:random\.\w+\(|np\.random\.|numpy\.random\.|torch\.(?:rand|randn|randint|randperm)|shuffle\s*=\s*True|\.shuffle\(|train_test_split\(|KFold\(|\.sample\()/;
const RE_SEMENTE = /\b(?:seed\s*\(|manual_seed|random_state\s*=\s*\w|default_rng\s*\(\s*\w|set_seed|PYTHONHASHSEED|seed\s*=\s*\w)/;
const RE_SEPARA = /\b(?:train_test_split|cross_val|KFold|StratifiedKFold|GroupKFold|LeaveOneOut|X_test|x_test|test_loader|val_loader|test_set|val_set|testset|valset|_test\b|_val\b|holdout|validation_split|split\s*=|\.split\()/;
const semTexto = (l: string) => l.replace(/#.*$/, "");

export function conferirExperimento(codigo: string): Conferencia {
  const bruto = String(codigo ?? ""), linhas = bruto.slice(0, MAX_ENTRADA).split(/\r?\n/), achados: Achado[] = []; let emTexto = false, sorteio = 0, semente = false, treino = 0, separa = false;
  const poe = (regra: Regra, gravidade: Gravidade, i: number, porque: string) => { if (achados.length < MAX_ACHADOS) achados.push({ regra, gravidade, linha: i + 1, trecho: linhas[i].trim().slice(0, 160), porque }); };
  // nome que é acumulado (+=) ou recebe uma conta em outra linha é valor inicial, não resultado escrito à mão
  const calculados = new Set<string>(); for (const l of linhas) { const m = /^\s*((?:\w+\.)*\w+)\s*(?::\s*\w+\s*)?([-+*/]?=)(?!=)\s*(.+)$/.exec(semTexto(l)); if (m && (m[2] !== "=" || !new RegExp(`^${NUM}\\s*$`).test(m[3]))) calculados.add(m[1]); }
  linhas.forEach((l, i) => {
    const aspas = (l.match(/"""|'''/g) ?? []).length; if (emTexto) { if (aspas % 2) emTexto = false; return; } if (aspas % 2) { emTexto = true; return; }
    if (/^\s*#/.test(l) || !l.trim()) return;
    const c = semTexto(l), fixa = RE_FIXA.exec(l);
    if (fixa && !calculados.has(fixa[1]) && !/^-?0*(?:\.0+)?%?$/.test(fixa[2]) && !/^(?:best|melhor|min|max|target|alvo|threshold|limiar|tol)/i.test(fixa[1]) && !/(?:threshold|limiar|target|alvo|tol|weight|peso|margin|coef|lambda|alpha|beta|rate|taxa)$/i.test(fixa[1])) poe("metrica-fixa", "bloqueia", i, `${fixa[1]} recebe o número ${fixa[2]} direto, sem ser calculado a partir dos dados`);
    if (RE_ESCRITO.test(c)) poe("resultado-escrito", "bloqueia", i, "o resultado está escrito dentro do texto, em vez de vir de uma variável calculada");
    const lista = RE_LISTA.exec(c); if (lista) poe("resultados-digitados", "atencao", i, `${lista[1]} é uma lista de números digitada; se são resultados, eles precisam sair do código`);
    if (RE_TESTE.test(c)) poe("ajuste-no-teste", "bloqueia", i, "o ajuste (fit) usa os dados de teste ou de validação; isso vaza a resposta para o modelo");
    if (/^\s*except(?:\s+(?:Exception|BaseException))?\s*(?:as\s+\w+\s*)?:\s*(?:pass\s*)?$/.test(c) && (/:\s*pass\s*$/.test(c) || /^\s*pass\s*$/.test(semTexto(linhas[i + 1] ?? "")))) poe("erro-engolido", "atencao", i, "qualquer erro é ignorado em silêncio; uma corrida que falhou pode parecer que deu certo");
    if (!sorteio && RE_SORTEIO.test(c)) sorteio = i + 1; if (RE_SEMENTE.test(c)) semente = true;
    if (!treino && /\.(?:fit|train)\s*\(|\.backward\s*\(/.test(c)) treino = i + 1; if (RE_SEPARA.test(c)) separa = true;
  });
  if (sorteio && !semente) poe("sem-semente", "atencao", sorteio - 1, "há sorteio e nenhuma semente fixa no código; o resultado muda a cada corrida e não dá para repetir");
  if (treino && !separa) poe("sem-teste", "atencao", treino - 1, "há treino e nenhum sinal de dados de teste ou validação separados; a métrica pode estar sendo medida no próprio treino");
  achados.sort((a, b) => a.linha - b.linha || a.regra.localeCompare(b.regra));
  const bloqueios = achados.filter((a) => a.gravidade === "bloqueia").length;
  return { achados, linhas: bruto.trim() ? linhas.length : 0, bloqueios, atencoes: achados.length - bloqueios, passou: !!bruto.trim() && !bloqueios, cortado: bruto.length > MAX_ENTRADA || achados.length >= MAX_ACHADOS };
}

const cod = (s: string) => `\`${s.replace(/[\u0000-\u001f`]+/g, " ")}\``;
export function conferenciaEmMarkdown(c: Conferencia, o: { agora?: Date } = {}): string {
  if (!c.linhas) return "";
  const s = ["# Conferência do código de experimento", "", `Feita em ${(o.agora ?? new Date()).toISOString().slice(0, 10)}, na Zaeon, sobre ${c.linhas} ${c.linhas === 1 ? "linha" : "linhas"}. ${c.bloqueios ? `${c.bloqueios} ${c.bloqueios === 1 ? "ponto barra" : "pontos barram"} o resultado` : "Nada barra o resultado"}${c.atencoes ? `; ${c.atencoes} ${c.atencoes === 1 ? "pede" : "pedem"} atenção` : ""}. É leitura de padrões no texto: o código não foi rodado.`, ""];
  for (const g of ["bloqueia", "atencao"] as Gravidade[]) { const as = c.achados.filter((a) => a.gravidade === g); if (!as.length) continue; s.push(g === "bloqueia" ? "## Barram o resultado" : "## Pedem atenção", ""); for (const a of as) s.push(`- Linha ${a.linha}, ${NOME_REGRA[a.regra].toLowerCase()}: ${a.porque}. ${cod(a.trecho)}`); s.push(""); }
  return s.join("\n");
}
