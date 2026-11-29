/**
 * lib/estudo/arvore — operações PURAS sobre a árvore do estudo (módulo → lição → pasta). Toda função devolve cópia.
 * Regras: lição só em módulo; pasta só em lição ou pasta; módulo só na raiz. Tetos: 12 módulos × 20 lições × 200 nós.
 */
import type { NoEstudo, TipoNo } from "./tipos";

export const MAX_MODULOS = 12;
export const MAX_LICOES = 20;
export const MAX_NOS = 200;
export const MAX_TITULO = 120;

export class ErroArvore extends Error {
  constructor(public motivo: "lugar" | "invalida" | "no") {
    super(`árvore: ${motivo}`);
    this.name = "ErroArvore";
  }
}

const TIPOS: TipoNo[] = ["modulo", "licao", "pasta"];
const ALFABETO = "0123456789abcdefghijklmnopqrstuvwxyz";

/** id estável de 12 chars base36 */
export function novoIdNo(): string {
  const b = new Uint8Array(12);
  globalThis.crypto.getRandomValues(b);
  return Array.from(b, (x) => ALFABETO[x % 36]).join("");
}

/** onde cada tipo cabe: o tipo do pai (null = raiz) */
function cabe(tipo: TipoNo, pai: TipoNo | null): boolean {
  if (tipo === "modulo") return pai === null;
  if (tipo === "licao") return pai === "modulo";
  return pai === "licao" || pai === "pasta";
}

const clonar = (a: NoEstudo[]): NoEstudo[] => a.map((n) => ({ ...n, filhos: clonar(n.filhos) }));

export function acharNo(arvore: NoEstudo[], id: string): NoEstudo | null {
  for (const n of arvore) {
    if (n.id === id) return n;
    const f = acharNo(n.filhos, id);
    if (f) return f;
  }
  return null;
}

function listaDe(arvore: NoEstudo[], paiId: string | null): { lista: NoEstudo[]; pai: NoEstudo | null } {
  if (paiId === null) return { lista: arvore, pai: null };
  const pai = acharNo(arvore, paiId);
  if (!pai) throw new ErroArvore("no");
  return { lista: pai.filhos, pai };
}

export function adicionarNo(arvore: NoEstudo[], paiId: string | null, no: { tipo: TipoNo; titulo: string }): { arvore: NoEstudo[]; id: string } {
  const copia = clonar(arvore);
  const { lista, pai } = listaDe(copia, paiId);
  if (!TIPOS.includes(no.tipo) || !cabe(no.tipo, pai ? pai.tipo : null)) throw new ErroArvore("lugar");
  const id = novoIdNo();
  lista.push({ id, tipo: no.tipo, titulo: no.titulo.slice(0, MAX_TITULO), filhos: [] });
  return { arvore: copia, id };
}

export function renomearNo(arvore: NoEstudo[], id: string, titulo: string): NoEstudo[] {
  const copia = clonar(arvore);
  const n = acharNo(copia, id);
  if (!n) throw new ErroArvore("no");
  n.titulo = titulo.slice(0, MAX_TITULO);
  return copia;
}

function idsDe(n: NoEstudo): string[] {
  return [n.id, ...n.filhos.flatMap(idsDe)];
}

/** tira o nó da lista que o contém; devolve o nó solto */
function destacar(arvore: NoEstudo[], id: string): NoEstudo | null {
  const i = arvore.findIndex((n) => n.id === id);
  if (i >= 0) return arvore.splice(i, 1)[0];
  for (const n of arvore) {
    const r = destacar(n.filhos, id);
    if (r) return r;
  }
  return null;
}

export function removerNo(arvore: NoEstudo[], id: string): { arvore: NoEstudo[]; removidos: string[] } {
  const copia = clonar(arvore);
  const n = destacar(copia, id);
  if (!n) throw new ErroArvore("no");
  return { arvore: copia, removidos: idsDe(n) };
}

export function moverNo(arvore: NoEstudo[], id: string, novoPaiId: string | null, indice: number): NoEstudo[] {
  const copia = clonar(arvore);
  const n = acharNo(copia, id);
  if (!n) throw new ErroArvore("no");
  if (novoPaiId !== null && idsDe(n).includes(novoPaiId)) throw new ErroArvore("lugar");
  const { pai } = listaDe(copia, novoPaiId);
  if (!cabe(n.tipo, pai ? pai.tipo : null)) throw new ErroArvore("lugar");
  destacar(copia, id);
  const { lista } = listaDe(copia, novoPaiId);
  lista.splice(Math.max(0, Math.min(indice, lista.length)), 0, n);
  return copia;
}

/** o pai de um nó (null = está na raiz; undefined = o nó não existe) */
export function paiDe(arvore: NoEstudo[], id: string): string | null | undefined {
  if (arvore.some((n) => n.id === id)) return null;
  for (const n of arvore) {
    if (n.filhos.some((f) => f.id === id)) return n.id;
    const p = paiDe(n.filhos, id);
    if (p !== undefined) return p;
  }
  return undefined;
}

/** "Subir" (-1) / "Descer" (+1): troca o nó de lugar com o irmão do lado, no mesmo pai. Na ponta, lança. */
export function moverEntreIrmaos(arvore: NoEstudo[], id: string, dir: -1 | 1): NoEstudo[] {
  const pai = paiDe(arvore, id);
  if (pai === undefined) throw new ErroArvore("no");
  const irmaos = pai === null ? arvore : acharNo(arvore, pai)!.filhos;
  const i = irmaos.findIndex((n) => n.id === id), j = i + dir;
  if (j < 0 || j >= irmaos.length) throw new ErroArvore("lugar");
  return moverNo(arvore, id, pai, j);
}

/** aceita qualquer coisa vinda de fora e devolve uma árvore válida (descarta o inválido, aplica tetos, corta títulos) */
export function validarArvore(x: unknown): NoEstudo[] {
  if (!Array.isArray(x)) throw new ErroArvore("invalida");
  let total = 0;
  const ids = new Set<string>();
  const limpar = (v: unknown, pai: TipoNo | null, irmaos: number): NoEstudo | null => {
    if (!v || typeof v !== "object") return null;
    const o = v as Record<string, unknown>;
    const tipo = o.tipo as TipoNo;
    if (!TIPOS.includes(tipo) || !cabe(tipo, pai)) return null;
    if (pai === null && irmaos >= MAX_MODULOS) return null;
    if (pai === "modulo" && irmaos >= MAX_LICOES) return null;
    if (total >= MAX_NOS) return null;
    let id = typeof o.id === "string" && o.id && !ids.has(o.id) ? o.id : novoIdNo();
    while (ids.has(id)) id = novoIdNo();
    ids.add(id);
    total++;
    const no: NoEstudo = { id, tipo, titulo: (typeof o.titulo === "string" ? o.titulo : "").slice(0, MAX_TITULO), filhos: [] };
    if (o.revisao === "pendente" || o.revisao === "agentes" || o.revisao === "professor") no.revisao = o.revisao;
    if (Array.isArray(o.filhos)) {
      for (const f of o.filhos) {
        const c = limpar(f, tipo, no.filhos.length);
        if (c) no.filhos.push(c);
      }
    }
    return no;
  };
  const saida: NoEstudo[] = [];
  for (const v of x) {
    const n = limpar(v, null, saida.length);
    if (n) saida.push(n);
  }
  return saida;
}

export function idsDosNos(arvore: NoEstudo[]): Set<string> {
  return new Set(arvore.flatMap(idsDe));
}

export function primeiraLicao(arvore: NoEstudo[]): string | null {
  for (const n of arvore) {
    if (n.tipo === "licao") return n.id;
    const f = primeiraLicao(n.filhos);
    if (f) return f;
  }
  return null;
}
