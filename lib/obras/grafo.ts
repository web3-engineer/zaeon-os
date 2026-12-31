/**
 * lib/obras/grafo.ts — o GRAFO DA MEMÓRIA: cada memória é um neurônio, cada obra é um livro. PURO e CLIENT-SAFE.
 *
 * Entra: as memórias da pessoa (gavetas do L3 e/ou nós dos grafos de estudo), as ligações e as obras.
 * Sai:   neurônios com a cor do que os sustenta, livros com quantas memórias seguram, e as sinapses entre eles.
 *
 * A cor do neurônio é a resposta à pergunta "em que isto se apoia?":
 *   conferida  — pelo menos uma obra em que o trecho foi conferido
 *   citada     — aponta para uma obra, mas ninguém conferiu o trecho
 *   contestada — uma conferência disse que a obra não sustenta isto
 *   solta      — nenhuma obra (o que a pessoa disse, o que o agente concluiu sozinho)
 *
 * `dispor` põe tudo no desenho de um cérebro visto de lado: um lobo por assunto, os neurônios dentro do lobo,
 * e os livros numa estante em arco embaixo, com o axônio descendo de cada neurônio até o livro em que ele se apoia.
 */
import type { EstadoLigacao, Ligacao, Localizador, Obra } from "./tipos";

export type Sustento = EstadoLigacao | "solta";
export const SUSTENTOS: readonly Sustento[] = ["conferida", "citada", "contestada", "solta"];
export const ROTULO_SUSTENTO: Record<Sustento, string> = {
  conferida: "Conferida na obra",
  citada: "Cita uma obra, sem conferência",
  contestada: "A obra não sustenta",
  solta: "Sem obra",
};

/** Uma memória, venha de onde vier (gaveta do L3, nó do grafo de um estudo, afirmação do Conselho). */
export type Memoria = {
  id: string;
  tipo: "gaveta" | "no" | "afirmacao";
  texto: string;
  /** o assunto: vira o lobo (o estudo, a conversa, o curso) */
  assunto: string;
  /** nome do assunto para mostrar */
  assuntoNome?: string;
  em?: string;
  /** 0..1 — quanto pesa (importância, acessos) */
  peso?: number;
  /** esta memória foi substituída por outra (fica apagada, com um fio até a nova) */
  substituidaPor?: string;
};

/** De onde a memória veio: do que os agentes guardaram conversando, ou de um estudo (lição, Conselho). */
export type OrigemDaMemoria = "conversa" | "estudo";
export const NOME_ORIGEM: Record<OrigemDaMemoria, string> = { conversa: "Das conversas", estudo: "Dos estudos" };

export type Neuronio = {
  id: string;
  origem: OrigemDaMemoria;
  texto: string;
  assunto: string;
  sustento: Sustento;
  peso: number;
  obras: string[];
  em?: string;
  aposentado: boolean;
};
export type LivroDoGrafo = {
  id: string;
  titulo: string;
  autoria: string;
  cor: string;
  estado: Obra["estado"];
  /** quantas memórias se apoiam nela, por estado */
  apoios: Record<EstadoLigacao, number>;
};
export type Sinapse =
  | { tipo: "apoio"; de: string; para: string; estado: EstadoLigacao; trecho?: string; localizador?: Localizador }
  | { tipo: "vizinhas"; de: string; para: string; forca: number }
  | { tipo: "substitui"; de: string; para: string }
  /** vieram uma depois da outra no mesmo assunto (a mesma conversa, o mesmo estudo) */
  | { tipo: "sequencia"; de: string; para: string };
export type Lobo = { id: string; nome: string; neuronios: number; conferidas: number };

export type GrafoDaMemoria = {
  neuronios: Neuronio[];
  livros: LivroDoGrafo[];
  sinapses: Sinapse[];
  lobos: Lobo[];
  /** o resumo que a legenda mostra */
  contagem: Record<Sustento, number>;
};

export const MAX_NEURONIOS = 1500;
const MAX_VIZINHAS_POR_NEURONIO = 3;

const autoriaCurta = (o: Obra): string => {
  const a = o.autores.length > 2 ? `${o.autores[0]} et al.` : o.autores.join(" e ");
  return [a, o.ano ? String(o.ano) : ""].filter(Boolean).join(", ");
};

/** O pior caso manda: contestada > conferida > citada. Uma contestação não some atrás de uma conferência. */
export function sustentoDe(estados: EstadoLigacao[]): Sustento {
  if (!estados.length) return "solta";
  if (estados.includes("contestada")) return "contestada";
  if (estados.includes("conferida")) return "conferida";
  return "citada";
}

export function montarGrafo(memorias: Memoria[], ligacoes: Ligacao[], obras: Obra[]): GrafoDaMemoria {
  const obraPorId = new Map(obras.filter((o) => o.id).map((o) => [o.id!, o]));
  const vistas = new Set<string>();
  const mems = memorias.filter((m) => m.id && m.texto?.trim() && !vistas.has(m.id) && vistas.add(m.id)).slice(0, MAX_NEURONIOS);
  const idDaMemoria = new Set(mems.map((m) => m.id));

  // só valem ligações de uma memória que existe para uma obra que existe
  const validas = ligacoes.filter((l) => idDaMemoria.has(l.alvo.id) && obraPorId.has(l.obraId));
  const porMemoria = new Map<string, Ligacao[]>();
  for (const l of validas) porMemoria.set(l.alvo.id, [...(porMemoria.get(l.alvo.id) ?? []), l]);

  const neuronios: Neuronio[] = mems.map((m) => {
    const ls = porMemoria.get(m.id) ?? [];
    return {
      id: m.id, texto: m.texto.trim(), assunto: m.assunto || "geral", em: m.em, origem: m.tipo === "gaveta" ? "conversa" : "estudo",
      sustento: sustentoDe(ls.map((l) => l.estado)),
      peso: Math.min(1, Math.max(0.15, m.peso ?? 0.4)),
      obras: [...new Set(ls.map((l) => l.obraId))],
      aposentado: Boolean(m.substituidaPor),
    };
  });

  const apoios = new Map<string, Record<EstadoLigacao, number>>();
  for (const l of validas) {
    const a = apoios.get(l.obraId) ?? { conferida: 0, citada: 0, contestada: 0 };
    a[l.estado] += 1;
    apoios.set(l.obraId, a);
  }
  const livros: LivroDoGrafo[] = [...apoios.entries()]
    .map(([id, a]) => {
      const o = obraPorId.get(id)!;
      return { id, titulo: o.titulo, autoria: autoriaCurta(o), cor: o.capaCor, estado: o.estado, apoios: a };
    })
    .sort((x, y) => total(y.apoios) - total(x.apoios) || x.titulo.localeCompare(y.titulo));

  const sinapses: Sinapse[] = validas.map((l) => ({ tipo: "apoio", de: l.alvo.id, para: l.obraId, estado: l.estado, trecho: l.trecho, localizador: l.localizador }));
  for (const m of mems) if (m.substituidaPor && idDaMemoria.has(m.substituidaPor)) sinapses.push({ tipo: "substitui", de: m.id, para: m.substituidaPor });
  sinapses.push(...vizinhas(neuronios));
  sinapses.push(...emSequencia(mems));

  const nomes = new Map(mems.map((m) => [m.assunto || "geral", m.assuntoNome || m.assunto || "Geral"]));
  const lobos: Lobo[] = [...nomes.entries()]
    .map(([id, nome]) => {
      const dele = neuronios.filter((n) => n.assunto === id);
      return { id, nome, neuronios: dele.length, conferidas: dele.filter((n) => n.sustento === "conferida").length };
    })
    .sort((a, b) => b.neuronios - a.neuronios || a.nome.localeCompare(b.nome));

  const contagem: Record<Sustento, number> = { conferida: 0, citada: 0, contestada: 0, solta: 0 };
  for (const n of neuronios) contagem[n.sustento] += 1;
  return { neuronios, livros, sinapses, lobos, contagem };
}

const total = (a: Record<EstadoLigacao, number>) => a.conferida + a.citada + a.contestada;

/** O mesmo grafo só com as memórias de uma origem: saem os neurônios das outras, os fios deles e os livros que sobram sem apoio. */
export function recortarPorOrigem(g: GrafoDaMemoria, origem: OrigemDaMemoria | null): GrafoDaMemoria {
  if (!origem) return g;
  const neuronios = g.neuronios.filter((n) => n.origem === origem);
  const fica = new Set(neuronios.map((n) => n.id));
  const sinapses = g.sinapses.filter((s) => fica.has(s.de) && (s.tipo === "apoio" || fica.has(s.para)));
  const apoios = new Map<string, Record<EstadoLigacao, number>>();
  for (const s of sinapses) if (s.tipo === "apoio") { const a = apoios.get(s.para) ?? { conferida: 0, citada: 0, contestada: 0 }; a[s.estado] += 1; apoios.set(s.para, a); }
  const livros = g.livros.filter((l) => apoios.has(l.id)).map((l) => ({ ...l, apoios: apoios.get(l.id)! }));
  const lobos = g.lobos.map((l) => { const dele = neuronios.filter((n) => n.assunto === l.id); return { ...l, neuronios: dele.length, conferidas: dele.filter((n) => n.sustento === "conferida").length }; }).filter((l) => l.neuronios > 0);
  const contagem: Record<Sustento, number> = { conferida: 0, citada: 0, contestada: 0, solta: 0 };
  for (const n of neuronios) contagem[n.sustento] += 1;
  return { neuronios, livros, sinapses, lobos, contagem };
}

/** O fio do tempo: dentro de um assunto, cada memória se liga à que veio logo antes (só as que têm data). */
function emSequencia(mems: Memoria[]): Sinapse[] {
  const porAssunto = new Map<string, Memoria[]>();
  for (const m of mems) if (m.em) porAssunto.set(m.assunto || "geral", [...(porAssunto.get(m.assunto || "geral") ?? []), m]);
  const out: Sinapse[] = [];
  for (const lista of porAssunto.values()) {
    const l = [...lista].sort((a, b) => (a.em! < b.em! ? -1 : a.em! > b.em! ? 1 : a.id.localeCompare(b.id)));
    for (let i = 1; i < l.length; i++) out.push({ tipo: "sequencia", de: l[i - 1].id, para: l[i].id });
  }
  return out;
}

/**
 * Sinapses entre memórias: duas memórias que se apoiam na MESMA obra são vizinhas (o livro as aproxima). Dentro do
 * mesmo assunto a força é maior. Cada neurônio guarda só as mais fortes, para o desenho não virar um novelo.
 */
function vizinhas(ns: Neuronio[]): Sinapse[] {
  const porObra = new Map<string, Neuronio[]>();
  for (const n of ns) for (const o of n.obras) porObra.set(o, [...(porObra.get(o) ?? []), n]);
  const forca = new Map<string, number>();
  for (const grupo of porObra.values()) {
    const g = grupo.slice(0, 40);
    for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) {
      const [a, b] = g[i].id < g[j].id ? [g[i], g[j]] : [g[j], g[i]];
      const k = `${a.id}\u0000${b.id}`;
      forca.set(k, (forca.get(k) ?? 0) + (a.assunto === b.assunto ? 1 : 0.6));
    }
  }
  const usadas = new Map<string, number>();
  const out: Sinapse[] = [];
  for (const [k, f] of [...forca.entries()].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))) {
    const [de, para] = k.split("\u0000");
    if ((usadas.get(de) ?? 0) >= MAX_VIZINHAS_POR_NEURONIO || (usadas.get(para) ?? 0) >= MAX_VIZINHAS_POR_NEURONIO) continue;
    usadas.set(de, (usadas.get(de) ?? 0) + 1);
    usadas.set(para, (usadas.get(para) ?? 0) + 1);
    out.push({ tipo: "vizinhas", de, para, forca: Math.min(1, f / 2) });
  }
  return out;
}

// ───────────────────────────── o desenho: um cérebro com a estante embaixo ─────────────────────────────

export type Ponto = { x: number; y: number };
export type Disposicao = {
  /** centro e raio (em x e em y) de cada lobo */
  lobos: Record<string, Ponto & { rx: number; ry: number }>;
  neuronios: Record<string, Ponto & { r: number }>;
  /** o livro em pé: x,y = o pé do livro (centro da base); w,h = tamanho */
  livros: Record<string, Ponto & { w: number; h: number }>;
  /** a linha da prateleira */
  prateleira: { x1: number; x2: number; y: number };
  /** o contorno do cérebro (para desenhar a silhueta) */
  cerebro: Ponto & { rx: number; ry: number };
};

/** Número estável em [0,1) a partir de um texto: o mesmo neurônio cai sempre no mesmo lugar. */
export function semente(s: string, sal = 0): number {
  let h = 2166136261 ^ sal;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/**
 * Posições determinísticas. O cérebro ocupa os dois terços de cima; a estante, a faixa de baixo.
 * Os lobos se espalham numa elipse (o maior no meio, em cima); os neurônios enchem o lobo em espiral de girassol,
 * com um pequeno desvio pela semente para não parecer grade.
 */
export function dispor(g: GrafoDaMemoria, largura: number, altura: number): Disposicao {
  const L = Math.max(320, largura), A = Math.max(320, altura);
  const temLivros = g.livros.length > 0;
  const alturaCerebro = temLivros ? A * 0.68 : A * 0.92;
  const cerebro = { x: L / 2, y: alturaCerebro * 0.52, rx: Math.min(L * 0.44, alturaCerebro * 0.78), ry: alturaCerebro * 0.42 };

  const lobos: Disposicao["lobos"] = {};
  const n = g.lobos.length;
  const totalN = Math.max(1, g.neuronios.length);
  g.lobos.forEach((l, i) => {
    // um só: ocupa o cérebro; vários: giram em volta do centro, começando em cima
    const ang = n === 1 ? 0 : -Math.PI / 2 + (i / n) * Math.PI * 2;
    const afasta = n === 1 ? 0 : 0.6;
    const parte = Math.sqrt(l.neuronios / totalN);
    // o lobo cabe no seu pedaço do anel (não invade o vizinho) e cresce com a parte das memórias que tem
    const teto = n === 2 ? 0.5 : Math.sin(Math.PI / n) * afasta * 1.02;
    const base = n === 1 ? 0.9 : Math.min(teto, 0.18 + parte * 0.4);
    lobos[l.id] = {
      x: cerebro.x + Math.cos(ang) * cerebro.rx * afasta,
      y: cerebro.y + Math.sin(ang) * cerebro.ry * afasta,
      rx: cerebro.rx * base, ry: cerebro.ry * base,
    };
  });

  const neuronios: Disposicao["neuronios"] = {};
  const noLobo = new Map<string, number>();
  const AUREO = Math.PI * (3 - Math.sqrt(5));
  for (const nr of g.neuronios) {
    const lobo = lobos[nr.assunto] ?? { ...cerebro, rx: cerebro.rx * 0.9, ry: cerebro.ry * 0.9 };
    const k = noLobo.get(nr.assunto) ?? 0;
    noLobo.set(nr.assunto, k + 1);
    const quantos = Math.max(1, g.lobos.find((x) => x.id === nr.assunto)?.neuronios ?? 1);
    const raio = Math.sqrt((k + 0.5) / quantos) * 0.92;
    const ang = k * AUREO + semente(nr.id) * 0.6;
    const desvio = (semente(nr.id, 7) - 0.5) * 0.08;
    neuronios[nr.id] = {
      x: lobo.x + Math.cos(ang) * lobo.rx * (raio + desvio),
      y: lobo.y + Math.sin(ang) * lobo.ry * (raio + desvio),
      r: 2.4 + nr.peso * 4.2,
    };
  }

  const livros: Disposicao["livros"] = {};
  const yPrateleira = A - Math.max(22, A * 0.045);
  const margem = Math.max(24, L * 0.06);
  const faixa = L - margem * 2;
  const m = g.livros.length;
  if (m) {
    const maior = Math.max(...g.livros.map((b) => total(b.apoios)));
    const passo = Math.min(46, faixa / m);
    const inicio = L / 2 - (passo * (m - 1)) / 2;
    g.livros.forEach((b, i) => {
      const w = Math.max(9, Math.min(26, passo * 0.72));
      const h = Math.min(A * 0.2, 46 + (total(b.apoios) / maior) * 38 + semente(b.id) * 10);
      livros[b.id] = { x: inicio + passo * i, y: yPrateleira, w, h };
    });
  }
  return { lobos, neuronios, livros, prateleira: { x1: margem * 0.6, x2: L - margem * 0.6, y: yPrateleira }, cerebro };
}

/** As memórias que um livro sustenta (para o clique no livro) e os livros de uma memória (para o clique no neurônio). */
export function vizinhanca(g: GrafoDaMemoria, id: string): { neuronios: string[]; livros: string[] } {
  const ns = new Set<string>(), ls = new Set<string>();
  for (const s of g.sinapses) {
    if (s.tipo === "apoio") {
      if (s.de === id) ls.add(s.para);
      if (s.para === id) ns.add(s.de);
    } else if (s.tipo === "sequencia") continue;
    else if (s.de === id) ns.add(s.para);
    else if (s.para === id) ns.add(s.de);
  }
  return { neuronios: [...ns], livros: [...ls] };
}
