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

/**
 * o mapa de um estudo da Sala: raiz (o título) → módulos ("fase") → lições e pastas. Lição feita = está em `feitas`;
 * a 1ª lição não feita na ordem da árvore = agora; o resto = falta. Módulo e pasta = estado agregado dos filhos.
 * `autores[noId]` = quem escreveu por último naquela lição (a borda do nó).
 */
export function mapaDaArvore(e: { titulo: string; arvore: NoEstudo[] }, feitas: string[], autores: Record<string, string>): MapaEstudo {
  const feitasSet = new Set(feitas);
  const ordem: string[] = [];
  const andar = (ns: NoEstudo[]) => ns.forEach((n) => { if (n.tipo === "licao") ordem.push(n.id); andar(n.filhos); });
  andar(e.arvore);
  const atual = ordem.find((id) => !feitasSet.has(id));

  const nos: NoMapa[] = [{ id: "raiz", pai: null, nome: e.titulo || "Estudo", tipo: "estudo", estado: "falta", peso: 1 }];
  const visitar = (n: NoEstudo, pai: string): EstadoNo => {
    const idx = nos.length;
    nos.push({ id: n.id, pai, nome: n.titulo, tipo: n.tipo === "modulo" ? "fase" : n.tipo, estado: "falta", peso: 1, ...(autores[n.id] ? { autorId: autores[n.id] } : {}) });
    const dosFilhos = n.filhos.map((f) => visitar(f, n.id));
    const estado: EstadoNo = n.tipo === "licao" && !n.filhos.some((f) => f.tipo === "licao")
      ? (feitasSet.has(n.id) ? "feito" : n.id === atual ? "agora" : "falta")
      : n.tipo === "licao" ? estadoAgregado([feitasSet.has(n.id) ? "feito" : n.id === atual ? "agora" : "falta", ...dosFilhos])
      : estadoAgregado(dosFilhos);
    nos[idx].estado = estado;
    return estado;
  };
  const raizEstados = e.arvore.map((n) => visitar(n, "raiz"));
  nos[0].estado = estadoAgregado(raizEstados);
  return { titulo: e.titulo, nos, relacoes: [] };
}
