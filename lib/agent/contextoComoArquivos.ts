/**
 * CONTEXTO COMO SISTEMA DE ARQUIVOS (PURO): um conjunto de textos com caminho vira uma árvore em memória que se
 * percorre com os comandos de sempre: pwd, cd, ls, tree, cat, grep e find. Serve para a pessoa (ou um agente) achar
 * o que precisa sem carregar tudo de uma vez. Nada toca o disco: `..` nunca sai da raiz, grep procura texto literal
 * (sem expressão regular) e toda saída tem teto de linhas.
 * É a navegação. Não liga sozinha a memória e as habilidades da conta, e não tem busca por significado.
 */
export const MAX_ARQUIVOS = 2000, MAX_TOTAL = 5_000_000, MAX_SAIDA = 200;
export type Contexto = { arquivos: Map<string, string>; pastas: Set<string>; ignorados: number };
export type Resultado = { saida: string; cwd: string; erro: boolean };

const partes = (p: string) => p.split(/[\\/]+/).filter((s) => s && s !== ".");
/** Junta o caminho pedido à pasta atual; `..` sobe no máximo até a raiz. Devolve sem barra inicial ("" é a raiz). */
export function resolver(cwd: string, p: string): string {
  const pilha = /^[\\/]/.test(p) ? [] : partes(cwd); for (const s of partes(p)) { if (s === "..") pilha.pop(); else pilha.push(s); } return pilha.join("/");
}
export function montarContexto(entradas: { caminho: string; conteudo: string }[]): Contexto {
  const arquivos = new Map<string, string>(), pastas = new Set<string>([""]); let total = 0, ignorados = 0;
  for (const e of entradas) {
    const c = resolver("", String(e.caminho ?? "")), t = String(e.conteudo ?? "");
    if (!c || arquivos.has(c) || arquivos.size >= MAX_ARQUIVOS || total + t.length > MAX_TOTAL) { ignorados++; continue; }
    arquivos.set(c, t); total += t.length; const ps = c.split("/"); for (let i = 1; i < ps.length; i++) pastas.add(ps.slice(0, i).join("/"));
  }
  for (const p of pastas) if (arquivos.has(p)) { arquivos.delete(p); ignorados++; }
  return { arquivos, pastas, ignorados };
}
const filhos = (c: Contexto, pasta: string) => {
  const pre = pasta ? pasta + "/" : "", direto = (x: string) => x.startsWith(pre) && x !== pasta && !x.slice(pre.length).includes("/");
  return [...[...c.pastas].filter((x) => x && direto(x)).sort().map((x) => x.slice(pre.length) + "/"), ...[...c.arquivos.keys()].filter(direto).sort().map((x) => x.slice(pre.length))];
};
const sob = (c: Contexto, base: string) => (c.arquivos.has(base) ? [base] : [...c.arquivos.keys()].filter((x) => !base || x.startsWith(base + "/")).sort());
const corta = (ls: string[]) => (ls.length > MAX_SAIDA ? [...ls.slice(0, MAX_SAIDA), `… mais ${ls.length - MAX_SAIDA} linhas; refine o caminho ou o termo.`] : ls).join("\n");
const palavras = (linha: string) => [...linha.matchAll(/"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2]);
const AJUDA = "Comandos: pwd · cd PASTA · ls [CAMINHO] · tree [PASTA] · cat ARQUIVO · grep [-i] TEXTO [CAMINHO] · find NOME [PASTA] (aceita *)";
export function executar(c: Contexto, cwd: string, linha: string): Resultado {
  const [cmd, ...a] = palavras(String(linha ?? "").slice(0, 500)), ok = (saida: string, novo = cwd): Resultado => ({ saida, cwd: novo, erro: false }), ruim = (saida: string): Resultado => ({ saida, cwd, erro: true }), mostra = (p: string) => "/" + p;
  if (!cmd || cmd === "ajuda" || cmd === "help") return ok(AJUDA);
  if (cmd === "pwd") return ok(mostra(cwd));
  if (cmd === "cd") { const p = resolver(cwd, a[0] ?? "/"); return c.pastas.has(p) ? ok(mostra(p), p) : ruim(`cd: ${mostra(p)} não é uma pasta.`); }
  if (cmd === "ls") { const p = resolver(cwd, a[0] ?? "."); if (c.arquivos.has(p)) return ok(mostra(p)); return c.pastas.has(p) ? ok(corta(filhos(c, p)) || "(pasta vazia)") : ruim(`ls: ${mostra(p)} não existe.`); }
  if (cmd === "tree") {
    const p = resolver(cwd, a[0] ?? "."); if (!c.pastas.has(p)) return ruim(`tree: ${mostra(p)} não é uma pasta.`); const ls: string[] = [mostra(p)];
    const desce = (pasta: string, n: number) => { for (const f of filhos(c, pasta)) { ls.push("  ".repeat(n) + f); if (f.endsWith("/")) desce((pasta ? pasta + "/" : "") + f.slice(0, -1), n + 1); } }; desce(p, 1); return ok(corta(ls));
  }
  if (cmd === "cat") { if (!a[0]) return ruim("cat: diga o arquivo."); const p = resolver(cwd, a[0]), t = c.arquivos.get(p); return t === undefined ? ruim(`cat: ${mostra(p)} não é um arquivo.`) : ok(corta(t.split(/\r?\n/))); }
  if (cmd === "grep") {
    const semCaixa = a[0] === "-i", [termo, onde] = semCaixa ? a.slice(1) : a; if (!termo) return ruim("grep: diga o texto a procurar."); const base = resolver(cwd, onde ?? ".");
    if (!c.pastas.has(base) && !c.arquivos.has(base)) return ruim(`grep: ${mostra(base)} não existe.`); const alvo = semCaixa ? termo.toLowerCase() : termo, ls: string[] = [];
    for (const arq of sob(c, base)) c.arquivos.get(arq)!.split(/\r?\n/).forEach((l, i) => { if ((semCaixa ? l.toLowerCase() : l).includes(alvo)) ls.push(`${mostra(arq)}:${i + 1}: ${l.trim().slice(0, 200)}`); });
    return ok(ls.length ? corta(ls) : "Nada encontrado.");
  }
  if (cmd === "find") {
    if (!a[0]) return ruim("find: diga o nome (aceita *)."); const base = resolver(cwd, a[1] ?? "."); if (!c.pastas.has(base)) return ruim(`find: ${mostra(base)} não é uma pasta.`);
    const re = new RegExp("^" + a[0].slice(0, 100).split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*") + "$", "i"), ls = sob(c, base).filter((x) => re.test(x.split("/").pop()!)).map(mostra);
    return ok(ls.length ? corta(ls) : "Nada encontrado.");
  }
  return ruim(`Não conheço o comando ${cmd.slice(0, 40)}. ${AJUDA}`);
}
