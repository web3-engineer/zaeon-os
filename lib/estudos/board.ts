/**
 * MEUS ESTUDOS — o BOARD (PURO, client-safe). "Meus estudos" voltou a ser o canvas onde os cards são colados e
 * arrastados, com mais de uma pessoa no board ao mesmo tempo (pedido do dono, out/2026). A estética é de BLUEPRINT
 * (o ponto focal de UX/UI e de conceito): papel azul técnico, grade, traço branco.
 *
 * Por cima dele mora o HARNESS dos estudos: um card de ESTUDO é a raiz; dentro dele se gera o PERCURSO (o Cérebro) e
 * a RESPOSTA CERTEIRA (o Scholar com as citações checadas no texto do artigo); cada resposta vira uma RAMIFICAÇÃO que
 * cresce da DIREITA pra ESQUERDA, ligada ao card de onde saiu:
 *  - CONFIRMAÇÃO: factível, checada e confirmada pela literatura (com as fontes) — card cheio;
 *  - ESPECULAÇÃO: ainda não confirmada — ganha lugar no board, mas num card MENOR e tracejado (distinguível).
 * Os cards livres (nota, pergunta) continuam: o harness é uma estrutura a mais dentro do board.
 *
 * Mora no modelo `Cartolina` (surface `meus-estudos`): dono, membros (editor/leitor), convite por link e o `rev` do
 * controle otimista vêm de graça. Tudo que chega do cliente passa por `sanitizarCard` antes de tocar o banco.
 */
export const SURFACE_ESTUDOS = "meus-estudos" as const;

export type TipoCard = "estudo" | "percurso" | "confirmacao" | "especulacao" | "nota" | "pergunta" | "video";
export const TIPOS_CARD: readonly TipoCard[] = ["estudo", "percurso", "confirmacao", "especulacao", "nota", "pergunta", "video"];
/** os tipos do HARNESS (gerados dentro de um estudo) × os livres */
export const TIPOS_RAMO: readonly TipoCard[] = ["percurso", "confirmacao", "especulacao"];

export type Fonte = { titulo: string; url?: string; trecho?: string; ano?: number };
export type CardEstudo = {
  id: string; tipo: TipoCard;
  titulo?: string; corpo?: string;
  x: number; y: number; w: number;
  /** de qual card esta ramificação saiu (a linha liga o lado ESQUERDO do pai ao DIREITO do filho) */
  pai?: string;
  /** as fontes que confirmam (só nas confirmações) */
  fontes?: Fonte[];
  /** #909: os artigos LIDOS pela Resposta certeira quando nenhuma citação pôde ser conferida (só nas especulações).
   *  Mostra de onde a resposta veio sem dizer que foi conferida: não conta como fonte nem entra no blueprint. */
  lidos?: Fonte[];
  /** quem criou (userId) — pra mostrar a cor de quem colou */
  autor?: string;
  /** o número do carimbo (N-02), contado por tipo e fixo: apagar outro card não muda (#901). Os antigos não têm:
   *  `numerosDosCards` dá um número a eles sem repetir os gravados */
  num?: number;
  /** (só no ESTUDO) o PRODUTO FINAL — o resultado que dá pra entregar/vender (o blueprint — lib/estudos/blueprint) */
  produto?: string;
  /** (só no ESTUDO) o link do código/entregável (pode ser PRIVADO: só quem valida abre) */
  repo?: string;
  /** (só no ESTUDO) os SELOS de validação — gravados SÓ pelo servidor (o cliente não forja: `aplicarOps` mantém os do banco) */
  selos?: Selos;
  /** quando foi criado (ms) — a ordem do FÓRUM (lib/estudos/forum). Os antigos não têm: contam pela posição na lista */
  em?: number;
  /** (só no VÍDEO) o vídeo do YouTube fixado no tema pelo modal de vídeo do fórum */
  video?: VideoCard;
};
export type VideoCard = { id: string; titulo: string; canal?: string; duracao?: string };
/** o id de um vídeo do YouTube (11 caracteres) */
export const ID_YOUTUBE = /^[\w-]{11}$/;
export type Selos = {
  /** a checagem dos links (as fontes e o repositório): quantos responderam e quando */
  links?: { ok: number; total: number; em: number };
};

export const MAX_CARDS_ESTUDO = 500;
const MAX_TEXTO = 6000, MAX_TITULO = 200, MAX_ID = 64, MAX_FONTES = 8, ID_RE = /^[\w:.-]+$/;
/** a largura de cada tipo (as especulações são MENORES) */
export const LARGURA: Record<TipoCard, number> = { estudo: 380, percurso: 300, confirmacao: 320, especulacao: 230, nota: 260, pergunta: 260, video: 300 };

const str = (v: unknown, max: number): string | undefined => (typeof v === "string" && v.trim() ? v.slice(0, max) : undefined);
const num = (v: unknown, min: number, max: number): number | undefined => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : undefined);
const idOk = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= MAX_ID && ID_RE.test(v);

/** só http(s) — nada de javascript: num link que o colega vai clicar */
export function urlSegura(v: unknown): string | undefined {
  if (typeof v !== "string") return undefined;
  try { const u = new URL(v.trim()); return u.protocol === "https:" || u.protocol === "http:" ? u.toString().slice(0, 500) : undefined; } catch { return undefined; }
}

/** null = card inválido (descartado) */
export function sanitizarCard(raw: unknown): CardEstudo | null {
  if (!raw || typeof raw !== "object") return null;
  const c = raw as Record<string, unknown>;
  if (!idOk(c.id) || typeof c.tipo !== "string" || !(TIPOS_CARD as readonly string[]).includes(c.tipo)) return null;
  const tipo = c.tipo as TipoCard;
  const x = num(c.x, -40000, 40000), y = num(c.y, -40000, 40000), w = num(c.w, 160, 900) ?? LARGURA[tipo];
  if (x === undefined || y === undefined) return null;
  const card: CardEstudo = { id: c.id, tipo, x, y, w };
  const titulo = str(c.titulo, MAX_TITULO), corpo = str(c.corpo, MAX_TEXTO);
  if (titulo) card.titulo = titulo;
  if (corpo) card.corpo = corpo;
  if (idOk(c.pai) && c.pai !== c.id) card.pai = c.pai;
  if (idOk(c.autor)) card.autor = c.autor;
  const n = num(c.num, 1, 999); if (n !== undefined) card.num = Math.round(n);
  const em = num(c.em, 0, 9e15); if (em !== undefined) card.em = Math.round(em);
  if (tipo === "video") {
    const v = c.video as Record<string, unknown> | undefined;
    if (!v || typeof v !== "object" || typeof v.id !== "string" || !ID_YOUTUBE.test(v.id)) return null;
    const vt = str(v.titulo, MAX_TITULO) ?? "Vídeo", canal = str(v.canal, 120), duracao = str(v.duracao, 20);
    card.video = { id: v.id, titulo: vt, ...(canal ? { canal } : {}), ...(duracao ? { duracao } : {}) };
  }
  if (tipo === "estudo") {
    const produto = str(c.produto, 2000), repo = urlSegura(c.repo);
    if (produto) card.produto = produto;
    if (repo) card.repo = repo;
    const l = (c.selos as Selos | undefined)?.links;
    if (l && typeof l === "object") { const ok = num(l.ok, 0, 100), total = num(l.total, 0, 100), em = num(l.em, 0, 9e15); if (ok !== undefined && total !== undefined && em !== undefined && ok <= total) card.selos = { links: { ok: Math.round(ok), total: Math.round(total), em: Math.round(em) } }; }
  }
  if (tipo === "especulacao" && Array.isArray(c.lidos)) {
    const ls = lerFontes(c.lidos).map(({ trecho: _t, ...f }) => { void _t; return f; });
    if (ls.length) card.lidos = ls;
  }
  if (tipo === "confirmacao" && Array.isArray(c.fontes)) {
    const fs = lerFontes(c.fontes);
    if (fs.length) card.fontes = fs;
  }
  return card;
}

/** a lista de fontes vinda do cliente ou da IA → só as com título, link seguro e ano plausível */
function lerFontes(lista: unknown[]): Fonte[] {
  return lista.map((f): Fonte | null => {
    if (!f || typeof f !== "object") return null;
    const o = f as Record<string, unknown>, t = str(o.titulo, 300); if (!t) return null;
    const fonte: Fonte = { titulo: t }, url = urlSegura(o.url), trecho = str(o.trecho, 600), ano = num(o.ano, 1500, 2100);
    if (url) fonte.url = url; if (trecho) fonte.trecho = trecho; if (ano !== undefined) fonte.ano = Math.round(ano);
    return fonte;
  }).filter((f): f is Fonte => f !== null).slice(0, MAX_FONTES);
}
/** o Json do banco como cards — o corrompido some em vez de lançar (e o que for do formato antigo da cartolina, também) */
export function lerCards(json: unknown): CardEstudo[] {
  return Array.isArray(json) ? json.map(sanitizarCard).filter((c): c is CardEstudo => c !== null).slice(0, MAX_CARDS_ESTUDO) : [];
}

export type OpsBoard = { upsert?: unknown[]; remove?: unknown[] };
/** aplica as operações (por card): remove primeiro, depois insere/atualiza; os filhos de um card removido viram soltos.
 *  Os SELOS são do servidor: vindos do cliente (`servidor` falso) são ignorados e os do banco ficam */
export function aplicarOps(atual: readonly CardEstudo[], ops: OpsBoard, o: { servidor?: boolean } = {}): CardEstudo[] {
  const remover = new Set((Array.isArray(ops.remove) ? ops.remove : []).filter(idOk));
  const mapa = new Map(atual.filter((c) => !remover.has(c.id)).map((c) => [c.id, c] as const));
  for (const raw of Array.isArray(ops.upsert) ? ops.upsert : []) {
    const c = sanitizarCard(raw); if (!c || remover.has(c.id)) continue;
    if (!o.servidor) { const antes = mapa.get(c.id)?.selos; delete c.selos; if (antes) c.selos = antes; }
    mapa.set(c.id, c);
  }
  if (mapa.size > MAX_CARDS_ESTUDO) throw new Error("board_limit");
  const out = [...mapa.values()];
  return out.map((c) => { if (c.pai && !mapa.has(c.pai)) { const { pai: _p, ...solto } = c; void _p; return solto; } return c; });
}
/** junta o estado REMOTO com o local sem perder o que eu ainda não salvei (`pendentes` = ids com edição minha em voo) */
export function mesclarRemoto(local: readonly CardEstudo[], remoto: readonly CardEstudo[], pendentes: ReadonlySet<string>): CardEstudo[] {
  const meus = new Map(local.filter((c) => pendentes.has(c.id)).map((c) => [c.id, c] as const));
  // Ausente no local + pendente significa exclusão, não um card a restaurar.
  const out = remoto.filter((c) => !pendentes.has(c.id) || meus.has(c.id)).map((c) => meus.get(c.id) ?? c);
  for (const [id, c] of meus) if (!remoto.some((r) => r.id === id)) out.push(c);
  return out;
}

// ───────────── as RAMIFICAÇÕES (da direita pra esquerda) ─────────────
/** quanto o filho fica à ESQUERDA do pai e o espaço vertical entre irmãos */
export const RAMO = { dx: 90, dy: 34 } as const;
/** onde entra um novo filho do card `pai`: à esquerda dele, embaixo do último irmão (os ramos descem em leque) */
export function posicaoDoFilho(pai: CardEstudo, irmaos: readonly CardEstudo[], tipo: TipoCard, alturaDe: (c: CardEstudo) => number): { x: number; y: number; w: number } {
  const w = LARGURA[tipo], x = pai.x - RAMO.dx - w;
  if (!irmaos.length) return { x, y: pai.y, w };
  const baixo = Math.max(...irmaos.map((i) => i.y + alturaDe(i)));
  return { x, y: baixo + RAMO.dy, w };
}
/** os filhos diretos de um card */
export const filhosDe = (cards: readonly CardEstudo[], id: string) => cards.filter((c) => c.pai === id);
/** a raiz (o card de ESTUDO) de um card, subindo pelos pais (sem laço) */
export function raizDe(cards: readonly CardEstudo[], id: string): CardEstudo | null {
  const porId = new Map(cards.map((c) => [c.id, c] as const)); let c = porId.get(id) ?? null; const vistos = new Set<string>();
  while (c && c.pai && !vistos.has(c.id)) { vistos.add(c.id); const p = porId.get(c.pai); if (!p) break; c = p; }
  return c && c.tipo === "estudo" ? c : null;
}

/** a PROFUNDIDADE de um estudo (0..100): conta as confirmações (com fonte) muito mais que as especulações, e o percurso
 *  — a métrica rigorosa que vai decidir se o estudo vira blueprint/item (fatias seguintes) */
export function profundidade(cards: readonly CardEstudo[], estudoId: string): { nota: number; confirmacoes: number; especulacoes: number; passos: number; fontes: number } {
  const ramo: CardEstudo[] = []; const fila = [estudoId], vistos = new Set<string>();
  while (fila.length) { const id = fila.shift()!; if (vistos.has(id)) continue; vistos.add(id); for (const f of filhosDe(cards, id)) { ramo.push(f); fila.push(f.id); } }
  const confirmacoes = ramo.filter((c) => c.tipo === "confirmacao" && (c.fontes?.length ?? 0) > 0).length;
  const especulacoes = ramo.filter((c) => c.tipo === "especulacao").length;
  const passos = ramo.filter((c) => c.tipo === "percurso").length;
  const fontes = new Set(ramo.flatMap((c) => (c.fontes ?? []).map((f) => (f.url ?? f.titulo).toLowerCase()))).size;
  const bruto = confirmacoes * 12 + Math.min(fontes, 15) * 3 + Math.min(passos, 10) * 2 + Math.min(especulacoes, 10) * 0.5;
  return { nota: Math.round(Math.min(100, bruto)), confirmacoes, especulacoes, passos, fontes };
}

// ───────────── o NÚMERO do carimbo e o LUGAR do card novo (#901) ─────────────
/** o número de cada card no seu tipo (E-01, N-02…): o gravado (`num`) vale; quem não tem (cards antigos e os que o
 *  servidor gera) ganha, na ordem da lista, o menor número livre do tipo — sem repetir nenhum gravado */
export function numerosDosCards(cards: readonly CardEstudo[]): Map<string, number> {
  const out = new Map<string, number>(), usados = new Map<TipoCard, Set<number>>();
  const doTipo = (t: TipoCard) => { let s = usados.get(t); if (!s) { s = new Set(); usados.set(t, s); } return s; };
  for (const c of cards) if (c.num !== undefined && !doTipo(c.tipo).has(c.num)) { doTipo(c.tipo).add(c.num); out.set(c.id, c.num); }
  for (const c of cards) {
    if (out.has(c.id)) continue;
    const s = doTipo(c.tipo); let n = 1; while (s.has(n)) n++;
    s.add(n); out.set(c.id, n);
  }
  return out;
}
/** o número do próximo card do tipo: um a mais que o maior que já aparece (nunca reaproveita o de um apagado ainda visível) */
export function proximoNum(cards: readonly CardEstudo[], tipo: TipoCard): number {
  const ns = numerosDosCards(cards); let max = 0;
  for (const c of cards) if (c.tipo === tipo) max = Math.max(max, ns.get(c.id) ?? 0);
  return Math.min(999, max + 1);
}
/** a folga mínima entre o card novo e os outros, e o passo da procura por um lugar livre */
export const FOLGA_NOVO = 24, PASSO_NOVO = 40;
/** altura usada quando ainda não há medida do card */
export const ALTURA_PADRAO_CARD = 150;
type Retangulo = { x: number; y: number; w: number; h: number };
const encostam = (a: Retangulo, b: Retangulo) => a.x < b.x + b.w + FOLGA_NOVO && b.x < a.x + a.w + FOLGA_NOVO && a.y < b.y + b.h + FOLGA_NOVO && b.y < a.y + a.h + FOLGA_NOVO;
/** onde entra um card novo (#901 item 02): no ponto pedido ou, se o RETÂNGULO dele encostar em algum card, no lugar livre
 *  mais perto dali (procura em anéis, de PASSO_NOVO em PASSO_NOVO). Assim o card novo fica perto de onde a pessoa está
 *  olhando e nunca esconde outro. `alturaDe` dá a altura medida de cada card (sem medida, ALTURA_PADRAO_CARD). */
export function lugarLivre(cards: readonly CardEstudo[], x: number, y: number, tam: { w: number; h?: number }, alturaDe: (c: CardEstudo) => number = () => ALTURA_PADRAO_CARD): { x: number; y: number } {
  const rs = cards.map((c) => ({ x: c.x, y: c.y, w: c.w, h: alturaDe(c) }));
  const h = tam.h ?? ALTURA_PADRAO_CARD;
  const livre = (px: number, py: number) => !rs.some((r) => encostam({ x: px, y: py, w: tam.w, h }, r));
  if (livre(x, y)) return { x, y };
  let melhor: { x: number; y: number; d: number } | null = null;
  for (let anel = 1; anel <= 30 && !melhor; anel++) {
    for (let i = -anel; i <= anel; i++) for (let j = -anel; j <= anel; j++) {
      if (Math.max(Math.abs(i), Math.abs(j)) !== anel) continue;
      const px = x + i * PASSO_NOVO, py = y + j * PASSO_NOVO, d = i * i + j * j;
      if (livre(px, py) && (!melhor || d < melhor.d)) melhor = { x: px, y: py, d };
    }
  }
  return melhor ? { x: melhor.x, y: melhor.y } : { x, y };
}

/** um id novo de card */
export const novoIdCard = (tipo: TipoCard) => `${tipo}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

/** o título que o card de estudo traz antes de a pessoa escrever o tema (o do board novo e o do "+ Criar") */
export const TITULOS_PADRAO_ESTUDO: readonly string[] = ["Qual é o seu estudo?", "Novo estudo"];

/** o board de quem chega pela 1ª vez (#919 item 7): UM card de estudo; os 3 passos do guia aparecem dentro dele
 *  (passosDoGuia) e ganham ✓ conforme a pessoa faz. Antes eram 2 cards de texto longo. */
export function boardInicial(autor: string): CardEstudo[] {
  return [{ id: "estudo-inicial", tipo: "estudo", x: 640, y: 120, w: LARGURA.estudo, autor, titulo: TITULOS_PADRAO_ESTUDO[0] }];
}

/** os títulos que a resposta certeira dá às especulações que ELA cria (lib/estudos/harness: cardsDaResposta) */
const ESPECULACOES_DA_RESPOSTA = new Set(["Citações não conferidas", "Sem fonte acadêmica indexada", "Lacuna aberta"]);

/** #919 item 7: os 3 passos do guia de um card de estudo — escreveu o tema, gerou o percurso, pediu a resposta certeira */
export function passosDoGuia(cards: readonly CardEstudo[], estudoId: string): { tema: boolean; percurso: boolean; resposta: boolean; feitos: boolean } {
  const estudo = cards.find((c) => c.id === estudoId);
  const titulo = estudo?.titulo?.trim() ?? "";
  const tema = !!titulo && !TITULOS_PADRAO_ESTUDO.includes(titulo);
  const ramo: CardEstudo[] = []; const fila = [estudoId], vistos = new Set<string>();
  while (fila.length) { const id = fila.shift()!; if (vistos.has(id)) continue; vistos.add(id); for (const f of filhosDe(cards, id)) { ramo.push(f); fila.push(f.id); } }
  const percurso = ramo.some((c) => c.tipo === "percurso");
  // uma especulação feita à mão não conta: só o que a resposta certeira cria (confirmação, ou especulação com os
  // artigos lidos ou com um dos títulos dela)
  const resposta = ramo.some((c) => c.tipo === "confirmacao" || (c.tipo === "especulacao" && (!!c.lidos?.length || ESPECULACOES_DA_RESPOSTA.has(c.titulo ?? ""))));
  return { tema, percurso, resposta, feitos: tema && percurso && resposta };
}
