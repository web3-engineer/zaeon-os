/**
 * REVISÃO DE SEGURANÇA DE UM TRECHO DE CÓDIGO (PURO): passa linha por linha por padrões conhecidos de falha em
 * JavaScript/TypeScript, Python e PHP e devolve cada achado com a categoria do OWASP Top 10 (2021), a gravidade e o
 * conserto. É para quem está aprendendo rever o próprio código: triagem por padrão de texto, sem executar nada, sem
 * modelo e sem rede. Não segue o dado de uma função para outra, então deixa passar falha de verdade e aponta coisa
 * que está certa; não substitui revisão nem ferramenta de análise.
 */
export type Gravidade = "alta" | "media" | "baixa";
export type Categoria = "A01" | "A02" | "A03" | "A05" | "A07" | "A08" | "A09" | "A10";
export type Achado = { linha: number; trecho: string; regra: string; categoria: Categoria; gravidade: Gravidade; texto: string; conserto: string };

export const NOME_DA_CATEGORIA: Record<Categoria, string> = {
  A01: "A01 Quebra de controle de acesso", A02: "A02 Falhas criptográficas", A03: "A03 Injeção", A05: "A05 Configuração insegura",
  A07: "A07 Falhas de identificação e autenticação", A08: "A08 Falhas de integridade de software e dados", A09: "A09 Falhas de registro e monitoramento", A10: "A10 Requisição forjada pelo servidor (SSRF)",
};
export const NOME_DA_GRAVIDADE: Record<Gravidade, string> = { alta: "Alta", media: "Média", baixa: "Baixa" };
type Regra = { id: string; categoria: Categoria; gravidade: Gravidade; re: RegExp; menos?: RegExp; texto: string; conserto: string };
const ENTRADA = String.raw`(?:req(?:uest)?\.(?:query|params|body|args|form|GET|POST|values|json)|\$_(?:GET|POST|REQUEST)|params\.|searchParams\.get|input\()`;
const REGRAS: Regra[] = [
  { id: "eval", categoria: "A03", gravidade: "alta", re: /\beval\s*\((?!\s*["'`][^"'`$]*["'`]\s*\))|\bnew\s+Function\s*\(/, texto: "Executa texto como código.", conserto: "Não monte código a partir de texto; para dados use JSON.parse ou ast.literal_eval, e para escolher uma ação use um mapa de funções." },
  { id: "html", categoria: "A03", gravidade: "alta", re: /\.(?:innerHTML|outerHTML)\s*\+?=(?!=)(?!\s*["'`][^"'`$]*["'`]\s*;?\s*$)|dangerouslySetInnerHTML|document\.write\s*\(|\.insertAdjacentHTML\s*\(|\|\s*safe\b|v-html=|(?:res\.(?:send|write|end)|\becho|\bprint)\s*\(?\s*(?:"[^"]*<\w[^"]*"|'[^']*<\w[^']*')\s*[+.]\s*[\w$]/, texto: "Põe texto na página como HTML: se vier do usuário, vira script (XSS).", conserto: "Use textContent (ou deixe o framework escapar); se precisar mesmo de HTML, passe antes por um sanitizador." },
  { id: "sql", categoria: "A03", gravidade: "alta", re: /"\s*(?:SELECT|INSERT\s+INTO|UPDATE|DELETE\s+FROM)\b[^"]*"\s*(?:\+|%\s*[\w(]|\.format\s*\()|'\s*(?:SELECT|INSERT\s+INTO|UPDATE|DELETE\s+FROM)\b[^']*'\s*(?:\+|%\s*[\w(]|\.format\s*\()|\bf"(?:SELECT|INSERT\s+INTO|UPDATE|DELETE\s+FROM)\b[^"]*\{|\bf'(?:SELECT|INSERT\s+INTO|UPDATE|DELETE\s+FROM)\b[^']*\{|`\s*(?:SELECT|INSERT\s+INTO|UPDATE|DELETE\s+FROM)\b[^`]*\$\{|"(?:SELECT|INSERT\s+INTO|UPDATE|DELETE\s+FROM)\b[^"]*"\s*\.\s*\$|'(?:SELECT|INSERT\s+INTO|UPDATE|DELETE\s+FROM)\b[^']*'\s*\.\s*\$/i, texto: "Monta a consulta SQL colando valor no texto.", conserto: "Use consulta com parâmetros (?, $1 ou :nome) e passe os valores à parte." },
  { id: "shell", categoria: "A03", gravidade: "alta", re: /\b(?:exec|execSync)\s*\(\s*(?:`[^`]*\$\{|["'][^"']*["']\s*\+|\w+\s*[,)])|\bos\.system\s*\(|\bos\.popen\s*\(|shell\s*=\s*True|\b(?:system|shell_exec|passthru)\s*\(\s*\$/, menos: /\.exec\s*\(/, texto: "Roda comando do sistema montado com texto.", conserto: "Chame o programa com a lista de argumentos (execFile, subprocess.run([...]) sem shell) e valide o que vem de fora." },
  { id: "caminho", categoria: "A01", gravidade: "alta", re: new RegExp(String.raw`(?:readFile(?:Sync)?|createReadStream|sendFile|unlink(?:Sync)?|open|include|require|file_get_contents)\s*\([^)]*${ENTRADA}`), texto: "Abre arquivo com caminho vindo do pedido: dá para sair da pasta com ../.", conserto: "Resolva o caminho, confira que ele continua dentro da pasta permitida e aceite só nomes de uma lista." },
  { id: "ssrf", categoria: "A10", gravidade: "alta", re: new RegExp(String.raw`(?:fetch|axios(?:\.\w+)?|got|requests\.(?:get|post|put|request)|urlopen|curl_init|http\.get)\s*\([^)]*${ENTRADA}`), texto: "Faz o servidor buscar um endereço escolhido por quem pede.", conserto: "Aceite só destinos de uma lista; recuse endereço interno (localhost, 10.x, 169.254.x) e não siga redirecionamento às cegas." },
  { id: "segredo", categoria: "A07", gravidade: "alta", re: /\b(?:pass(?:word|wd)?|senha|secret|segredo|token|api[_-]?key|chave)\w*\s*[:=]\s*["'`](?!\s*["'`])[^"'`\s]{6,}["'`]/i, menos: /process\.env|os\.environ|getenv|\$\{|<[^>]+>|xxx|changeme|example|exemplo|sua[-_ ]|your[-_ ]|type\s*[:=]|name\s*[:=]|placeholder|label/i, texto: "Senha ou chave escrita no código.", conserto: "Leia de variável de ambiente ou cofre, tire do histórico do repositório e troque a chave que vazou." },
  { id: "tls", categoria: "A05", gravidade: "alta", re: /rejectUnauthorized\s*:\s*false|verify\s*=\s*False|NODE_TLS_REJECT_UNAUTHORIZED\s*[=:\]]+\s*["']?0|CURLOPT_SSL_VERIFYPEER\s*,\s*(?:false|0)|InsecureSkipVerify\s*:\s*true/, texto: "Desliga a conferência do certificado: qualquer um no caminho lê e altera a conversa.", conserto: "Deixe a verificação ligada; se o certificado é interno, aponte a autoridade certificadora em vez de desligar." },
  { id: "desserializar", categoria: "A08", gravidade: "alta", re: /\bpickle\.loads?\s*\(|\byaml\.load\s*\((?![^)]*Loader\s*=\s*(?:yaml\.)?SafeLoader)|\bunserialize\s*\(\s*\$|\bmarshal\.loads?\s*\(/, texto: "Reconstrói objeto a partir de dado de fora: pode executar código.", conserto: "Troque por JSON; em YAML use safe_load." },
  { id: "hash", categoria: "A02", gravidade: "media", re: /\b(?:md5|sha1)\s*\(|createHash\s*\(\s*["'](?:md5|sha1)["']|hashlib\.(?:md5|sha1)\s*\(/i, texto: "Usa MD5 ou SHA-1, que não servem mais para senha nem assinatura.", conserto: "Para senha use bcrypt, scrypt ou Argon2; para integridade, SHA-256." },
  { id: "sorteio", categoria: "A02", gravidade: "media", re: /(?:token|senha|password|secret|segredo|codigo|code|otp|salt|nonce|sess)\w*\s*[:=][^;\n]*(?:Math\.random\s*\(|\brandom\.(?:random|randint|choice)\s*\(|\brand\s*\()|(?:Math\.random\s*\(|\brandom\.(?:random|randint|choice)\s*\()[^;\n]*(?:token|senha|password|secret|otp)/i, texto: "Gera valor secreto com sorteio previsível.", conserto: "Use o gerador seguro: crypto.randomUUID ou crypto.getRandomValues, o módulo secrets no Python, random_bytes no PHP." },
  { id: "jwt", categoria: "A07", gravidade: "media", re: /algorithms?\s*[:=]\s*\[?\s*["']none["']|verify_signature["']?\s*:\s*False|jwt\.decode\s*\([^)]*verify\s*=\s*False|\bjwt\.decode\s*\((?![^)]*(?:algorithms|key|secret|verify))[^)]*\)/i, texto: "Lê o token sem conferir a assinatura.", conserto: "Verifique a assinatura com a chave e fixe o algoritmo aceito (jwt.verify, ou decode com key e algorithms)." },
  { id: "cors", categoria: "A05", gravidade: "media", re: /Access-Control-Allow-Origin["']?\s*[,:]\s*["']\*["']|origin\s*:\s*(?:["']\*["']|true)[^\n]*credentials\s*:\s*true|allow_origins\s*=\s*\[\s*["']\*["']\s*\]/, texto: "Libera o acesso de qualquer site.", conserto: "Liste as origens que podem chamar; nunca combine qualquer origem com credenciais." },
  { id: "depuracao", categoria: "A05", gravidade: "media", re: /\bdebug\s*=\s*True\b|\bDEBUG\s*=\s*True\b|display_errors["']?\s*,\s*["']?(?:1|on)/i, texto: "Modo de depuração ligado: mostra erro interno e, em alguns frameworks, um console para quem acessa.", conserto: "Desligue fora do seu computador; leia a opção de uma variável de ambiente." },
  { id: "http", categoria: "A02", gravidade: "baixa", re: /["'`]http:\/\/(?!localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]|www\.w3\.org|schemas\.|[\w.-]*\.(?:local|test|localhost)\b)[\w.-]+/i, texto: "Endereço sem HTTPS: o conteúdo trafega aberto.", conserto: "Use https://." },
  { id: "registro", categoria: "A09", gravidade: "baixa", re: /(?:console\.(?:log|info|debug|error)|print|logger\.\w+|logging\.\w+|error_log|var_dump)\s*\([^)]*\b(?:pass(?:word|wd)?|senha|secret|token|api[_-]?key|authorization)\b/i, texto: "Escreve senha ou token no registro.", conserto: "Tire o valor do registro ou mostre só os últimos caracteres." },
];
export const TOTAL_DE_REGRAS = REGRAS.length;
const COMENTARIO = /^\s*(?:\/\/|#(?!!)|\*|\/\*|<!--|--\s)/;
const ORDEM: Record<Gravidade, number> = { alta: 0, media: 1, baixa: 2 };
export function revisarSeguranca(codigo: string): Achado[] {
  const out: Achado[] = [];
  String(codigo ?? "").slice(0, 400_000).split(/\r?\n/).slice(0, 6000).forEach((l, i) => {
    if (out.length >= 300 || !l.trim() || COMENTARIO.test(l) || l.length > 2000) return;
    for (const r of REGRAS) if (r.re.test(l) && !(r.menos && r.menos.test(l))) out.push({ linha: i + 1, trecho: l.trim().slice(0, 160), regra: r.id, categoria: r.categoria, gravidade: r.gravidade, texto: r.texto, conserto: r.conserto });
  });
  return out.sort((a, b) => ORDEM[a.gravidade] - ORDEM[b.gravidade] || a.linha - b.linha);
}
const pl = (n: number, um: string, mais: string) => `${n} ${n === 1 ? um : mais}`;
export function resumoDaRevisao(a: readonly Achado[], linhas: number): string {
  if (!a.length) return `${pl(linhas, "linha lida", "linhas lidas")}: nenhum dos ${TOTAL_DE_REGRAS} padrões apareceu.`;
  const c = (g: Gravidade) => a.filter((x) => x.gravidade === g).length;
  return `${pl(linhas, "linha lida", "linhas lidas")}: ${pl(a.length, "achado", "achados")} (${[["alta", "de gravidade alta"], ["media", "média"], ["baixa", "baixa"]].filter(([g]) => c(g as Gravidade)).map(([g, n]) => `${c(g as Gravidade)} ${n}`).join(", ")}).`;
}
export function revisaoEmTexto(a: readonly Achado[], linhas: number): string {
  return `${["Revisão de segurança", resumoDaRevisao(a, linhas), "", ...a.map((x) => `Linha ${x.linha} [${NOME_DA_GRAVIDADE[x.gravidade]}] ${NOME_DA_CATEGORIA[x.categoria]}: ${x.texto}\n  ${x.trecho}\n  Conserto: ${x.conserto}`), "", "Triagem por padrão de texto; não substitui revisão."].join("\n").trim()}\n`;
}
