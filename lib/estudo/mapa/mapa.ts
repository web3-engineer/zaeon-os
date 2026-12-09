/**
 * lib/estudo/mapa/mapa — funções PURAS do mapa único: montar a árvore (com o peso das folhas), agregar estados e
 * derivar o mapa de um estudo da Sala (árvore módulo → lição → pasta + o MEU progresso + quem escreveu em cada lição).
 */
import type { NoEstudo } from "@/lib/estudo/tipos";
import type { EstadoNo, MapaEstudo, NoArvore, NoMapa } from "./tipos";

/** a árvore do mapa: raiz = o 1º nó sem pai; nó cujo pai não existe vira filho da raiz; null = mapa vazio */
export function montarArvore(m: MapaEstudo): NoArvore | null {
  const raizNo = m.nos.find((n) => n.pai === null);
  if (!raizNo) return null;
  const nos = new Map<string, NoArvore>();
  for (const n of m.nos) if (!nos.has(n.id)) nos.set(n.id, { ...n, filhos: [], pesoTotal: 0 });
  const raiz = nos.get(raizNo.id)!;
  for (const n of nos.values()) {
    if (n === raiz) continue;
    const pai = (n.pai !== null && n.pai !== n.id && nos.get(n.pai)) || raiz;
    pai.filhos.push(n);
  }
  const somar = (n: NoArvore, visto: Set<string>): number => {
    visto.add(n.id);
    n.filhos = n.filhos.filter((f) => !visto.has(f.id));
    n.pesoTotal = n.filhos.length ? n.filhos.reduce((s, f) => s + somar(f, visto), 0) : Math.max(n.peso, 1);
    return n.pesoTotal;
  };
  somar(raiz, new Set());
  return raiz;
}

export const folhas = (n: NoArvore): NoArvore[] => (n.filhos.length ? n.filhos.flatMap(folhas) : [n]);

export const profundidade = (n: NoArvore): number => (n.filhos.length ? 1 + Math.max(...n.filhos.map(profundidade)) : 0);

/** o estado de quem tem filhos: agora > falhou > (todos feitos = feito) > (algum feito = agora) > falta */
export function estadoAgregado(estados: EstadoNo[]): EstadoNo {
  if (!estados.length) return "falta";
  if (estados.includes("agora")) return "agora";
  if (estados.includes("falhou")) return "falhou";
  if (estados.every((e) => e === "feito")) return "feito";
  return estados.includes("feito") ? "agora" : "falta";
}

export const cortar = (nome: string, max: number): string => (nome.length > max ? `${nome.slice(0, Math.max(1, max - 1))}…` : nome);

/** o id da raiz sintética do mapa: "~" não existe no alfabeto dos ids da árvore (base36), então nunca colide */
export const ID_RAIZ = "~raiz";

/**
 * o mapa de um estudo da Sala: raiz (o título) → módulos ("fase") → lições e pastas. Lição feita = está em `feitas`;
 * a 1ª lição não feita na ordem da árvore = agora; o resto = falta. A lição tem o estado DELA (as pastas dentro dela
 * herdam esse estado: lição feita com pastas continua feita). Módulo e pasta fora de lição = estado agregado dos filhos.
 * `autores[noId]` = quem escreveu por último naquela lição (a borda do nó); só as chaves PRÓPRIAS valem
 * (um nó chamado "constructor" não herda nada do Object.prototype).
 */
export function mapaDaArvore(e: { titulo: string; arvore: NoEstudo[] }, feitas: string[], autores: Record<string, string>): MapaEstudo {
  const feitasSet = new Set(feitas);
  const ordem: string[] = [];
  const andar = (ns: NoEstudo[]) => ns.forEach((n) => { if (n.tipo === "licao") ordem.push(n.id); andar(n.filhos); });
  andar(e.arvore);
  const atual = ordem.find((id) => !feitasSet.has(id));
  const autorDe = (id: string): string | undefined => {
    const a = Object.prototype.hasOwnProperty.call(autores, id) ? autores[id] : undefined;
    return typeof a === "string" && a ? a : undefined;
  };

  const nos: NoMapa[] = [{ id: ID_RAIZ, pai: null, nome: e.titulo || "Estudo", tipo: "estudo", estado: "falta", peso: 1 }];
  /** `herdado` = o estado da lição de cima (pasta dentro de lição) */
  const visitar = (n: NoEstudo, pai: string, herdado?: EstadoNo): EstadoNo => {
    const idx = nos.length;
    const autorId = autorDe(n.id);
    nos.push({ id: n.id, pai, nome: n.titulo, tipo: n.tipo === "modulo" ? "fase" : n.tipo, estado: "falta", peso: 1, ...(autorId ? { autorId } : {}) });
    let estado: EstadoNo;
    if (n.tipo === "licao") {
      estado = feitasSet.has(n.id) ? "feito" : n.id === atual ? "agora" : "falta";
      n.filhos.forEach((f) => visitar(f, n.id, estado));
    } else if (herdado) {
      estado = herdado;
      n.filhos.forEach((f) => visitar(f, n.id, herdado));
    } else {
      estado = estadoAgregado(n.filhos.map((f) => visitar(f, n.id)));
    }
    nos[idx].estado = estado;
    return estado;
  };
  const raizEstados = e.arvore.map((n) => visitar(n, ID_RAIZ));
  nos[0].estado = estadoAgregado(raizEstados);
  return { titulo: e.titulo, nos, relacoes: [] };
}

/** o que o gerador traçou do projeto (lib/estudo/gerador/criar: MapaGerado) — só o pedaço que o mapa usa */
export type PartesDoMapa = { partes: { nome: string; tipo: string; fase: number; filhos: { nome: string; tipo: string }[] }[] };

/**
 * fatia 2: pendura as PARTES do projeto (pastas e arquivos, peças, estruturas…) sob a fase delas — fase 1/2/3 = o
 * 2º/3º/4º módulo da árvore (sem esse módulo, a raiz). Tudo nasce "falta"; as fases que ganharam partes e a raiz
 * recalculam o estado. Ids `parte-<i>` / `parte-<i>-<j>` (o "-" não sai do novoIdNo, então nunca colide).
 */
export function mapaComPartes(base: MapaEstudo, arvore: NoEstudo[], gerado: PartesDoMapa): MapaEstudo {
  const nos = base.nos.map((n) => ({ ...n }));
  const tocadas = new Set<string>();
  (Array.isArray(gerado?.partes) ? gerado.partes : []).forEach((p, i) => {
    const pai = arvore[p.fase]?.tipo === "modulo" ? arvore[p.fase].id : ID_RAIZ;
    tocadas.add(pai);
    nos.push({ id: `parte-${i}`, pai, nome: p.nome, tipo: p.tipo, estado: "falta", peso: 1 });
    (Array.isArray(p.filhos) ? p.filhos : []).forEach((f, j) => nos.push({ id: `parte-${i}-${j}`, pai: `parte-${i}`, nome: f.nome, tipo: f.tipo, estado: "falta", peso: 1 }));
  });
  const filhosDe = (id: string) => nos.filter((n) => n.pai === id).map((n) => n.estado);
  for (const n of nos) if (n.id !== ID_RAIZ && tocadas.has(n.id)) n.estado = estadoAgregado(filhosDe(n.id));
  const raiz = nos.find((n) => n.id === ID_RAIZ);
  if (raiz) raiz.estado = estadoAgregado(filhosDe(ID_RAIZ));
  return { ...base, nos };
}
