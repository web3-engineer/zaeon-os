/**
 * lib/mensagens/extras.ts — #991 PR 2: as regras de salvar (7), @menção (8), enquete (9) e anexo (13). PURO e isomórfico:
 * a rota valida com estas funções e a tela usa as mesmas (o que a tela aceita é o que o servidor aceita).
 */
import type { AnexoWire, EnqueteWire } from "@/lib/canal/wire";

const OBJ_ID = /^[a-f0-9]{24}$/i;

// ── 9. enquete ─────────────────────────────────────────────────────────────────────────────────────────────────────
export const ENQUETE_MIN_OPCOES = 2;
export const ENQUETE_MAX_OPCOES = 10;
export const ENQUETE_MAX_PERGUNTA = 200;
export const ENQUETE_MAX_OPCAO = 100;

export type EnqueteGuardada = { pergunta: string; opcoes: string[]; votos: Record<string, number> };

/** o que a pessoa escreveu vira a enquete guardada — ou o motivo de não dar (a tela mostra a mesma frase) */
export function montarEnquete(pergunta: unknown, opcoes: unknown): EnqueteGuardada | { erro: string } {
  const p = typeof pergunta === "string" ? pergunta.replace(/\s+/g, " ").trim() : "";
  if (!p) return { erro: "Escreva a pergunta." };
  if (p.length > ENQUETE_MAX_PERGUNTA) return { erro: `A pergunta pode ter até ${ENQUETE_MAX_PERGUNTA} caracteres.` };
  const ops = (Array.isArray(opcoes) ? opcoes : [])
    .map((o) => (typeof o === "string" ? o.replace(/\s+/g, " ").trim() : ""))
    .filter(Boolean);
  if (ops.length < ENQUETE_MIN_OPCOES) return { erro: `Escreva pelo menos ${ENQUETE_MIN_OPCOES} opções.` };
  if (ops.length > ENQUETE_MAX_OPCOES) return { erro: `Até ${ENQUETE_MAX_OPCOES} opções.` };
  if (ops.some((o) => o.length > ENQUETE_MAX_OPCAO)) return { erro: `Cada opção pode ter até ${ENQUETE_MAX_OPCAO} caracteres.` };
  if (new Set(ops.map((o) => o.toLowerCase())).size !== ops.length) return { erro: "Há duas opções iguais." };
  return { pergunta: p, opcoes: ops, votos: {} };
}

/** a enquete como veio do banco (Json) — algo estranho vira null */
export function lerEnquete(v: unknown): EnqueteGuardada | null {
  if (!v || typeof v !== "object") return null;
  const e = v as { pergunta?: unknown; opcoes?: unknown; votos?: unknown };
  if (typeof e.pergunta !== "string" || !Array.isArray(e.opcoes) || !e.opcoes.every((o) => typeof o === "string")) return null;
  const votos: Record<string, number> = {};
  if (e.votos && typeof e.votos === "object") {
    for (const [quem, i] of Object.entries(e.votos as Record<string, unknown>)) {
      if (typeof i === "number" && Number.isInteger(i) && i >= 0 && i < e.opcoes.length) votos[quem] = i;
    }
  }
  return { pergunta: e.pergunta, opcoes: e.opcoes as string[], votos };
}

/** votar (ou trocar o voto); `opcao` null tira o voto */
export function votar(e: EnqueteGuardada, quem: string, opcao: number | null): EnqueteGuardada {
  const votos = { ...e.votos };
  if (opcao === null) delete votos[quem];
  else votos[quem] = opcao;
  return { ...e, votos };
}

export function enqueteParaWire(e: EnqueteGuardada): EnqueteWire {
  return { pergunta: e.pergunta, opcoes: e.opcoes.map((texto, i) => ({ texto, quem: Object.keys(e.votos).filter((q) => e.votos[q] === i) })) };
}

/** o texto que fica na mensagem (a lista de conversas e a notificação mostram este) */
export const textoDaEnquete = (pergunta: string) => `📊 ${pergunta}`;

/** na tela: eu voto antes de o servidor responder (otimista) */
export function votarNaTela(e: EnqueteWire, eu: string, opcao: number | null): EnqueteWire {
  return { ...e, opcoes: e.opcoes.map((o, i) => ({ ...o, quem: [...o.quem.filter((q) => q !== eu), ...(i === opcao ? [eu] : [])] })) };
}
export const meuVoto = (e: EnqueteWire, eu: string): number | null => {
  const i = e.opcoes.findIndex((o) => o.quem.includes(eu));
  return i < 0 ? null : i;
};
export const totalDeVotos = (e: EnqueteWire) => e.opcoes.reduce((n, o) => n + o.quem.length, 0);
/** a porcentagem arredondada (0 quando ninguém votou) */
export const porcento = (n: number, total: number) => (total ? Math.round((n / total) * 100) : 0);

// ── 8. @menção ─────────────────────────────────────────────────────────────────────────────────────────────────────
/**
 * as pessoas da conversa que a mensagem marca: o id veio na lista que a tela mandou E o "@Nome" está no texto (apagou o
 * @ antes de enviar = não marca). Nunca quem escreveu, nunca quem não é da conversa.
 */
export function pessoasMencionadas(texto: string, pedidos: unknown, gente: readonly { id: string; nome: string }[], eu: string): string[] {
  const ids = Array.isArray(pedidos) ? pedidos.filter((x): x is string => typeof x === "string" && OBJ_ID.test(x)) : [];
  const baixo = texto.toLowerCase();
  return [...new Set(ids)].filter((id) => {
    if (id === eu) return false;
    const p = gente.find((g) => g.id === id);
    return !!p && !!p.nome && baixo.includes(`@${p.nome.toLowerCase()}`);
  });
}

/** os pedaços do texto com os @Nomes de quem foi marcado (para a bolha pôr em destaque) */
export function partesComMencao(texto: string, nomes: readonly string[]): { texto: string; mencao: boolean }[] {
  const ns = [...new Set(nomes.filter(Boolean))].sort((a, b) => b.length - a.length);
  if (!ns.length) return [{ texto, mencao: false }];
  const esc = ns.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const re = new RegExp(`@(?:${esc.join("|")})`, "gi");
  const out: { texto: string; mencao: boolean }[] = [];
  let i = 0;
  for (const m of texto.matchAll(re)) {
    if (m.index! > i) out.push({ texto: texto.slice(i, m.index), mencao: false });
    out.push({ texto: m[0], mencao: true });
    i = m.index! + m[0].length;
  }
  if (i < texto.length) out.push({ texto: texto.slice(i), mencao: false });
  return out;
}

/** o "@algo" que está sendo digitado bem antes do cursor (o popup filtra por ele) — null se não está digitando um @ */
export function mencaoNoCursor(valor: string, cursor: number): { inicio: number; busca: string } | null {
  const antes = valor.slice(0, cursor);
  const m = /(^|\s)@([^\s@]{0,30})$/.exec(antes);
  if (!m) return null;
  return { inicio: cursor - m[2]!.length - 1, busca: m[2]! };
}

/** troca o "@algo" digitado pelo "@Nome " escolhido; devolve o texto novo e onde o cursor fica */
export function inserirMencao(valor: string, cursor: number, nome: string): { valor: string; cursor: number } {
  const alvo = mencaoNoCursor(valor, cursor);
  if (!alvo) return { valor, cursor };
  const novo = `${valor.slice(0, alvo.inicio)}@${nome} ${valor.slice(cursor)}`;
  return { valor: novo, cursor: alvo.inicio + nome.length + 2 };
}

// ── 13. anexo ──────────────────────────────────────────────────────────────────────────────────────────────────────
/** 20 MB por PDF (o mesmo teto da base do agente) */
export const ANEXO_MAX_BYTES = 20 * 1024 * 1024;
export const ANEXOS_POR_MENSAGEM = 5;

export function lerAnexos(v: unknown): AnexoWire[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((a) => {
    if (!a || typeof a !== "object") return [];
    const x = a as Record<string, unknown>;
    if (typeof x.id !== "string" || !OBJ_ID.test(x.id) || typeof x.nome !== "string" || typeof x.bytes !== "number") return [];
    return [{ id: x.id, nome: x.nome, bytes: x.bytes, paginas: typeof x.paginas === "number" ? x.paginas : null }];
  });
}

/** o texto automático quando o PDF vai sem legenda — a bolha não repete ele embaixo do cartão */
export const textoDosAnexos = (nomes: readonly string[]) => `📎 ${nomes.join(", ")}`;

/** #998: o que a pessoa escreveu junto do PDF ("" quando foi só o PDF) */
export const legendaDe = (m: { texto: string; anexos?: readonly { nome: string }[] | null }): string =>
  m.anexos?.length && m.texto === textoDosAnexos(m.anexos.map((a) => a.nome)) ? "" : m.texto;

/** "1,2 MB" · "340 KB" */
export function tamanhoLegivel(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** "12 páginas · 1,2 MB" (sem saber as páginas, só o tamanho) */
export const detalheDoAnexo = (a: { bytes: number; paginas?: number | null }) =>
  [a.paginas ? `${a.paginas} ${a.paginas === 1 ? "página" : "páginas"}` : null, tamanhoLegivel(a.bytes)].filter(Boolean).join(" · ");

/** conta as páginas de um PDF pelo próprio arquivo (sem abrir com biblioteca); null se não achar */
export function contarPaginasPdf(bytes: Uint8Array): number | null {
  const txt = new TextDecoder("latin1").decode(bytes);
  const n = (txt.match(/\/Type\s*\/Page(?![a-z])/g) ?? []).length;
  return n > 0 ? n : null;
}
export const ehPdf = (bytes: Uint8Array) => bytes.length > 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46; // %PDF

// ── 7. salvar ──────────────────────────────────────────────────────────────────────────────────────────────────────
/** marca as que EU salvei — só na resposta de quem pede (`salvaPor` nunca vai no fio nem no aviso ao vivo) */
export function comSalva<W extends { id: string; salva?: boolean }>(rows: readonly { id: string; salvaPor?: string[] | null }[], wires: W[], eu: string): W[] {
  const minhas = new Set(rows.filter((r) => (r.salvaPor ?? []).includes(eu)).map((r) => r.id));
  return minhas.size ? wires.map((w) => (minhas.has(w.id) ? { ...w, salva: true } : w)) : wires;
}
