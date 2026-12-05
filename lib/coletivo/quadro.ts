/**
 * lib/coletivo/quadro.ts — o QUADRO DO TEMA gerado pela IA (blocos em grade, folha branca). Cache GLOBAL por tema
 * (QuadroTema @@unique topicSlug+nodeId): duas salas do mesmo tema dividem; gera uma vez só.
 * A IA nunca dá link: o bloco "buscar" traz TERMOS, e a tela monta links de BUSCA (YouTube, Google Livros).
 */
import type { Gen } from "@/lib/publicacao/exame";

export type TipoBloco = "resumo" | "conceitos" | "exemplo" | "exercicio" | "mapa" | "buscar";
export const TIPOS_BLOCO: readonly TipoBloco[] = ["resumo", "conceitos", "exemplo", "exercicio", "mapa", "buscar"];

export type Bloco = {
  id: string;
  tipo: TipoBloco;
  titulo: string;
  largura: 1 | 2 | 3;
  texto?: string;
  itens?: string[];
  pergunta?: string;
  resposta?: string;
  mermaid?: string;
  termos?: string[];
};

const MAX_BLOCOS = 8;
const MAX_TEXTO = 1_500;
const MAX_ITENS = 8;
const URL = /\bhttps?:\/\/\S+|\bwww\.\S+/gi;

/** texto da IA sem link nenhum (link inventado é o que a gente não quer) */
const semLink = (v: unknown, max = MAX_TEXTO): string =>
  (typeof v === "string" ? v : "").replace(URL, "").replace(/[ \t]+/g, " ").trim().slice(0, max);
const lista = (v: unknown, max = 200): string[] =>
  (Array.isArray(v) ? v : []).map((x) => semLink(x, max)).filter(Boolean).slice(0, MAX_ITENS);
const largura = (v: unknown): 1 | 2 | 3 => (v === 2 || v === 3 ? v : 1);

/** null = sem o resumo (o quadro não tem como começar) ou nada aproveitável */
export function sanearQuadro(raw: unknown): Bloco[] | null {
  const brutos = Array.isArray((raw as { blocos?: unknown })?.blocos) ? (raw as { blocos: unknown[] }).blocos : null;
  if (!brutos) return null;
  const out: Bloco[] = [];
  for (const b of brutos) {
    if (!b || typeof b !== "object") continue;
    const r = b as Record<string, unknown>;
    const tipo = r.tipo as TipoBloco;
    if (!TIPOS_BLOCO.includes(tipo)) continue;
    const base = { id: `b${out.length + 1}`, tipo, titulo: semLink(r.titulo, 120) || tipo, largura: largura(r.largura) };
    if (tipo === "resumo" || tipo === "exemplo") {
      const texto = semLink(r.texto);
      if (texto) out.push({ ...base, texto });
    } else if (tipo === "conceitos") {
      const itens = lista(r.itens);
      if (itens.length) out.push({ ...base, itens });
    } else if (tipo === "exercicio") {
      const pergunta = semLink(r.pergunta, 500), resposta = semLink(r.resposta, 1000);
      if (pergunta && resposta) out.push({ ...base, pergunta, resposta });
    } else if (tipo === "mapa") {
      const mermaid = typeof r.mermaid === "string" ? r.mermaid.replace(URL, "").trim().slice(0, 1500) : "";
      if (/^mindmap\b/.test(mermaid)) out.push({ ...base, mermaid });
    } else {
      const termos = lista(r.termos, 80);
      if (termos.length) out.push({ ...base, termos });
    }
    if (out.length >= MAX_BLOCOS) break;
  }
  return out.some((b) => b.tipo === "resumo") ? out : null;
}

export function linksDeBusca(termos: string[]): { rotulo: string; url: string }[] {
  return termos.flatMap((t) => [
    { rotulo: `Vídeos: ${t}`, url: `https://www.youtube.com/results?search_query=${encodeURIComponent(t)}` },
    { rotulo: `Livros: ${t}`, url: `https://www.google.com/search?tbm=bks&q=${encodeURIComponent(t)}` },
  ]);
}

const SYS_QUADRO = [
  "Você monta o QUADRO de estudo de UM tema de uma trilha, numa folha em branco com blocos em grade.",
  "Escreva em português, direto, para quem está começando o tema. Blocos (use os que fizerem sentido, até 7):",
  '- {"tipo":"resumo","titulo","texto","largura":3} (obrigatório, 3 a 6 frases);',
  '- {"tipo":"conceitos","titulo","itens":["termo — explicação curta"],"largura":1|2};',
  '- {"tipo":"exemplo","titulo","texto","largura":1|2};',
  '- {"tipo":"exercicio","titulo","pergunta","resposta","largura":1|2} (1 ou 2 deles);',
  '- {"tipo":"mapa","titulo","mermaid":"mindmap\\n  root((tema))\\n    ...","largura":2|3} (mermaid mindmap válido);',
  '- {"tipo":"buscar","titulo","termos":["termo de busca"],"largura":1} (o que procurar em vídeos e livros).',
  "NUNCA escreva links ou URLs. Não adiante temas mais avançados da trilha.",
  'Responda só JSON: {"blocos":[...]}',
].join("\n");

export async function gerarQuadro(e: { topico: string; tema: string; resumo: string; prereqs: string[] }, gen: Gen): Promise<Bloco[] | null> {
  const user = `Trilha: ${e.topico}\nTEMA: ${e.tema}\nResumo: ${e.resumo}\nJá estudado antes: ${e.prereqs.join("; ") || "nada (é o começo)"}`;
  try {
    return sanearQuadro(await gen<unknown>(SYS_QUADRO, user, { temperature: 0.3, timeoutMs: 45_000 }));
  } catch {
    return null;
  }
}

export type DbQuadro = {
  quadroTema: {
    findUnique(a: { where: { topicSlug_nodeId: { topicSlug: string; nodeId: string } } }): Promise<{ blocos: unknown } | null>;
    create(a: { data: { topicSlug: string; nodeId: string; blocos: Bloco[]; modelo: string } }): Promise<unknown>;
  };
};

/** o quadro do tema: do cache; sem cache, gera e guarda (corrida: quem perdeu o create relê o vencedor) */
export async function quadroDoTema(
  db: DbQuadro, e: { topicSlug: string; nodeId: string; topico: string; tema: string; resumo: string; prereqs: string[] }, gen: Gen,
): Promise<Bloco[] | null> {
  const chave = { topicSlug_nodeId: { topicSlug: e.topicSlug, nodeId: e.nodeId } };
  const salvo = await db.quadroTema.findUnique({ where: chave });
  if (salvo) return sanearQuadro({ blocos: salvo.blocos });
  const blocos = await gerarQuadro(e, gen);
  if (!blocos) return null;
  try {
    await db.quadroTema.create({ data: { topicSlug: e.topicSlug, nodeId: e.nodeId, blocos, modelo: "quadro-v1" } });
  } catch {
    const vencedor = await db.quadroTema.findUnique({ where: chave }).catch(() => null);
    if (vencedor) return sanearQuadro({ blocos: vencedor.blocos });
  }
  return blocos;
}
