/**
 * A PONTE DE LOGIN DO APP DE COMPUTADOR (apps/desktop). O Google recusa login dentro de janela embutida, então o app
 * manda a pessoa entrar no NAVEGADOR DO SISTEMA e recebe de volta um código de uso único — o mesmo desenho dos apps grandes
 * (OAuth com PKCE). Desenho: docs/superpowers/specs/2026-12-25-apps-windows-mobile-design.md §6.
 *
 *   1. o app cria um SEGREDO, guarda só nele, e abre o navegador em /entrar-no-app?desafio=<resumo do segredo>;
 *   2. no navegador, com a pessoa já dentro da conta, `criarCodigo` amarra um código a essa conta e a esse desafio;
 *   3. o navegador devolve o código ao app (zaeon://entrar?codigo=…) e o app troca código + segredo pela sessão (`trocarCodigo`).
 *
 * O código sozinho não vale nada: quem interceptar o endereço zaeon:// não tem o segredo. Vale 60 s e UMA tentativa — certa
 * ou errada, ela gasta o código. Guarda só o RESUMO do código, nunca ele. Um código por conta: pedir outro apaga o anterior.
 * A coleção (`app_login_codes`) é do Mongo direto, como a `login_codes` do código por e-mail — não precisa de `prisma db push`.
 * Tudo atrás de APP_LOGIN=1 (desligada por padrão).
 */
import { createHash, randomBytes } from "crypto";

export const VALIDADE_MS = 60_000;

export const appLoginLigado = () => process.env.APP_LOGIN === "1";

/** 32 bytes em base64url: o formato do código e do desafio (um SHA-256) */
const B64_32 = /^[A-Za-z0-9_-]{43}$/;
export const desafioValido = (d: unknown): d is string => typeof d === "string" && B64_32.test(d);
export const codigoValido = (c: unknown): c is string => typeof c === "string" && B64_32.test(c);
/** o segredo que o app cria: de 43 a 128 letras de base64url (o mesmo intervalo do PKCE, RFC 7636) */
export const segredoValido = (s: unknown): s is string => typeof s === "string" && /^[A-Za-z0-9_-]{43,128}$/.test(s);

export const desafioDe = (segredo: string) => createHash("sha256").update(segredo).digest("base64url");
export const resumoDoCodigo = (codigo: string) =>
  createHash("sha256").update(`${process.env.NEXTAUTH_SECRET ?? ""}:app:${codigo}`).digest("hex");
export const novoCodigo = () => randomBytes(32).toString("base64url");

type Doc = { hash: string; userId: string; desafio: string; expiraEm: Date };
/** o pedaço da coleção do Mongo que isto usa (injetável nos testes) */
export type ColecaoApp = {
  deleteMany(f: { userId: string }): Promise<unknown>;
  insertOne(d: Doc): Promise<unknown>;
  findOneAndDelete(f: { hash: string }): Promise<Doc | null>;
};

/** cria o código da conta `userId` para o desafio do app — `null` se o desafio não tem o formato certo */
export async function criarCodigo(c: ColecaoApp, userId: string, desafio: string, agora = Date.now(), gerar = novoCodigo): Promise<string | null> {
  if (!userId || !desafioValido(desafio)) return null;
  const codigo = gerar();
  await c.deleteMany({ userId });
  await c.insertOne({ hash: resumoDoCodigo(codigo), userId, desafio, expiraEm: new Date(agora + VALIDADE_MS) });
  return codigo;
}

/**
 * Troca código + segredo pela conta (o `userId`) — ou `null`. O código é GASTO na hora, de forma atômica (duas janelas não
 * entram as duas), mesmo quando o segredo está errado ou o prazo venceu.
 */
export async function trocarCodigo(c: ColecaoApp, codigo: unknown, segredo: unknown, agora = Date.now()): Promise<string | null> {
  if (!codigoValido(codigo) || !segredoValido(segredo)) return null;
  const doc = await c.findOneAndDelete({ hash: resumoDoCodigo(codigo) });
  if (!doc) return null;
  if (new Date(doc.expiraEm).getTime() <= agora) return null;
  if (doc.desafio !== desafioDe(segredo)) return null;
  return doc.userId;
}

let indice: Promise<unknown> | null = null;
/** a coleção de verdade; na 1ª vez pede ao Mongo para apagar sozinho os códigos vencidos (se falhar, só sobra lixo inofensivo) */
export async function colecaoApp(): Promise<ColecaoApp> {
  const { clientPromise } = await import("@/src/lib/db");
  const col = (await clientPromise).db().collection("app_login_codes");
  indice ??= col.createIndex({ expiraEm: 1 }, { expireAfterSeconds: 300 }).catch(() => null);
  return col as unknown as ColecaoApp;
}
