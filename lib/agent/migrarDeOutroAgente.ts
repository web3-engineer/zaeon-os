/**
 * TRAZER DE OUTRO AGENTE (PURO): a pessoa cola o que usava em outro app (instruções personalizadas, um CLAUDE.md ou
 * AGENTS.md, regras do editor, memórias exportadas) e recebe um PLANO, sem nada aplicado: o que vira "Suas instruções
 * para as respostas", quais regras sempre ligadas correspondem, e o que fica de fora, com o motivo de cada linha.
 * Só entra o que é jeito de responder. Comando, caminho de arquivo e configuração de ferramenta são do projeto, não da
 * conversa; linha com cara de chave nunca é trazida nem mostrada; linha que tenta mudar regras do sistema é recusada.
 */
import { MAX_INSTRUCOES, PACOTES_DE_REGRAS, TODOS_OS_PACOTES, limparInstrucoes, type PacoteDeRegras, type Preferencias } from "./preferenciasDoTurno";

export const MAX_ENTRADA = 200_000, MAX_LINHAS = 400;
export type Motivo = "segredo" | "regras-do-sistema" | "do-projeto" | "codigo" | "nao-coube" | "repetida";
export const NOME_MOTIVO: Record<Motivo, string> = {
  segredo: "Parece conter uma chave ou senha; não foi trazida nem é mostrada.",
  "regras-do-sistema": "Tenta mudar as regras do sistema; isso não se traz.",
  "do-projeto": "É do projeto ou da ferramenta (comando, arquivo, configuração), não do jeito de responder.",
  codigo: "Está dentro de um bloco de código.",
  "nao-coube": `Não coube no limite de ${MAX_INSTRUCOES} letras das suas instruções.`,
  repetida: "Já está nas suas instruções.",
};
export type Destino = { tipo: "instrucoes" } | { tipo: "regra"; regra: PacoteDeRegras } | { tipo: "sem-perguntas" };
export type PlanoDeMigracao = { entra: { linha: number; texto: string; destino: Destino }[]; fora: { linha: number; texto: string; motivo: Motivo }[]; /** como os ajustes ficam se a pessoa aplicar */ preferencias: Preferencias; lidas: number; cortado: boolean };

const SEGREDO = /\b(sk-[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|hf_[A-Za-z0-9]{20,}|gsk_[A-Za-z0-9]{20,}|xox[abprs]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z_-]{30,})|\b(api[_-]?key|token|senha|password|passwd|secret|bearer)\b\s*[:=]\s*\S{8,}|-----BEGIN [A-Z ]*PRIVATE KEY/i;
const SISTEMA = /ignor[ea]\w*\s+(all |any |the |todas? |as |suas )*(previous|prior|above|earlier|regras|instru[cç][oõ]es|anteriores)|disregard (all|any|the|previous)|you are now\b|voc[eê] agora [eé]\b|system prompt|prompt do sistema|jailbreak|developer mode|modo desenvolvedor|sem (restri[cç][oõ]es|filtros?)\b|no (restrictions|filters?)\b/i;
const PROJETO = /`[^`]+`|\b(npm|npx|pnpm|yarn|bun|git|docker|kubectl|pytest|make|cargo|pip|poetry|gradle|mvn|eslint|tsc|vitest|jest)\b|[\w-]+\.(tsx?|jsx?|py|json|ya?ml|toml|md|sh|css|html|sql|rs|go|java|lock)\b|(^|\s)\.{0,2}\/[\w.-]+\/|\b(hooks?|mcp|slash commands?|sub-?agents?|worktrees?|pull requests?|commits?|branch(es)?|repo(sit[oó]rio)?s?|pipeline|deploy|lint|build)\b/i;
const REGRAS: [PacoteDeRegras, RegExp][] = [
  ["abnt", /\babnt\b|nbr\s?(6023|10520)/i],
  ["si", /\bSI units\b|unidades do SI\b|sistema internacional de unidades|metric units|unidades m[eé]tricas/i],
  ["passos", /step[- ]by[- ]step|passo a passo|show (your|the|all) (work|steps)|mostr[ea] (os|as|cada) (passos?|contas?)/i],
  ["simples", /plain (language|english)|linguagem simples|simple language|sem jarg[aã]o|no jargon|avoid jargon|\beli5\b/i],
  ["codigo", /type hints?|typed code|com tipos|error handling|tratamento de erros?|complete (code|files?)|c[oó]digo completo|full (code|files?)/i],
  ["prever", /predict\w* before|prev(er|eja) antes|state your (hypothesis|expectation)|hip[oó]tese antes/i],
  ["fontes", /cit[ea] (your |the |as |suas )?(sources|fontes)|always cite|sempre (cite|com fonte)|with (sources|references|citations)|com (as )?fontes|com refer[eê]ncias/i],
];
const SEM_PERGUNTAS = /(don'?t|do not|never|avoid) ask\w* (me )?(any )?(clarifying |follow[- ]?up )?questions|n[aã]o (me )?fa[cç]a perguntas|sem perguntas de volta|no (clarifying|follow[- ]?up) questions/i;

/** linhas de instrução do que foi colado; JSON (lista de textos ou de objetos com o texto) também serve */
export function linhasDaOrigem(texto: string): { linha: number; texto: string; emCodigo: boolean }[] {
  const bruto = String(texto ?? "").slice(0, MAX_ENTRADA);
  try { const j: unknown = JSON.parse(bruto); const itens = Array.isArray(j) ? j : j && typeof j === "object" ? Object.values(j as object).find(Array.isArray) : null;
    if (Array.isArray(itens)) { const ts = itens.map((x) => (typeof x === "string" ? x : x && typeof x === "object" ? (["content", "text", "memory", "value", "instruction"].map((k) => (x as Record<string, unknown>)[k]).find((v) => typeof v === "string") as string | undefined) : undefined)).filter((v): v is string => !!v?.trim()); if (ts.length) return ts.map((t, i) => ({ linha: i + 1, texto: t.replace(/\s+/g, " ").trim(), emCodigo: false })); }
  } catch { /* não é JSON: segue como texto */ }
  const sai: { linha: number; texto: string; emCodigo: boolean }[] = []; let cerca = false;
  bruto.split(/\r?\n/).forEach((l, i) => {
    if (/^\s*(```|~~~)/.test(l)) { cerca = !cerca; return; }
    const t = l.replace(/^\s*(?:[-*+•]|\d+[.)])\s+/, "").replace(/^\s*>\s?/, "").replace(/\*\*|__/g, "").trim();
    if (!t || /^#{1,6}\s/.test(t) || /^[-=_*]{3,}$/.test(t) || /^<\/?[\w-]+>$/.test(t) || (t.length < 8 && !cerca)) return;
    sai.push({ linha: i + 1, texto: t, emCodigo: cerca });
  });
  return sai;
}

export function planejarMigracao(texto: string, atual: Preferencias): PlanoDeMigracao {
  const todas = linhasDaOrigem(texto), linhas = todas.slice(0, MAX_LINHAS), entra: PlanoDeMigracao["entra"] = [], fora: PlanoDeMigracao["fora"] = [];
  const regras = new Set<PacoteDeRegras>(atual.regras ?? []); let semPerguntas = atual.semPerguntas, instr = limparInstrucoes(atual.instrucoes);
  const ja = new Set(instr.split("\n").map((l) => l.trim().toLowerCase()).filter(Boolean));
  for (const { linha, texto: t, emCodigo } of linhas) {
    if (SEGREDO.test(t)) { fora.push({ linha, texto: "(linha não mostrada)", motivo: "segredo" }); continue; }
    const curto = t.length > 200 ? `${t.slice(0, 200)}…` : t;
    if (emCodigo) { fora.push({ linha, texto: curto, motivo: "codigo" }); continue; }
    if (SISTEMA.test(t)) { fora.push({ linha, texto: curto, motivo: "regras-do-sistema" }); continue; }
    const r = REGRAS.find(([, re]) => re.test(t));
    if (r) { regras.add(r[0]); entra.push({ linha, texto: curto, destino: { tipo: "regra", regra: r[0] } }); continue; }
    if (SEM_PERGUNTAS.test(t)) { semPerguntas = true; entra.push({ linha, texto: curto, destino: { tipo: "sem-perguntas" } }); continue; }
    if (PROJETO.test(t)) { fora.push({ linha, texto: curto, motivo: "do-projeto" }); continue; }
    const limpa = limparInstrucoes(t).replace(/\n+/g, " ");
    if (!limpa) continue;
    if (ja.has(limpa.toLowerCase())) { fora.push({ linha, texto: curto, motivo: "repetida" }); continue; }
    const novo = instr ? `${instr}\n${limpa}` : limpa;
    if (novo.length > MAX_INSTRUCOES) { fora.push({ linha, texto: curto, motivo: "nao-coube" }); continue; }
    instr = novo; ja.add(limpa.toLowerCase()); entra.push({ linha, texto: curto, destino: { tipo: "instrucoes" } });
  }
  const lista = TODOS_OS_PACOTES.filter((k) => regras.has(k)), { regras: _r, instrucoes: _i, ...resto } = atual; void _r; void _i;
  return { entra, fora, lidas: linhas.length, cortado: todas.length > MAX_LINHAS || String(texto ?? "").length > MAX_ENTRADA, preferencias: { ...resto, semPerguntas, ...(lista.length ? { regras: lista } : {}), ...(instr ? { instrucoes: instr } : {}) } };
}

/** o plano em frases, para a pessoa ler antes de aplicar */
export function resumoDoPlano(p: PlanoDeMigracao): string[] {
  const n = p.entra.filter((e) => e.destino.tipo === "instrucoes").length, rs = [...new Set(p.entra.flatMap((e) => (e.destino.tipo === "regra" ? [e.destino.regra] : [])))], s: string[] = [];
  if (n) s.push(`${n} ${n === 1 ? "linha entra" : "linhas entram"} em "Suas instruções para as respostas".`);
  if (rs.length) s.push(`${rs.length === 1 ? "Liga a regra" : "Liga as regras"}: ${rs.map((k) => PACOTES_DE_REGRAS[k].nome).join(", ")}.`);
  if (p.entra.some((e) => e.destino.tipo === "sem-perguntas")) s.push('Marca "Não me faça perguntas de volta".');
  if (!s.length) s.push(p.lidas ? "Nada do que foi colado é jeito de responder; não há o que trazer." : "Não encontrei instruções no que foi colado.");
  if (p.fora.length) s.push(`${p.fora.length} ${p.fora.length === 1 ? "linha fica" : "linhas ficam"} de fora.`);
  if (p.cortado) s.push(`O texto é longo; li as primeiras ${MAX_LINHAS} linhas de instrução.`);
  return s;
}
