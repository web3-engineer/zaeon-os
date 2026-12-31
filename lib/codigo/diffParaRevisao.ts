/**
 * DIFF PARA REVISÃO DE CONTEXTO NOVO (PURO): lê um diff unificado (o que sai de `git diff`), resume o que mudou por
 * arquivo, levanta os sinais que um revisor olha primeiro (código sem teste, mudança grande, banco, dependências,
 * depuração esquecida, teste desligado, checagem silenciada, cara de segredo) e escreve o pedido para um revisor que
 * não viu a conversa: objetivo, mapa, sinais, perguntas por linguagem e o formato da resposta. Não revisa: prepara.
 * Não executa nada e não conhece o resto do repositório, só as linhas do diff.
 */
export type Estado = "novo" | "apagado" | "renomeado" | "alterado";
export type ArquivoDoDiff = { caminho: string; de?: string; estado: Estado; mais: number; menos: number; linguagem: string; binario: boolean; teste: boolean; novas: { n: number; texto: string }[] };
export type Sinal = { id: string; grave: boolean; texto: string; onde: string[] };

const LING: [RegExp, string][] = [[/\.(tsx?|mts|cts)$/, "TypeScript"], [/\.(jsx?|mjs|cjs)$/, "JavaScript"], [/\.py$/, "Python"], [/\.(sql|prisma)$/, "Banco"], [/\.go$/, "Go"], [/\.rs$/, "Rust"], [/\.(java|kt)$/, "Java/Kotlin"], [/\.(css|scss)$/, "CSS"], [/\.(ya?ml|toml)$|Dockerfile$/, "Configuração"], [/\.(md|mdx|txt)$/, "Texto"], [/\.json$/, "JSON"], [/\.(sh|bash|zsh)$/, "Shell"]];
const linguagemDe = (c: string) => LING.find(([re]) => re.test(c))?.[1] ?? "Outro";
const ehTeste = (c: string) => /(\.|_)(test|spec)\.[a-z]+$|(^|\/)(tests?|__tests__|e2e)\/|(^|\/)test_[^/]+\.py$/.test(c);
const limpo = (c: string) => c.replace(/^"(.*)"$/, "$1").replace(/^[ab]\//, "").trim();

export function lerDiff(texto: string): ArquivoDoDiff[] {
  const out: ArquivoDoDiff[] = []; let a: ArquivoDoDiff | null = null, n = 0, velho = 0, novo = 0, teveTrecho = false;
  const abrir = (caminho: string): ArquivoDoDiff => { const f: ArquivoDoDiff = { caminho, estado: "alterado", mais: 0, menos: 0, linguagem: linguagemDe(caminho), binario: false, teste: ehTeste(caminho), novas: [] }; out.push(f); a = f; teveTrecho = false; velho = novo = 0; return f; };
  for (const l of String(texto ?? "").slice(0, 2_000_000).split(/\r?\n/)) {
    const f = a as ArquivoDoDiff | null;
    if (f && (velho > 0 || novo > 0) && l.startsWith("diff --git ")) velho = novo = 0; // contagem do cabeçalho não bateu: o próximo arquivo manda
    if (f && (velho > 0 || novo > 0)) { // dentro de um trecho: o cabeçalho disse quantas linhas vêm
      if (l.startsWith("+")) { f.mais++; if (f.novas.length < 4000) f.novas.push({ n, texto: l.slice(1) }); n++; novo--; }
      else if (l.startsWith("-")) { f.menos++; velho--; }
      else if (!l.startsWith("\\")) { n++; velho--; novo--; }
      continue;
    }
    const g = l.match(/^diff --git (?:"?a\/(.+?)"?) (?:"?b\/(.+?)"?)$/);
    if (g) { abrir(limpo(g[2])); continue; }
    if (l.startsWith("--- ")) continue;
    if (l.startsWith("+++ ")) { const c = limpo(l.slice(4).split("\t")[0]); if (c !== "/dev/null" && (!f || teveTrecho || f.binario)) abrir(c); continue; }
    if (!f) continue;
    if (/^new file mode/.test(l)) f.estado = "novo"; else if (/^deleted file mode/.test(l)) f.estado = "apagado";
    else if (/^rename from /.test(l)) { f.estado = "renomeado"; f.de = limpo(l.slice(12)); }
    else if (/^Binary files |^GIT binary patch/.test(l)) f.binario = true;
    else { const m = l.match(/^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/); if (m) { velho = m[1] === undefined ? 1 : Number(m[1]); n = Number(m[2]); novo = m[3] === undefined ? 1 : Number(m[3]); teveTrecho = true; } }
  }
  return out;
}
const SEGREDO = /\b(?:pass(?:word|wd)?|senha|secret|token|api[_-]?key)\w*\s*[:=]\s*["'`][^"'`\s${}<>]{8,}["'`]|-----BEGIN [A-Z ]*PRIVATE KEY-----|\bAKIA[0-9A-Z]{16}\b/i;
const NAO_SEGREDO = /process\.env|os\.environ|getenv|example|exemplo|changeme|xxx|placeholder|fake|falso|teste?/i;
export function sinaisDoDiff(arqs: readonly ArquivoDoDiff[]): Sinal[] {
  const s: Sinal[] = [], add = (id: string, grave: boolean, texto: string, onde: string[]) => { if (onde.length || id === "sem_teste" || id === "grande") s.push({ id, grave, texto, onde: [...new Set(onde)].slice(0, 12) }); };
  const codigo = arqs.filter((a) => !a.teste && !a.binario && a.estado !== "apagado" && !["Texto", "JSON", "Configuração", "CSS", "Banco", "Outro"].includes(a.linguagem)), testes = arqs.filter((a) => a.teste);
  const achar = (re: RegExp, quais = arqs, menos?: RegExp) => quais.flatMap((a) => a.novas.filter((l) => re.test(l.texto) && !(menos && menos.test(l.texto))).map((l) => `${a.caminho}:${l.n}`));
  const caminhos = (re: RegExp) => arqs.filter((a) => re.test(a.caminho)).map((a) => a.caminho);
  add("segredo", true, "Linha nova com cara de senha ou chave.", achar(SEGREDO, arqs.filter((a) => !a.teste), NAO_SEGREDO));
  add("env", true, "Arquivo de ambiente no diff.", caminhos(/(^|\/)\.env(\.(?!example|exemplo|sample)[\w.-]+)?$/));
  add("banco", true, "Mexe no esquema ou em migração do banco.", caminhos(/schema\.prisma$|(^|\/)migrations?\/|\.sql$/));
  add("teste_desligado", true, "Teste desligado ou isolado.", achar(/\b(?:it|test|describe)\.(?:skip|only)\s*\(|\bx(?:it|describe)\s*\(|@pytest\.mark\.skip|@unittest\.skip|\bt\.Skip\(/, testes));
  if (codigo.length && !testes.length) add("sem_teste", true, `${codigo.length === 1 ? "Um arquivo de código mudou" : `${codigo.length} arquivos de código mudaram`} e nenhum teste entrou no diff.`, codigo.map((a) => a.caminho));
  add("silenciado", false, "Checagem silenciada (any, ts-ignore, eslint-disable, noqa, type: ignore).", achar(/@ts-(?:ignore|nocheck|expect-error)|eslint-disable|:\s*any\b|\bas any\b|#\s*noqa|#\s*type:\s*ignore/, codigo));
  add("depuracao", false, "Saída de depuração esquecida.", achar(/\bconsole\.(?:log|debug)\s*\(|\bdebugger\b|^\s*print\s*\(|\bpdb\.set_trace\(|\bdbg!\(/, codigo));
  add("pendencia", false, "Pendência anotada no código novo (TODO, FIXME, HACK).", achar(/\b(?:TODO|FIXME|HACK|XXX)\b/));
  add("dependencias", false, "Muda dependências.", caminhos(/(^|\/)(package\.json|package-lock\.json|pnpm-lock\.yaml|yarn\.lock|requirements[\w.-]*\.txt|pyproject\.toml|go\.mod|go\.sum|Cargo\.(toml|lock))$/));
  add("infra", false, "Muda a esteira, o deploy ou o contêiner.", caminhos(/(^|\/)\.github\/workflows\/|(^|\/)Dockerfile|docker-compose|(^|\/)deploy/i));
  const mais = arqs.reduce((t, a) => t + a.mais, 0), gordos = arqs.filter((a) => a.mais > 300).map((a) => a.caminho);
  if (mais > 600 || gordos.length) add("grande", false, `Mudança grande (${mais} linhas novas): difícil de revisar de uma vez.`, gordos);
  return s.sort((x, y) => Number(y.grave) - Number(x.grave));
}
const PERGUNTAS: Record<string, string[]> = {
  TypeScript: ["Algum valor pode ser null ou undefined onde o código não espera?", "Promessa sem await ou erro engolido em catch?", "A entrada de fora (pedido, formulário, arquivo) é validada antes de usar?"],
  JavaScript: ["Algum valor pode ser undefined onde o código não espera?", "Promessa sem await ou erro engolido em catch?"],
  Python: ["Exceção ampla demais (except sem tipo) escondendo erro?", "Argumento padrão mutável ou estado compartilhado entre chamadas?", "Arquivo ou conexão aberta sem fechar?"],
  Banco: ["A migração roda em tabela cheia sem travar? Tem volta?", "A consulta nova tem índice? O campo novo aceita os dados antigos?"],
  Go: ["Erro devolvido e ignorado?", "Goroutine que nunca termina ou acesso concorrente sem trava?"],
  Rust: ["unwrap ou expect em caminho que pode falhar em produção?"],
  Shell: ["Variável sem aspas, falta de set -e, comando destrutivo sem conferência?"],
  Configuração: ["A mudança vale para todos os ambientes? Algum valor sensível ficou no arquivo?"],
};
const pl = (n: number, um: string, mais: string) => `${n} ${n === 1 ? um : mais}`;
export function resumoDoDiff(arqs: readonly ArquivoDoDiff[], sinais: readonly Sinal[]): string {
  if (!arqs.length) return "Não achei nenhum arquivo neste texto. Cole a saída de git diff.";
  const g = sinais.filter((x) => x.grave).length;
  return `${pl(arqs.length, "arquivo", "arquivos")}, +${arqs.reduce((t, a) => t + a.mais, 0)} −${arqs.reduce((t, a) => t + a.menos, 0)}; ${sinais.length ? `${pl(sinais.length, "sinal", "sinais")}${g ? `, ${g} para olhar primeiro` : ""}` : "nenhum sinal levantado"}.`;
}
const NOME_ESTADO: Record<Estado, string> = { novo: "novo", apagado: "apagado", renomeado: "renomeado", alterado: "alterado" };
/** o pedido para um revisor que não viu a conversa */
export function pedidoDeRevisao(diff: string, objetivo = "", maxDiff = 60_000): string {
  const arqs = lerDiff(diff), sinais = sinaisDoDiff(arqs), lings = [...new Set(arqs.filter((a) => !a.teste).map((a) => a.linguagem))].filter((l) => PERGUNTAS[l]);
  const L = ["# Pedido de revisão de código", "", "Você não viu a conversa que produziu esta mudança. Revise só pelo que está aqui e desconfie do que parece óbvio.", "", "## Objetivo da mudança", "", objetivo.trim() || "(quem pede não escreveu o objetivo: diga o que a mudança parece fazer antes de revisar)", "", "## O que mudou", "", resumoDoDiff(arqs, sinais), ""];
  for (const a of arqs) L.push(`- \`${a.caminho}\` (${a.linguagem}, ${NOME_ESTADO[a.estado]}${a.de ? ` de \`${a.de}\`` : ""}${a.binario ? ", binário" : `, +${a.mais} −${a.menos}`}${a.teste ? ", teste" : ""})`);
  if (sinais.length) { L.push("", "## Sinais para olhar primeiro", ""); for (const x of sinais) L.push(`- ${x.grave ? "[primeiro] " : ""}${x.texto}${x.onde.length ? ` ${x.onde.map((o) => `\`${o}\``).join(", ")}` : ""}`); }
  if (lings.length) { L.push("", "## Perguntas por linguagem", ""); for (const l of lings) L.push(`**${l}**`, ...PERGUNTAS[l].map((p) => `- ${p}`), ""); }
  L.push("", "## Como responder", "", "- Um achado por item: `arquivo:linha`, gravidade (alta, média ou baixa), o que está errado e uma entrada ou estado concreto que faz falhar.", "- Separe o que a mudança introduziu do que já existia.", "- Se não achou nada, diga o que conferiu e o que não deu para conferir só pelo diff.", "", "## Diff", "", "```diff", diff.length > maxDiff ? `${diff.slice(0, maxDiff)}\n[cortado: o diff tem ${diff.length} caracteres; peça o resto]` : diff.trimEnd(), "```");
  return `${L.join("\n").replace(/\n{3,}/g, "\n\n").trim()}\n`;
}
