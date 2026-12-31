/**
 * LISTA DE REPRODUTIBILIDADE DE UM EXPERIMENTO (PURO): lê o plano ou a seção de método que a pessoa escreveu e, para
 * dez itens que outra pessoa precisa para repetir o experimento, diz se o texto fala do assunto (com a frase) ou não
 * (com o que escrever). É busca de palavras, frase a frase: "fala do assunto" não é "está bem feito", e um texto que
 * usa outras palavras para a mesma coisa sai como faltando. Frase que nega o item ("não usamos semente") não conta.
 */
export const MAX_ENTRADA = 200_000;
export type Item = { chave: string; nome: string; escrever: string; frase: string | null };
export type Leitura = { itens: Item[]; atendidos: number; frases: number };

const ITENS: { chave: string; nome: string; escrever: string; re: RegExp }[] = [
  { chave: "base", nome: "Linha de base", escrever: "Com o que o resultado é comparado: método anterior, grupo controle ou placebo.", re: /\b(baselines?|linhas? de base|grupo[- ]controle|controle negativo|controle positivo|placebo|compar(amos|ado|ada|ados|adas|ação|ed|ison) (com|contra|a[os]?|to|with|against)|estado da arte|state of the art)\b/i },
  { chave: "dados", nome: "Dados e origem", escrever: "De onde vêm os dados ou as amostras, com versão ou data de coleta.", re: /\b(conjunto de dados|base de dados|datasets?|corpus|amostras? (foram |fo[ir] )?(coletad|obtid|adquirid)|coleta(dos|das|mos)?\b.{0,40}\b(em|de|entre|no|na)\b|data (was|were) collected|dispon[ií]vel em|fornecid[oa]s? por)\b/i },
  { chave: "tamanho", nome: "Tamanho da amostra", escrever: "Quantas unidades (pessoas, amostras, exemplos) e por que esse número.", re: /(\bn\s*=\s*\d|\b\d[\d.,]*\s+(participantes|pacientes|adultos|crian[çc]as|volunt[aá]rios|estudantes|alunos|pessoas|mulheres|homens|casos|amostras|exemplos|imagens|indiv[ií]duos|sujeitos|animais|registros|observações|samples|subjects|participants|examples)\b|tamanho (da|de) amostra|sample size|c[aá]lculo (de|do) poder)/i },
  { chave: "divisao", nome: "Separação entre ajuste e teste", escrever: "Como foi separado o que ajusta do que avalia: treino e teste, validação cruzada ou sorteio dos grupos.", re: /\b(treino e teste|treinamento e teste|train(ing)?[/ -](and )?test|valida[çc][ãa]o cruzada|cross[- ]validation|k[- ]fold|hold[- ]?out|conjunto de (teste|validação)|randomizad[oa]s?|aleatorizad[oa]s?|sorte(io|ad[oa]s?) (dos|das|em|entre|para)|ordem (sorteada|aleat[oó]ria)|randomi[sz]ed|duplo[- ]cego|double[- ]blind)\b/i },
  { chave: "repeticao", nome: "Repetições e semente", escrever: "Quantas vezes o experimento foi repetido e, se há sorteio, com que sementes.", re: /(\b(sementes?|seeds?|repeti[çc][õo]es|repetid[oa]s?|r[eé]plicas?|triplicata|duplicata|replicates?)\b|\b\d+\s+(execu[çc][õo]es|rodadas|runs|trials)\b)/i },
  { chave: "metrica", nome: "Medida do resultado", escrever: "O que é medido e como se calcula: a métrica ou o desfecho principal.", re: /\b(m[eé]tricas?|desfecho|outcome|acur[aá]cia|accuracy|precis[ãa]o|recall|sensibilidade|especificidade|f1|auc|rmse|erro (m[eé]dio|quadr[aá]tico)|medid[oa]s? (por|pel[oa]|em|com)|aplic(amos|ad[oa]s?|ou-se) (um|uma|o|a) (teste|question[aá]rio|escala|prova)|pontua[çc][ãa]o|escore|score|measured (by|as|with)|vari[aá]vel (dependente|resposta))\b/i },
  { chave: "variacao", nome: "Variação do resultado", escrever: "Como a incerteza é relatada: desvio padrão, intervalo de confiança ou teste estatístico.", re: /(\b(desvio[- ]padr[ãa]o|standard deviation|intervalos? de confian[çc]a|confidence intervals?|erro[- ]padr[ãa]o|teste t|anova|qui[- ]quadrado|mann[- ]whitney|wilcoxon|bootstrap|signific[aâ]ncia|vari[aâ]ncia)\b|\bp\s*[<=]\s*0[.,]\d|±)/i },
  { chave: "ambiente", nome: "Ambiente e versões", escrever: "Equipamento, programas e versões usados (ou marca e modelo dos instrumentos).", re: /(\b(vers[ãa]o|version)\s*\d|\bv\d+\.\d+|\b(python|pytorch|tensorflow|scikit|matlab|spss|stata|ubuntu|cuda)\b|\bR\s+\d\.\d|\b(gpu|cpu|hardware|processador|espectr[oô]metr[oa]|cromat[oó]graf[oa]|microsc[oó]pio|equipamento|instrumento)\b.{0,60}\b(modelo|marca|nvidia|intel|amd|agilent|thermo|shimadzu|zeiss|leica|\d{3,})\b)/i },
  { chave: "disponivel", nome: "Código e dados disponíveis", escrever: "Onde estão o código e os dados para quem quiser repetir, ou por que não podem ser abertos.", re: /(\b(github|gitlab|zenodo|osf\.io|figshare|dataverse|reposit[oó]rio|repository|material suplementar|supplementary material)\b|\b(c[oó]digo|dados|code|data)\b.{0,50}\b(dispon[ií]ve(l|is)|available|sob pedido|upon request|abert[oa]s?|public[oa]s?)\b|doi:\s*10\.)/i },
  { chave: "regra", nome: "Regra decidida antes", escrever: "O que foi decidido antes de ver o resultado: hipótese, critério de exclusão ou de parada.", re: /\b(hip[oó]tese|hypothes[ie]s|pr[eé][- ]?registr|preregist|crit[eé]rios? de (exclus[ãa]o|inclus[ãa]o|parada)|(exclusion|inclusion|stopping) criteri|parada antecipada|early stopping|definid[oa]s? (antes|a priori|previamente)|a priori)\b/i },
];
const NEGA = /\b(n[ãa]o|sem|nenhum[a]?|nunca|not|without)\b[^.;]{0,40}$/i, NEGA_DENTRO = /\b(n[ãa]o|nunca|not)\b/i;
export const NOMES = ITENS.map((i) => i.nome);
export function lerPlano(texto: string): Leitura {
  const frases = String(texto ?? "").slice(0, MAX_ENTRADA).replace(/\s+/g, " ").split(/(?<=[.!?;])\s+(?=[A-ZÀ-Ú0-9(])/).map((f) => f.trim()).filter((f) => f.length >= 4);
  const itens = ITENS.map(({ chave, nome, escrever, re }) => { let frase: string | null = null; for (const f of frases) { const m = re.exec(f); if (m && !NEGA.test(f.slice(0, m.index)) && !NEGA_DENTRO.test(m[0])) { frase = f.length > 240 ? f.slice(0, 240) + "…" : f; break; } } return { chave, nome, escrever, frase }; });
  return { itens, atendidos: itens.filter((i) => i.frase).length, frases: frases.length };
}
export function listaEmMarkdown(l: Leitura): string {
  const tem = l.itens.filter((i) => i.frase), falta = l.itens.filter((i) => !i.frase), o = [`# Lista de reprodutibilidade`, "", `O texto fala de ${l.atendidos} dos ${l.itens.length} itens.`];
  if (falta.length) o.push("", "## Falta escrever", "", ...falta.map((i) => `- [ ] ${i.nome}. ${i.escrever}`));
  if (tem.length) o.push("", "## O texto já fala de", "", ...tem.map((i) => `- [x] ${i.nome}: “${i.frase}”`));
  return o.join("\n") + "\n";
}
