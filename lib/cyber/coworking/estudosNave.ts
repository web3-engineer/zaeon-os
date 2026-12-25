/**
 * Cyberespaço — os ESTUDOS vistos da nave (PURO): a tela de estudos do coworking vivo fala com as MESMAS rotas HTTP do
 * laboratório (`/api/estudo`), sem importar nada do código dele. Aqui ficam o que a tela mostra de cada estudo, a
 * validação do que a pessoa digita e um cliente fino com o `fetch` injetável (o teste e a prévia usam um de mentira).
 */
export type EstudoNave = {
  id: string; titulo: string;
  /** dono | editor | leitor */ papel: string;
  /** de quem é, quando não é meu */ dono: string | null;
  licoes: number; feitas: number;
  /** 0–100 */ pct: number;
  /** a lição em que a pessoa está agora */ onde: string | null;
  /** quando mexeu por último (ISO) */ atualizadoEm: string | null;
};
export type Res<T> = { ok: true; valor: T } | { ok: false; erro: string };
export type ServicoEstudos = {
  listar(): Promise<Res<EstudoNave[]>>;
  /** um estudo vazio com este título */
  criar(titulo: string): Promise<Res<{ id: string }>>;
  /** a IA traça o estudo inteiro a partir de um tema */
  gerar(tema: string): Promise<Res<{ id: string; titulo: string }>>;
  renomear(id: string, titulo: string): Promise<Res<{ titulo: string }>>;
  /** o gerador por IA está ligado neste servidor? */
  podeGerar(): Promise<boolean>;
};

export const LIMITE = { titulo: 120, temaMin: 3, temaMax: 200 } as const;
const limpar = (s: unknown) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim() : "");
/** o título que a pessoa digitou, pronto pra mandar; vazio ou longo demais → null */
export function tituloValido(s: unknown): string | null { const t = limpar(s); return t && t.length <= LIMITE.titulo ? t : null; }
export function temaValido(s: unknown): string | null { const t = limpar(s); return t.length >= LIMITE.temaMin && t.length <= LIMITE.temaMax ? t : null; }

const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
/** um item de `GET /api/estudo` → o que a tela mostra; item sem id ou sem título é descartado */
export function estudoDaLista(raw: unknown, euId?: string | null): EstudoNave | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>, id = typeof r.id === "string" ? r.id : "", titulo = limpar(r.titulo);
  if (!/^[a-f0-9]{24}$/i.test(id) || !titulo) return null;
  const p = (r.progresso && typeof r.progresso === "object" ? r.progresso : {}) as Record<string, unknown>;
  const licoes = n(p.licoes), feitas = Math.min(n(p.feitas), licoes);
  const meu = !!euId && r.ownerId === euId;
  return {
    id, titulo: titulo.slice(0, LIMITE.titulo), papel: typeof r.papel === "string" ? r.papel : "leitor",
    dono: meu ? null : limpar(r.donoNome).slice(0, 60) || null,
    licoes, feitas, pct: licoes ? Math.round((feitas / licoes) * 100) : 0,
    onde: limpar(p.passoNome).slice(0, 120) || null,
    atualizadoEm: typeof r.updatedAt === "string" ? r.updatedAt : null,
  };
}
export function estudosDaResposta(corpo: unknown, euId?: string | null): EstudoNave[] {
  const lista = corpo && typeof corpo === "object" ? (corpo as { estudos?: unknown }).estudos : null;
  return Array.isArray(lista) ? lista.flatMap((e) => { const x = estudoDaLista(e, euId); return x ? [x] : []; }) : [];
}
/** pode mudar o título? (o servidor confere de novo) */
export const podeEditar = (e: Pick<EstudoNave, "papel">) => e.papel === "dono" || e.papel === "editor";

/** a frase pra pessoa quando a rota recusa (o texto do servidor só passa no teto diário, que já vem pronto) */
export function erroDaRota(status: number, corpo: unknown): string {
  const doServidor = corpo && typeof corpo === "object" ? limpar((corpo as { error?: unknown }).error).slice(0, 160) : "";
  if (status === 401) return "Entre na sua conta para ver os seus estudos.";
  if (status === 403) return "Você não tem permissão para isso neste estudo.";
  if (status === 404) return "Os estudos não estão ligados aqui.";
  if (status === 429) return doServidor || "Você chegou ao limite de hoje. Tente amanhã.";
  if (status === 400 || status === 422) return "Confira o que você escreveu e tente de novo.";
  return "Não deu certo agora. Tente de novo em instantes.";
}

type Buscar = (url: string, init?: RequestInit) => Promise<Response>;
/** o cliente de verdade: as rotas do laboratório, com a sessão do navegador. Nada da pessoa vai em endereço. */
export function servicoHttp(buscar: Buscar = (u, i) => fetch(u, i), euId?: string | null): ServicoEstudos {
  const json = { "Content-Type": "application/json" };
  async function pedir<T>(url: string, init: RequestInit | undefined, ler: (corpo: unknown) => T | null): Promise<Res<T>> {
    try {
      const r = await buscar(url, { cache: "no-store", ...init }), corpo: unknown = await r.json().catch(() => null);
      if (!r.ok) return { ok: false, erro: erroDaRota(r.status, corpo) };
      const valor = ler(corpo);
      return valor === null ? { ok: false, erro: erroDaRota(500, null) } : { ok: true, valor };
    } catch { return { ok: false, erro: "Sem conexão. Tente de novo." }; }
  }
  const id = (c: unknown) => { const v = c && typeof c === "object" ? (c as { id?: unknown }).id : null; return typeof v === "string" && v ? v : null; };
  return {
    listar: () => pedir("/api/estudo", undefined, (c) => estudosDaResposta(c, euId)),
    async criar(titulo) {
      const t = tituloValido(titulo); if (!t) return { ok: false, erro: "Dê um título de até 120 letras." };
      return pedir("/api/estudo", { method: "POST", headers: json, body: JSON.stringify({ titulo: t }) }, (c) => { const i = id(c); return i ? { id: i } : null; });
    },
    async gerar(tema) {
      const t = temaValido(tema); if (!t) return { ok: false, erro: "Escreva o tema com 3 a 200 letras." };
      return pedir("/api/estudo/gerar", { method: "POST", headers: json, body: JSON.stringify({ tema: t }) }, (c) => { const i = id(c); return i ? { id: i, titulo: limpar((c as { titulo?: unknown }).titulo) || t } : null; });
    },
    async renomear(estudoId, titulo) {
      const t = tituloValido(titulo); if (!t) return { ok: false, erro: "Dê um título de até 120 letras." };
      if (!/^[a-f0-9]{24}$/i.test(estudoId)) return { ok: false, erro: erroDaRota(400, null) };
      return pedir(`/api/estudo/${estudoId}`, { method: "PUT", headers: json, body: JSON.stringify({ titulo: t }) }, (c) => ({ titulo: limpar((c as { titulo?: unknown } | null)?.titulo) || t }));
    },
    async podeGerar() { const r = await pedir("/api/estudo/flag", undefined, (c) => !!(c && typeof c === "object" && (c as { gerador?: unknown }).gerador)); return r.ok && r.valor; },
  };
}
