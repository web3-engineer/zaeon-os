/**
 * MEUS ESTUDOS — o HARNESS dentro do board (PURO). Dentro de um card de estudo (ou de um passo do percurso):
 *  - GERAR PERCURSO: o percursor (o Cérebro — lib/map) classifica o tema e devolve os passos; cada passo vira um card de
 *    PERCURSO ramificado à esquerda do estudo (o caminho, em leque);
 *  - RESPOSTA CERTEIRA: a busca na literatura (lib/scholar) com a checagem DETERMINÍSTICA de cada citação no texto do
 *    artigo; cada afirmação CONFIRMADA (a citação estava lá) vira um card de CONFIRMAÇÃO com as fontes; o que o modelo
 *    afirmou mas a checagem DERRUBOU, e as lacunas abertas da literatura, viram ESPECULAÇÕES (cards menores). Sem
 *    nenhum artigo nas bases, a resposta inteira fica como especulação (não é fonte acadêmica).
 * Aqui só o que vira card (e onde): o servidor chama os modelos (lib/estudos/harness-server).
 */
import { LARGURA, filhosDe, novoIdCard, posicaoDoFilho, proximoNum, type CardEstudo, type Fonte, type TipoCard } from "./board";

/** quantos cards no máximo cada ação cria (o board não vira uma parede) */
export const MAX_PASSOS = 8, MAX_CONFIRMACOES = 6, MAX_ESPECULACOES = 4;

/** a fileira de botões que o card mostra a quem edita (#901 item 13): no passo e na pergunta, "Resposta certeira",
 *  "+ Especulação" e "+ Nota" quebram em 2 linhas; na confirmação, só as duas ramificações (1 linha). Sem isso, cada
 *  passo gerado nascia em cima dos botões do anterior. (O estudo já conta os botões na base de 170.) */
export const ALTURA_ACOES: Partial<Record<TipoCard, number>> = { percurso: 66, pergunta: 66, confirmacao: 34 };

/** a altura estimada de um card (sem o DOM: o servidor posiciona) — pelo texto que ele carrega e pelos botões */
export function alturaEstimada(c: Pick<CardEstudo, "tipo" | "titulo" | "corpo" | "fontes" | "lidos" | "w">): number {
  const porLinha = Math.max(20, Math.floor((c.w - 24) / 7.2)), linhas = (t?: string) => (t ? Math.ceil(t.length / porLinha) : 0);
  const base = c.tipo === "estudo" ? 170 : c.tipo === "especulacao" ? 46 : 58;
  return base + linhas(c.titulo) * 18 + linhas(c.corpo) * 17 + (c.fontes?.length ?? 0) * 18 + (c.lidos?.length ? 22 + c.lidos.length * 18 : 0) + (ALTURA_ACOES[c.tipo] ?? 0);
}

/** o tema que se pergunta a partir de um card (o título e o texto, enxutos) */
export function temaDoCard(c: Pick<CardEstudo, "titulo" | "corpo">): string {
  return [c.titulo, c.corpo].filter(Boolean).join(" — ").replace(/\s+/g, " ").trim().slice(0, 300);
}

const FOLGA_COLUNA = 24;
type Ret = { x: number; y: number; w: number; h: number };
const sobrepoe = (a: Ret, b: Ret) =>
  a.x < b.x + b.w + FOLGA_COLUNA && b.x < a.x + a.w + FOLGA_COLUNA &&
  a.y < b.y + b.h + FOLGA_COLUNA && b.y < a.y + a.h + FOLGA_COLUNA;

/** #909 item 7: se a coluna gerada nascer em cima de algum card já existente, desloca a coluna inteira para o lugar
 *  livre mais próximo (sempre à esquerda de `pai`, mantendo os passos um embaixo do outro). */
function deslocarColunaLivre(out: CardEstudo[], existentes: readonly CardEstudo[], pai: CardEstudo): CardEstudo[] {
  if (!out.length || !existentes.length) return out;
  const obst = existentes.map((c) => ({ x: c.x, y: c.y, w: c.w, h: alturaEstimada(c) }));
  const caixas = out.map((c) => ({ x: c.x, y: c.y, w: c.w, h: alturaEstimada(c) }));
  const minX = Math.min(...caixas.map((c) => c.x));
  const maxX = Math.max(...caixas.map((c) => c.x + c.w));
  const colW = maxX - minX;
  const livre = (dx: number, dy: number) =>
    maxX + dx < pai.x &&
    !caixas.some((c) => {
      const mov = { x: c.x + dx, y: c.y + dy, w: c.w, h: c.h };
      return obst.some((o) => sobrepoe(mov, o));
    });
  if (livre(0, 0)) return out;

  let melhor: { dx: number; dy: number; d2: number } | null = null;
  const testar = (dx: number, dy: number) => {
    const rx = Math.round(dx), ry = Math.round(dy);
    if (!livre(rx, ry)) return;
    const d2 = rx * rx + ry * ry;
    if (!melhor || d2 < melhor.d2) melhor = { dx: rx, dy: ry, d2 };
  };

  const passosX = [0];
  for (let k = 1; k <= 12; k++) passosX.push(-k * (colW + FOLGA_COLUNA));
  for (const o of obst) {
    const dxEsq = o.x - FOLGA_COLUNA - maxX;
    if (dxEsq < 0) passosX.push(Math.round(dxEsq));
  }

  for (const dx of passosX) {
    testar(dx, 0);
    let dyBaixo = 0;
    for (let t = 0; t < 20; t++) {
      let empurra = 0;
      for (const c of caixas) {
        const mov = { x: c.x + dx, y: c.y + dyBaixo, w: c.w, h: c.h };
        for (const o of obst) if (sobrepoe(mov, o)) empurra = Math.max(empurra, o.y + o.h + FOLGA_COLUNA - mov.y);
      }
      if (empurra <= 0) { testar(dx, dyBaixo); break; }
      dyBaixo += empurra;
    }
    let dyCima = 0;
    for (let t = 0; t < 20; t++) {
      let empurra = 0;
      for (const c of caixas) {
        const mov = { x: c.x + dx, y: c.y + dyCima, w: c.w, h: c.h };
        for (const o of obst) if (sobrepoe(mov, o)) empurra = Math.max(empurra, mov.y + mov.h + FOLGA_COLUNA - o.y);
      }
      if (empurra <= 0) { testar(dx, dyCima); break; }
      dyCima -= empurra;
    }
  }

  if (!melhor) return out;
  const { dx, dy } = melhor;
  return out.map((c) => ({ ...c, x: Math.round(c.x + dx), y: Math.round(c.y + dy) }));
}

/** encaixa os `novos` (já com tipo/texto) como FILHOS de `pai`, um embaixo do outro, à esquerda dele */
function encaixar(pai: CardEstudo, cards: readonly CardEstudo[], novos: { tipo: TipoCard; titulo?: string; corpo?: string; fontes?: Fonte[]; lidos?: Fonte[] }[], autor?: string): CardEstudo[] {
  const irmaos = [...filhosDe(cards, pai.id)], out: CardEstudo[] = [];
  for (const n of novos) {
    const w = LARGURA[n.tipo], pos = posicaoDoFilho(pai, irmaos, n.tipo, (c) => alturaEstimada(c));
    // o número fixo do carimbo (#901 item 01): os gerados também saem com o seu, contando os que já estão e os desta leva
    const card: CardEstudo = { id: novoIdCard(n.tipo), tipo: n.tipo, x: Math.round(pos.x), y: Math.round(pos.y), w, num: proximoNum([...cards, ...out], n.tipo), pai: pai.id, ...(n.titulo ? { titulo: n.titulo.slice(0, 200) } : {}), ...(n.corpo ? { corpo: n.corpo.slice(0, 6000) } : {}), ...(n.fontes?.length ? { fontes: n.fontes } : {}), ...(n.lidos?.length ? { lidos: n.lidos } : {}), ...(autor ? { autor } : {}) };
    irmaos.push(card); out.push(card);
  }
  return deslocarColunaLivre(out, cards, pai);
}

export type PassoPercurso = { label: string; corpo?: string; tipo?: string };
/** os passos do percursor → os cards de PERCURSO (numerados, na ordem) */
export function cardsDoPercurso(pai: CardEstudo, cards: readonly CardEstudo[], passos: readonly PassoPercurso[], autor?: string): CardEstudo[] {
  const ok = passos.filter((p) => p.label?.trim()).slice(0, MAX_PASSOS);
  return encaixar(pai, cards, ok.map((p, i) => ({ tipo: "percurso" as const, titulo: `${i + 1}. ${p.label.trim()}`, corpo: p.corpo?.trim() || undefined })), autor);
}

/** o que a resposta certeira devolve (o essencial do lib/scholar): as evidências CHECADAS, as derrubadas, as lacunas */
export type Evidencia = { claim: string; quote: string; paperId: string };
export type Artigo = { id: string; title: string; year?: number; doi?: string; url?: string };
export type RespostaCerteira = {
  confirmadas: Evidencia[];
  derrubadas: Evidencia[];
  lacunas: string[];
  artigos: Artigo[];
  /** sem nenhum artigo nas bases: a resposta (web/modelo) — vira UMA especulação */
  semFontes?: string | null;
  /** #909: a IA escreveu a partir dos artigos, mas nenhuma citação pôde ser conferida — a resposta vai com os
   *  artigos LIDOS (de onde veio), marcada como "citações não conferidas" */
  leitura?: { texto: string; artigos: Artigo[] } | null;
  /** #919 (item 13): a resposta curta da IA (a 1ª frase). Vira o TÍTULO da 1ª confirmação, que antes era só a
   *  afirmação e descrevia o texto em vez de responder; a afirmação conferida desce para o corpo, com o trecho */
  resumo?: string | null;
};
/** #909: texto seguro — o que veio da IA pode não ser string */
const txt = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const urlDoArtigo = (a: Artigo) => a.url || (a.doi ? `https://doi.org/${a.doi}` : undefined);
/** a resposta → CONFIRMAÇÕES (uma por afirmação, com as fontes que a confirmam) + ESPECULAÇÕES (as derrubadas e as lacunas) */
export function cardsDaResposta(pai: CardEstudo, cards: readonly CardEstudo[], r: RespostaCerteira, autor?: string): CardEstudo[] {
  const porId = new Map((r.artigos ?? []).map((a) => [a.id, a] as const));
  // #919 (item 13): os artigos já vêm com artigo publicado antes de apostila; as fontes de cada card seguem essa ordem
  const ordem = new Map((r.artigos ?? []).map((a, i) => [a.id, i] as const));
  const evidencias = [...(r.confirmadas ?? [])].sort((a, b) => (ordem.get(a?.paperId) ?? 99) - (ordem.get(b?.paperId) ?? 99));
  const porClaim = new Map<string, { claim: string; fontes: Fonte[] }>();
  for (const e of evidencias) {
    const claim = txt(e?.claim), k = claim.toLowerCase(); if (!k) continue;
    const a = porId.get(e.paperId); if (!a) continue;
    const titulo = txt(a.title) || "Artigo sem título";
    const g = porClaim.get(k) ?? { claim, fontes: [] };
    if (!g.fontes.some((f) => f.titulo === titulo)) g.fontes.push({ titulo: titulo.slice(0, 300), ...(urlDoArtigo(a) ? { url: urlDoArtigo(a) } : {}), ...(a.year ? { ano: a.year } : {}), trecho: txt(e.quote).slice(0, 600) });
    porClaim.set(k, g);
  }
  const resumo = txt(r.resumo);
  const confirmadas = [...porClaim.values()].slice(0, MAX_CONFIRMACOES).map((g, i) => {
    const trecho = g.fontes[0]?.trecho ? `“${g.fontes[0].trecho}”` : undefined;
    const comResumo = i === 0 && resumo && resumo.toLowerCase() !== g.claim.toLowerCase();
    return {
      tipo: "confirmacao" as const,
      titulo: (comResumo ? resumo : g.claim).slice(0, 200),
      // revisão do #922: o título é a resposta da IA; o corpo diz com todas as letras o que o artigo COMPROVA
      corpo: comResumo ? [`Conferido no artigo: ${g.claim}`, trecho].filter(Boolean).join("\n\n") : trecho,
      fontes: g.fontes.map(({ trecho: _t, ...f }) => { void _t; return f; }),
    };
  });
  const jaConfirmado = new Set(porClaim.keys());
  const especulacoes: { tipo: "especulacao"; titulo?: string; corpo?: string; lidos?: Fonte[] }[] = [];
  if (txt(r.leitura?.texto)) {
    const lidos = (r.leitura!.artigos ?? []).filter((a) => txt(a?.title)).slice(0, 8)
      .map((a): Fonte => ({ titulo: txt(a.title).slice(0, 300), ...(urlDoArtigo(a) ? { url: urlDoArtigo(a) } : {}), ...(a.year ? { ano: a.year } : {}) }));
    especulacoes.push({ tipo: "especulacao", titulo: "Citações não conferidas", corpo: txt(r.leitura!.texto).slice(0, 1200), ...(lidos.length ? { lidos } : {}) });
  }
  if (txt(r.semFontes)) especulacoes.push({ tipo: "especulacao", titulo: "Sem fonte acadêmica indexada", corpo: txt(r.semFontes).slice(0, 1200) });
  for (const e of r.derrubadas ?? []) { const claim = txt(e?.claim), k = claim.toLowerCase(); if (k && !jaConfirmado.has(k) && !especulacoes.some((s) => s.titulo?.toLowerCase() === k)) especulacoes.push({ tipo: "especulacao", titulo: claim.slice(0, 200), corpo: "A citação não foi encontrada no texto do artigo — fica como especulação." }); }
  for (const l of r.lacunas ?? []) if (txt(l)) especulacoes.push({ tipo: "especulacao", titulo: "Lacuna aberta", corpo: txt(l).slice(0, 600) });
  return encaixar(pai, cards, [...confirmadas, ...especulacoes.slice(0, MAX_ESPECULACOES)], autor);
}
