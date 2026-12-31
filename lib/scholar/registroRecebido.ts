/**
 * REGISTRO RECEBIDO (PURO): o caminho de volta do "Baixar o registro" (lib/scholar/rigor-indice). Lê o arquivo que
 * outra pessoa mandou, refaz a soma para dizer se o conteúdo é o mesmo que foi assinado e compara com a pesquisa que
 * está aberta: que fontes e afirmações só existem lá, quais só existem aqui e o que é comum.
 * O arquivo é dado de fora: só entram os campos conhecidos, com tamanho limitado; endereço só http(s).
 */
import { somaDe, textoParaSoma, type Manifesto } from "./rigor-indice";

export const MAX_ARQUIVO = 2_000_000, MAX_FONTES = 2000, MAX_AFIRMACOES = 4000;
export type Leitura = { ok: true; manifesto: Manifesto; somaDeclarada: string | null } | { ok: false; erro: string };
export type EstadoDaSoma = "confere" | "alterado" | "sem_soma";

const txt = (v: unknown, max: number): string => (typeof v === "string" ? v.slice(0, max) : "");
const lista = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const http = (v: unknown): string | undefined => { const s = txt(v, 600); return /^https?:\/\/[^\s<>"']+$/i.test(s) ? s : undefined; };

/** lê e reconstrói o registro na MESMA ordem de campos em que ele é escrito, para a soma poder ser refeita */
export function lerRegistro(texto: string): Leitura {
  if (typeof texto !== "string" || !texto.trim()) return { ok: false, erro: "O arquivo está vazio." };
  if (texto.length > MAX_ARQUIVO) return { ok: false, erro: "O arquivo é grande demais para ser um registro de pesquisa." };
  let bruto: unknown; try { bruto = JSON.parse(texto); } catch { return { ok: false, erro: "O arquivo não é um JSON válido." }; }
  const o = obj(bruto);
  if (o.versao !== 1 || !Array.isArray(o.fontes) || !Array.isArray(o.afirmacoes)) return { ok: false, erro: "Este arquivo não é um registro de pesquisa da Zaeon (versão 1)." };
  if (o.fontes.length > MAX_FONTES || o.afirmacoes.length > MAX_AFIRMACOES) return { ok: false, erro: "O registro tem fontes ou afirmações demais para ser aberto aqui." };
  const fontes: Manifesto["fontes"] = lista(o.fontes).map(obj).filter((f) => txt(f.id, 300)).map((f) => ({ id: txt(f.id, 300), titulo: txt(f.titulo, 600), ano: typeof f.ano === "number" && Number.isFinite(f.ano) ? f.ano : undefined, doi: txt(f.doi, 200) || undefined, url: http(f.url), catalogos: lista(f.catalogos).map((c) => txt(c, 60)).filter(Boolean).slice(0, 20), retratada: f.retratada === true }));
  const afirmacoes: Manifesto["afirmacoes"] = lista(o.afirmacoes).map(obj).filter((a) => txt(a.texto, 2000)).map((a) => ({ texto: txt(a.texto, 2000), provas: lista(a.provas).slice(0, 200).map(obj).map((p) => ({ fonte: txt(p.fonte, 300), onde: txt(p.onde, 200), conferida: p.conferida === true })) }));
  const c = obj(o.contagem), num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
  const manifesto: Manifesto = { versao: 1, pergunta: txt(o.pergunta, 2000), feitoEm: txt(o.feitoEm, 40), fontes, afirmacoes, contagem: { fontes: num(c.fontes), afirmacoes: num(c.afirmacoes), conferidas: num(c.conferidas) } };
  const s = txt(o.soma, 64).toLowerCase();
  return { ok: true, manifesto, somaDeclarada: /^[0-9a-f]{64}$/.test(s) ? s : null };
}
export async function conferirSoma(m: Manifesto, declarada: string | null, somar: (t: string) => Promise<string> = somaDe): Promise<EstadoDaSoma> {
  if (!declarada) return "sem_soma";
  return (await somar(textoParaSoma(m))) === declarada ? "confere" : "alterado";
}
export const NOME_DA_SOMA: Record<EstadoDaSoma, string> = {
  confere: "A soma confere: o conteúdo é o mesmo de quando o registro foi gerado.",
  alterado: "A soma não confere: o conteúdo foi alterado depois de gerado, ou o arquivo veio de outra versão.",
  sem_soma: "O arquivo não traz soma: não dá para saber se foi alterado.",
};
const sem = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const chaveDaFonte = (f: Manifesto["fontes"][number]) => (f.doi ? `doi:${f.doi.toLowerCase().replace(/^https?:\/\/(dx\.)?doi\.org\//, "")}` : `t:${sem(f.titulo) || f.id}`);
export type Comparacao = { mesmaPergunta: boolean; fontes: { soLa: string[]; soAqui: string[]; comuns: number }; afirmacoes: { soLa: string[]; soAqui: string[]; comuns: number }; retratadasLa: string[]; contagemBate: boolean };
export function compararRegistros(recebido: Manifesto, atual: Manifesto): Comparacao {
  const parte = <T,>(la: T[], aqui: T[], chave: (x: T) => string, nome: (x: T) => string) => { const kl = new Map(la.map((x) => [chave(x), x])), ka = new Map(aqui.map((x) => [chave(x), x])); return { soLa: [...kl].filter(([k]) => !ka.has(k)).map(([, x]) => nome(x)), soAqui: [...ka].filter(([k]) => !kl.has(k)).map(([, x]) => nome(x)), comuns: [...kl.keys()].filter((k) => ka.has(k)).length }; };
  return {
    mesmaPergunta: sem(recebido.pergunta) === sem(atual.pergunta),
    fontes: parte(recebido.fontes, atual.fontes, chaveDaFonte, (f) => `${f.titulo || f.id}${f.ano ? ` (${f.ano})` : ""}`),
    afirmacoes: parte(recebido.afirmacoes, atual.afirmacoes, (a) => sem(a.texto), (a) => a.texto),
    retratadasLa: recebido.fontes.filter((f) => f.retratada).map((f) => f.titulo || f.id),
    contagemBate: recebido.contagem.fontes === recebido.fontes.length && recebido.contagem.afirmacoes === recebido.afirmacoes.length && recebido.contagem.conferidas === recebido.afirmacoes.filter((a) => a.provas.some((p) => p.conferida)).length,
  };
}
const pl = (n: number, um: string, mais: string) => `${n} ${n === 1 ? um : mais}`;
export function resumoDaComparacao(c: Comparacao): string {
  const igual = !c.fontes.soLa.length && !c.fontes.soAqui.length && !c.afirmacoes.soLa.length && !c.afirmacoes.soAqui.length;
  if (igual) return `Mesmas ${pl(c.fontes.comuns, "fonte", "fontes")} e mesmas ${pl(c.afirmacoes.comuns, "afirmação", "afirmações")} desta pesquisa.`;
  return `Em comum: ${pl(c.fontes.comuns, "fonte", "fontes")} e ${pl(c.afirmacoes.comuns, "afirmação", "afirmações")}. Só no registro: ${pl(c.fontes.soLa.length, "fonte", "fontes")} e ${pl(c.afirmacoes.soLa.length, "afirmação", "afirmações")}. Só aqui: ${pl(c.fontes.soAqui.length, "fonte", "fontes")} e ${pl(c.afirmacoes.soAqui.length, "afirmação", "afirmações")}.`;
}
