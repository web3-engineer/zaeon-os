/**
 * lib/estudo/tarefas/regras — as regras PURAS das tarefas do projeto final do estudo do grupo (fatia 3;
 * desenho: docs/superpowers/specs/2026-12-09-estudo-generativo-coletivo-design.md §6–§7).
 * aberta → pega → entregue → provada | aguardando (o dono do estudo decide); recusada = volta pra "pega" com o motivo.
 */
import type { Papel } from "@/lib/cartolina/access";
import type { EstadoNo } from "@/lib/estudo/mapa/tipos";
import { isSafePublicHttpUrl } from "@/lib/scholar/ssrf";

export type EstadoTarefa = "aberta" | "pega" | "entregue" | "aguardando" | "provada";
export const ESTADOS_TAREFA: EstadoTarefa[] = ["aberta", "pega", "entregue", "aguardando", "provada"];

/** a prova que a pessoa entrega: links (vídeo, fotos no Drive, commit, post…) + o texto dela. Sem upload no v1. */
export type Prova = { links: string[]; texto: string; em: number };

export type Veredito = {
  decisao: "provada" | "recusada" | "aguardando";
  motivo: string;
  por: "fiscal" | "dono";
  em: number;
  /** o que o Fiscal viu de cada link */
  links?: { url: string; vivo: boolean }[];
};

/** o nome de cada tipo de prova, pra gente e pro Fiscal */
export const NOME_PROVA: Record<string, string> = {
  commit: "commit ou PR no GitHub", link: "link público funcionando", foto_video: "foto ou vídeo", log: "log do teste",
  quiz: "resultado do quiz", caso: "caso resolvido", fonte: "fonte conferível", post_forum: "post no fórum", texto: "texto",
};

/** pegas ao mesmo tempo por pessoa, por estudo (a Entrega final não conta) */
export const LIMITE_PEGAS = 2;
export const MAX_LINKS = 3;
const MAX_URL = 500, MAX_TEXTO = 2000, MIN_TEXTO_SO = 20;
export const PONTOS_POR_PESO = 10;
/** a Entrega final provada: pra cada pessoa que tinha tarefa provada */
export const PONTOS_PROJETO = 30;

export function validarProva(raw: unknown, agora: number = Date.now()): Prova | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (r.links !== undefined && !Array.isArray(r.links)) return null;
  const brutos = (Array.isArray(r.links) ? r.links : []).map((l) => (typeof l === "string" ? l.trim() : "")).filter(Boolean);
  const links = [...new Set(brutos)];
  if (links.length > MAX_LINKS) return null;
  if (links.some((l) => l.length > MAX_URL || !/^https?:\/\//i.test(l) || !isSafePublicHttpUrl(l))) return null;
  const texto = (typeof r.texto === "string" ? r.texto.trim() : "").slice(0, MAX_TEXTO);
  if (!links.length && texto.length < MIN_TEXTO_SO) return null;
  return { links, texto, em: agora };
}

export type PodePegar = "ok" | "ocupada" | "limite" | "sem_permissao" | "final";

/** a Entrega final não se pega (ninguém a segura): qualquer editor a entrega direto */
export function podePegar(t: { estado: string; final: boolean }, pegasDaPessoa: number, papel: Papel | null): PodePegar {
  if (papel !== "dono" && papel !== "editor") return "sem_permissao";
  if (t.final) return "final";
  if (t.estado !== "aberta") return "ocupada";
  if (pegasDaPessoa >= LIMITE_PEGAS) return "limite";
  return "ok";
}

export const pontosDaTarefa = (peso: number): number =>
  PONTOS_POR_PESO * Math.min(3, Math.max(1, Math.round(Number.isFinite(peso) ? peso : 1)));

/** o estado do nó da tarefa no mapa vivo */
export function estadoNoMapa(t: { estado: string; recusada?: boolean }): EstadoNo {
  if (t.estado === "provada") return "feito";
  if (t.estado === "pega" && t.recusada) return "falhou";
  if (t.estado === "pega" || t.estado === "entregue" || t.estado === "aguardando") return "agora";
  return "falta";
}

/** o veredito guardado no banco (Json) → Veredito, ou null */
export function lerVeredito(x: unknown): Veredito | null {
  if (!x || typeof x !== "object") return null;
  const v = x as Record<string, unknown>;
  if (v.decisao !== "provada" && v.decisao !== "recusada" && v.decisao !== "aguardando") return null;
  return v as unknown as Veredito;
}
