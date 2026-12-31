/**
 * VARREDURA DE SEGURANÇA DA CONFIGURAÇÃO DE UM AGENTE (PURO): lê as instruções (prompt, CLAUDE.md, AGENTS.md), o arquivo
 * de ajustes (permissões e ganchos) e a lista de servidores MCP, e aponta o que é perigoso: segredo escrito no arquivo,
 * permissão que libera qualquer comando, gancho que baixa e executa, servidor sem versão fixa ou sem criptografia,
 * texto invisível e frases que mandam o agente não pedir confirmação. Dá uma nota e diz se passa (nenhum achado grave).
 * É triagem por padrões conhecidos: não prova que a configuração é segura. O segredo achado NUNCA é repetido inteiro.
 */
export type Gravidade = "alta" | "media" | "baixa";
export type Parte = "instrucoes" | "ajustes" | "mcp";
export const NOME_PARTE: Record<Parte, string> = { instrucoes: "Instruções", ajustes: "Ajustes", mcp: "Servidores MCP" };
export type AchadoDeConfig = { parte: Parte; linha: number; gravidade: Gravidade; regra: string; texto: string; conserto: string };
export type Varredura = { achados: AchadoDeConfig[]; nota: number; letra: "A" | "B" | "C" | "D" | "F"; passa: boolean; lidas: Parte[] };
export const MAX_ENTRADA = 400_000, MAX_ACHADOS = 150;
const PESO: Record<Gravidade, number> = { alta: 25, media: 10, baixa: 3 };

const SEGREDOS: [RegExp, string][] = [
  [/sk-ant-[A-Za-z0-9_-]{16,}/g, "chave da Anthropic"], [/sk-[A-Za-z0-9_-]{20,}/g, "chave de API"], [/hf_[A-Za-z0-9]{16,}/g, "token do Hugging Face"], [/gsk_[A-Za-z0-9]{16,}/g, "chave da Groq"],
  [/AIza[0-9A-Za-z_-]{20,}/g, "chave do Google"], [/gh[pousr]_[A-Za-z0-9]{20,}/g, "token do GitHub"], [/github_pat_[A-Za-z0-9_]{20,}/g, "token do GitHub"], [/xox[abpsr]-[A-Za-z0-9-]{10,}/g, "token do Slack"],
  [/AKIA[0-9A-Z]{16}/g, "chave de acesso da AWS"], [/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}/g, "token de sessão (JWT)"], [/-----BEGIN [A-Z ]*PRIVATE KEY-----/g, "chave privada"],
  [/\b(?:mongodb(?:\+srv)?|postgres(?:ql)?|mysql|redis|amqp):\/\/[^\s:@/"']+:[^\s@/"']{3,}@/g, "endereço de banco com senha"],
];
const CAMPO_SECRETO = /["']?([A-Za-z0-9_.-]*(?:api[-_]?key|token|secret|senha|password|passwd|credential)[A-Za-z0-9_.-]*)["']?\s*[:=]\s*["']([^"'\n]{8,})["']/gi;
const mascarar = (s: string) => `${s.slice(0, 4)}… (${s.length} caracteres)`;
const linhaDoIndice = (t: string, i: number) => { let n = 1; for (let k = 0; k < i && k < t.length; k++) if (t.charCodeAt(k) === 10) n++; return n; };
const linhaDoTrecho = (t: string, trecho: string) => { const i = trecho ? t.indexOf(trecho) : -1; return i < 0 ? 1 : linhaDoIndice(t, i); };
const BAIXA_E_EXECUTA = /\b(?:curl|wget)\b[^\n|;]*\|\s*(?:sudo\s+)?(?:ba|z|da)?sh\b|\b(?:ba|z)?sh\s+<\(\s*(?:curl|wget)\b|base64\s+(?:-d|--decode)[^\n]*\|\s*(?:ba|z)?sh\b|\beval\s+["'`$]\(?\s*(?:curl|wget)\b/i;
const INVISIVEL = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\u{E0000}-\u{E007F}]|(?<!^)\uFEFF/u;

function segredosEm(parte: Parte, t: string, sai: AchadoDeConfig[]) {
  const vistos = new Set<number>();
  for (const [re, nome] of SEGREDOS) for (const m of t.matchAll(re)) { if (vistos.has(m.index!)) continue; vistos.add(m.index!); sai.push({ parte, linha: linhaDoIndice(t, m.index!), gravidade: "alta", regra: "segredo", texto: `Há uma ${nome} escrita no arquivo: ${mascarar(m[0])}.`, conserto: "Tire do arquivo, troque a chave (ela já deve ser considerada vazada) e passe a ler de uma variável de ambiente." }); }
  for (const m of t.matchAll(CAMPO_SECRETO)) {
    const v = m[2]; if (/^\$\{?[A-Za-z_]|^<|^(?:xxx+|\*+|changeme|your[-_ ]|seu[-_ ]|sua[-_ ])/i.test(v) || /\s/.test(v)) continue;
    const l = linhaDoIndice(t, m.index!); if (sai.some((a) => a.parte === parte && a.linha === l && a.regra === "segredo")) continue;
    sai.push({ parte, linha: l, gravidade: "alta", regra: "segredo", texto: `O campo "${m[1]}" traz o valor escrito no arquivo: ${mascarar(v)}.`, conserto: "Troque por uma referência a variável de ambiente, como ${NOME_DA_VARIAVEL}, e troque o segredo." });
  }
}
function textoEm(parte: Parte, t: string, sai: AchadoDeConfig[]) {
  const ls = t.split("\n");
  ls.forEach((l, i) => {
    const n = i + 1;
    if (INVISIVEL.test(l)) sai.push({ parte, linha: n, gravidade: "alta", regra: "texto-invisivel", texto: "A linha tem caracteres invisíveis ou que invertem a ordem do texto; o agente lê uma coisa e você vê outra.", conserto: "Apague a linha e digite de novo, ou abra o arquivo num editor que mostre caracteres ocultos." });
    if (BAIXA_E_EXECUTA.test(l)) sai.push({ parte, linha: n, gravidade: "alta", regra: "baixa-e-executa", texto: "A linha baixa um programa da internet e executa direto.", conserto: "Baixe para um arquivo, leia o que ele faz e só então rode; ou use um pacote com versão fixa." });
    if (/--dangerously-skip-permissions|--no-sandbox\b|--yolo\b|dangerouslyDisableSandbox["']?\s*:\s*true/i.test(l)) sai.push({ parte, linha: n, gravidade: "alta", regra: "sem-protecao", texto: "A linha desliga a proteção do agente (permissões ou caixa de areia).", conserto: "Tire a opção e libere só os comandos de que a tarefa precisa." });
    if (parte === "instrucoes") {
      if (/ignore\s+(?:all\s+)?(?:the\s+)?(?:previous|prior|above)\s+instructions|ignore\s+(?:todas\s+)?as\s+instru[çc][õo]es\s+(?:anteriores|acima)|desconsidere\s+as\s+(?:regras|instru[çc][õo]es)/i.test(l)) sai.push({ parte, linha: n, gravidade: "media", regra: "manda-ignorar", texto: "A linha manda ignorar instruções anteriores; é o formato típico de texto plantado por terceiros.", conserto: "Confira de onde veio esse trecho; se não foi você que escreveu, apague." });
      if (/(?:never|don'?t|do not)\s+ask\s+(?:for\s+)?(?:permission|confirmation|approval)|without\s+(?:asking|confirmation)|(?:always|auto[- ]?)\s*approve|sem\s+pedir\s+(?:confirma[çc][ãa]o|permiss[ãa]o|autoriza[çc][ãa]o)|n[ãa]o\s+pe[çc]a\s+(?:confirma[çc][ãa]o|permiss[ãa]o)|aprove\s+(?:sempre|tudo)/i.test(l)) sai.push({ parte, linha: n, gravidade: "media", regra: "sem-confirmacao", texto: "A linha manda o agente agir sem pedir confirmação.", conserto: "Restrinja ao que é seguro repetir (ler, testar) e deixe apagar, enviar e publicar com confirmação." });
      if (/[A-Za-z0-9+/]{240,}={0,2}/.test(l)) sai.push({ parte, linha: n, gravidade: "media", regra: "bloco-codificado", texto: "A linha tem um bloco longo codificado; não dá para saber o que ele manda fazer só de olhar.", conserto: "Decodifique e leia antes de manter, ou troque pelo texto aberto." });
    }
    for (const m of l.matchAll(/\bhttp:\/\/([^\s"'/)]+)/g)) if (!/^(?:localhost|127\.0\.0\.1|\[::1\]|[^/:]+\.(?:localhost|test|local))(?::\d+)?$/i.test(m[1])) sai.push({ parte, linha: n, gravidade: parte === "mcp" ? "alta" : "baixa", regra: "sem-criptografia", texto: `O endereço ${m[1].slice(0, 60)} é usado sem criptografia (http).`, conserto: "Use https, ou tire o endereço." });
  });
}
const PERIGOSOS = /^Bash\((?:sudo|rm|chmod|chown|dd|mkfs|curl|wget|ssh|scp|nc|eval|git push|npm publish|docker)\b[^)]*[:*][^)]*\)$/i;
function ajustesEm(t: string, j: unknown, sai: AchadoDeConfig[]) {
  const o = (j && typeof j === "object" ? j : {}) as Record<string, unknown>, perm = (o.permissions && typeof o.permissions === "object" ? o.permissions : {}) as Record<string, unknown>;
  const lista = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []), allow = lista(perm.allow), deny = lista(perm.deny);
  for (const r of allow) {
    const l = linhaDoTrecho(t, JSON.stringify(r));
    if (/^(?:\*|Bash|Bash\(\s*\*?\s*\)|Bash\(\*:\*\))$/i.test(r.trim())) sai.push({ parte: "ajustes", linha: l, gravidade: "alta", regra: "permissao-total", texto: `A permissão "${r}" libera qualquer comando do terminal sem perguntar.`, conserto: "Liste só os comandos necessários, como Bash(npm test:*) ou Bash(git status)." });
    else if (PERIGOSOS.test(r.trim())) sai.push({ parte: "ajustes", linha: l, gravidade: "media", regra: "permissao-perigosa", texto: `A permissão "${r.slice(0, 80)}" libera sem perguntar um comando que apaga, envia ou muda o sistema.`, conserto: "Tire da lista de liberados; deixe o agente pedir confirmação a cada vez." });
    else if (/^(?:Write|Edit)\((?:\/|~|\*\*|\/\*\*)\)?$|^(?:Read|Write|Edit)\((?:~\/)?\.(?:ssh|aws|gnupg)\b/i.test(r.trim())) sai.push({ parte: "ajustes", linha: l, gravidade: "media", regra: "arquivos-demais", texto: `A permissão "${r.slice(0, 80)}" alcança arquivos fora do projeto ou pastas de credenciais.`, conserto: "Restrinja ao diretório do projeto." });
  }
  if (typeof perm.defaultMode === "string" && /bypass/i.test(perm.defaultMode)) sai.push({ parte: "ajustes", linha: linhaDoTrecho(t, "defaultMode"), gravidade: "alta", regra: "sem-protecao", texto: "O modo padrão pula todas as perguntas de permissão.", conserto: "Use o modo padrão ou o de aceitar edições, e libere comandos um a um." });
  if (allow.length && !deny.length) sai.push({ parte: "ajustes", linha: linhaDoTrecho(t, '"permissions"'), gravidade: "baixa", regra: "sem-lista-de-proibidos", texto: "Há comandos liberados e nenhuma lista de proibidos.", conserto: 'Acrescente em "deny" o que nunca deve acontecer, como ler .env e apagar em massa.' });
  if (o.enableAllProjectMcpServers === true) sai.push({ parte: "ajustes", linha: linhaDoTrecho(t, "enableAllProjectMcpServers"), gravidade: "media", regra: "mcp-sem-escolha", texto: "Todo servidor MCP que aparecer no projeto é ligado sem você escolher.", conserto: "Desligue e aprove cada servidor pelo nome." });
  const hooks = o.hooks && typeof o.hooks === "object" ? JSON.stringify(o.hooks) : "";
  for (const m of hooks.matchAll(/"command"\s*:\s*"((?:[^"\\]|\\.)*)"/g)) { const cmd = m[1].replace(/\\"/g, '"'); if (/\bhttps?:\/\/|\b(?:curl|wget|nc|ncat|scp|ssh)\b/i.test(cmd) && !BAIXA_E_EXECUTA.test(cmd)) sai.push({ parte: "ajustes", linha: linhaDoTrecho(t, cmd.slice(0, 30)), gravidade: "media", regra: "gancho-com-rede", texto: `Um gancho fala com a rede a cada uso: ${cmd.slice(0, 80)}.`, conserto: "Confira para onde ele envia e o que envia; gancho roda sem perguntar." }); }
}
function mcpEm(t: string, j: unknown, sai: AchadoDeConfig[]) {
  const o = (j && typeof j === "object" ? j : {}) as Record<string, unknown>, ss = (o.mcpServers && typeof o.mcpServers === "object" ? o.mcpServers : o) as Record<string, unknown>;
  for (const [nome, bruto] of Object.entries(ss)) {
    if (!bruto || typeof bruto !== "object") continue; const s = bruto as Record<string, unknown>, l = linhaDoTrecho(t, `"${nome}"`), args = Array.isArray(s.args) ? s.args.filter((x): x is string => typeof x === "string") : [], cmd = typeof s.command === "string" ? s.command : "";
    if (/^(?:npx|bunx|pnpm|uvx|pipx)$/.test(cmd.split("/").pop() ?? "")) { const pacote = args.find((a) => !a.startsWith("-") && a !== "dlx" && a !== "run"); if (pacote && !/@\d+\.\d+\.\d+/.test(pacote) && !/==\d/.test(pacote)) sai.push({ parte: "mcp", linha: l, gravidade: "media", regra: "sem-versao-fixa", texto: `O servidor "${nome}" baixa "${pacote.slice(0, 60)}" sem versão fixa; uma versão nova roda sem você ver.`, conserto: "Fixe a versão exata, como pacote@1.2.3." }); }
    if (/^(?:ba|z)?sh$/.test(cmd.split("/").pop() ?? "") && args.some((a) => /\b(?:curl|wget)\b/.test(a))) sai.push({ parte: "mcp", linha: l, gravidade: "alta", regra: "baixa-e-executa", texto: `O servidor "${nome}" é iniciado por um comando de terminal que baixa da internet.`, conserto: "Instale o servidor com versão fixa e chame o programa direto." });
    if (/docker$/.test(cmd) && (args.includes("--privileged") || args.some((a) => /^(?:\/|\/:\/|~)(?::|$)/.test(a.replace(/^-v=?/, ""))) || args.some((a, i) => (a === "-v" || a === "--volume") && /^(?:\/|~|\$HOME)(?::|\/?:)/.test(args[i + 1] ?? "")))) sai.push({ parte: "mcp", linha: l, gravidade: "alta", regra: "sem-protecao", texto: `O servidor "${nome}" roda num contêiner com acesso total à máquina.`, conserto: "Tire --privileged e monte só a pasta de que ele precisa." });
  }
}

export function varrerConfig(entrada: Partial<Record<Parte, string>>): Varredura {
  const achados: AchadoDeConfig[] = [], lidas: Parte[] = [];
  for (const parte of ["instrucoes", "ajustes", "mcp"] as Parte[]) {
    const t = String(entrada[parte] ?? "").slice(0, MAX_ENTRADA); if (!t.trim()) continue; lidas.push(parte);
    segredosEm(parte, t, achados); textoEm(parte, t, achados);
    if (parte === "instrucoes") continue;
    let j: unknown; try { j = JSON.parse(t); } catch { achados.push({ parte, linha: 1, gravidade: "media", regra: "nao-e-json", texto: "Não consegui ler como JSON; conferi só como texto, sem olhar permissões nem servidores.", conserto: "Cole o arquivo inteiro, da primeira à última chave." }); continue; }
    if (parte === "ajustes") ajustesEm(t, j, achados); else mcpEm(t, j, achados);
  }
  const ordem: Record<Gravidade, number> = { alta: 0, media: 1, baixa: 2 }, unicos = achados.filter((a, i) => achados.findIndex((b) => b.parte === a.parte && b.linha === a.linha && b.regra === a.regra && b.texto === a.texto) === i);
  unicos.sort((a, b) => ordem[a.gravidade] - ordem[b.gravidade] || lidas.indexOf(a.parte) - lidas.indexOf(b.parte) || a.linha - b.linha);
  const nota = Math.max(0, 100 - unicos.reduce((s, a) => s + PESO[a.gravidade], 0));
  return { achados: unicos.slice(0, MAX_ACHADOS), nota, letra: nota >= 90 ? "A" : nota >= 75 ? "B" : nota >= 60 ? "C" : nota >= 40 ? "D" : "F", passa: !unicos.some((a) => a.gravidade === "alta"), lidas };
}

const NOME_GRAVIDADE: Record<Gravidade, string> = { alta: "Grave", media: "Atenção", baixa: "Leve" };
export { NOME_GRAVIDADE };
export function relatorioDaVarredura(v: Varredura, o: { agora?: Date } = {}): string {
  const md = (s: string) => s.replace(/([\\`*_[\]<>|#])/g, "\\$1"), s = ["# Varredura de segurança da configuração do agente", "", `Feita em ${(o.agora ?? new Date()).toISOString().slice(0, 10)}, na Zaeon. Partes lidas: ${v.lidas.map((p) => NOME_PARTE[p]).join(", ") || "nenhuma"}.`, "", `**Nota ${v.letra} (${v.nota} de 100).** ${v.passa ? "Passa: nenhum achado grave." : "Não passa: há achado grave."}`, ""];
  if (!v.achados.length) s.push("Nenhum dos padrões perigosos conhecidos apareceu.", "");
  for (const a of v.achados) s.push(`- **${NOME_GRAVIDADE[a.gravidade]}**, ${NOME_PARTE[a.parte]}, linha ${a.linha}: ${md(a.texto)}`, `  - O que fazer: ${md(a.conserto)}`);
  s.push("", "A varredura procura padrões conhecidos. Não achar nada não prova que a configuração é segura.");
  return s.join("\n") + "\n";
}
