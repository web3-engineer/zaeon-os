/**
 * LIMPEZA DE REGISTRO (PURO): um registro de execução colado (log, rastro em JSON, saída de terminal) sai sem o que a
 * política não deixa compartilhar. Cada categoria liga ou desliga: chaves e tokens, credencial em endereço, e-mail,
 * telefone, CPF, endereço IP, nome de usuário em caminho de pasta e, se pedido, o conteúdo das mensagens (prompts e
 * respostas viram só o tamanho). O mesmo valor recebe sempre o mesmo número ("[e-mail 1]"), para o registro continuar
 * legível. É leitura de padrões: nome de pessoa, endereço ou segredo em formato desconhecido passam. Sempre reler
 * antes de enviar.
 */
export const MAX_ENTRADA = 1_000_000;
export type Categoria = "chave" | "credencial" | "email" | "telefone" | "cpf" | "ip" | "usuario" | "conteudo";
export const CATEGORIAS: Categoria[] = ["chave", "credencial", "email", "telefone", "cpf", "ip", "usuario", "conteudo"];
export const NOME_CATEGORIA: Record<Categoria, string> = { chave: "Chaves e tokens", credencial: "Usuário e senha em endereço", email: "E-mails", telefone: "Telefones", cpf: "CPF", ip: "Endereços IP", usuario: "Nome de usuário em caminho de pasta", conteudo: "Conteúdo das mensagens (prompts e respostas)" };
export type Politica = Record<Categoria, boolean>;
export const POLITICA_PADRAO: Politica = { chave: true, credencial: true, email: true, telefone: true, cpf: true, ip: true, usuario: true, conteudo: false };
export type Limpeza = { texto: string; contagem: Record<Categoria, number>; total: number; cortado: boolean };

const CHAVES: RegExp[] = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g,
  /\b(?:sk|pk|rk)-[A-Za-z0-9_-]{16,}/g, /\bgh[pousr]_[A-Za-z0-9]{20,}/g, /\bgithub_pat_[A-Za-z0-9_]{20,}/g, /\b(?:hf|gsk|xai|glpat|npm|pypi)[_-][A-Za-z0-9_-]{16,}/g,
  /\bAKIA[0-9A-Z]{16}\b/g, /\bxox[abprs]-[A-Za-z0-9-]{10,}/g, /\bAIza[0-9A-Za-z_-]{30,}/g,
];
const ROTULO: Record<Exclude<Categoria, "conteudo">, string> = { chave: "chave", credencial: "credencial", email: "e-mail", telefone: "telefone", cpf: "CPF", ip: "IP", usuario: "usuário" };
export function limparRegistro(entrada: string, politica: Partial<Politica> = {}): Limpeza {
  const p: Politica = { ...POLITICA_PADRAO, ...politica }, bruto = String(entrada ?? ""), cortado = bruto.length > MAX_ENTRADA; let t = bruto.slice(0, MAX_ENTRADA);
  const contagem = Object.fromEntries(CATEGORIAS.map((c) => [c, 0])) as Record<Categoria, number>, vistos = new Map<string, string>(), proximo: Partial<Record<Categoria, number>> = {};
  const marca = (c: Exclude<Categoria, "conteudo">, valor: string) => { const k = `${c}\u0001${valor.toLowerCase()}`; contagem[c]++; let m = vistos.get(k); if (!m) { proximo[c] = (proximo[c] ?? 0) + 1; m = `[${ROTULO[c]} ${proximo[c]}]`; vistos.set(k, m); } return m; };
  if (p.conteudo) t = t.replace(/("(?:prompt|content|text|input|output|completion|response|system|arguments)"\s*:\s*)"((?:[^"\\]|\\.)*)"/g, (_m, antes: string, v: string) => { contagem.conteudo++; return `${antes}"[conteúdo removido: ${v.length} caracteres]"`; });
  if (p.credencial) t = t.replace(/\b([a-z][a-z0-9+.-]*:\/\/)([^\s/:@"']+):([^\s/@"']+)@/gi, (_m, esq: string, u: string, s: string) => `${esq}${marca("credencial", `${u}:${s}`)}@`);
  if (p.chave) {
    for (const re of CHAVES) t = t.replace(re, (m) => marca("chave", m));
    t = t.replace(/\b(Bearer|Basic)\s+([A-Za-z0-9._~+/=-]{16,})/g, (_m, tipo: string, v: string) => `${tipo} ${marca("chave", v)}`);
    t = t.replace(/((?:api[_-]?key|access[_-]?key|token|secret|senha|password|passwd|authorization|client[_-]?secret)[A-Za-z0-9_]*["']?\s*[:=]\s*["']?)([^\s"',;\[\]]{8,})/gi, (m, antes: string, v: string) => (/^\[chave \d+\]$/.test(v) || /^(Bearer|Basic)$/i.test(v) ? m : `${antes}${marca("chave", v)}`));
  }
  if (p.email) t = t.replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+\b/g, (m) => marca("email", m));
  if (p.cpf) t = t.replace(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, (m) => marca("cpf", m));
  if (p.telefone) t = t.replace(/(?<![\w.])(?:\+55\s?)?\(?\d{2}\)?[\s-]?9?\d{4}-\d{4}(?![\w.])/g, (m) => marca("telefone", m.replace(/\D/g, "")));
  if (p.ip) t = t.replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, (m) => (m === "127.0.0.1" || m === "0.0.0.0" || m.split(".").some((x) => Number(x) > 255) ? m : marca("ip", m)));
  if (p.usuario) t = t.replace(/((?:\/Users\/|\/home\/|[A-Za-z]:\\Users\\))([^\/\\\s"':]+)/g, (m, antes: string, nome: string) => (/^(Shared|Public|runner|root)$/i.test(nome) ? m : `${antes}${marca("usuario", nome)}`));
  // Renumera na ordem em que aparecem no texto, para o leitor encontrar o 1 antes do 2.
  const ordem = new Map<string, string>(), conta: Record<string, number> = {};
  t = t.replace(/\[(chave|credencial|e-mail|telefone|CPF|IP|usuário) (\d+)\]/g, (m, r: string) => { let n = ordem.get(m); if (!n) { conta[r] = (conta[r] ?? 0) + 1; n = `[${r} ${conta[r]}]`; ordem.set(m, n); } return n; });
  return { texto: t, contagem, total: CATEGORIAS.reduce((s, c) => s + contagem[c], 0), cortado };
}
export function resumoDaLimpeza(l: Limpeza): string {
  const partes = CATEGORIAS.filter((c) => l.contagem[c]).map((c) => `${NOME_CATEGORIA[c].toLowerCase()}: ${l.contagem[c]}`);
  return partes.length ? `Troquei ${l.total} ${l.total === 1 ? "trecho" : "trechos"} (${partes.join("; ")}).` : "Não achei nada do que a política manda tirar.";
}
