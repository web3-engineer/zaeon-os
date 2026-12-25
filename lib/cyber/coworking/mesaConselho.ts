/**
 * Cyberespaço — a MESA DO CONSELHO da nave inicial (fatia "conselho" do coworking vivo). PURO.
 *
 * Três IAs sentam e debatem cada afirmação de um estudo: quem VERIFICA (a Aura), o ESPECIALISTA (o Mentor do domínio)
 * e quem REFUTA (o Crítico Científico). A mesa mostra a afirmação, o voto de cada um e o veredito.
 *
 * ENTRADA: este módulo é um ADAPTADOR FINO. O motor que verifica os estudos ainda não está na main; ele emite, no canal
 * do estudo (`presence-estudo-<id>`), o evento `verificacao` no formato abaixo (`EventoVerificacao`). O tipo está
 * COPIADO aqui como forma estrutural — nada é importado do motor: quando ele chegar, basta os eventos baterem com esta
 * forma. O que chega da rede é conferido (`ehEventoVerificacao`) antes de mexer no estado.
 *
 * Enquanto o motor não chega, a mesa tem um MODO DEMONSTRAÇÃO (`roteiroDemo`), sempre marcado como tal na tela.
 */
export const EVENTO_VERIFICACAO = "verificacao";
export type PapelMembro = "verificador" | "especialista" | "refutador";
export type ValorVoto = "verdadeira" | "falsa" | "incerta";
export type Veredito = "comprovado" | "corrigido" | "suposicao" | "em_revisao";
export type Pendencia = "busca" | "modelo" | "teto" | "sugestao" | "correcao" | "fundamento";
export type VotoDaMesa = { membro: string; papel: PapelMembro; voto: ValorVoto; porque: string };
export type EventoVerificacao =
  | { tipo: "inicio"; noId: string; afirmacoes: number }
  | { tipo: "voto"; noId: string; chave: string; afirmacao: string; voto: VotoDaMesa }
  | { tipo: "veredito"; noId: string; chave: string; afirmacao: string; veredito: Veredito; pendencia?: Pendencia }
  | { tipo: "fim"; noId: string; resumo: Record<Veredito, number>; chamadas: number };

export const PAPEIS: readonly PapelMembro[] = ["verificador", "especialista", "refutador"];
const VOTOS: readonly ValorVoto[] = ["verdadeira", "falsa", "incerta"];
export const VEREDITOS: readonly Veredito[] = ["comprovado", "corrigido", "suposicao", "em_revisao"];
const PENDENCIAS: readonly Pendencia[] = ["busca", "modelo", "teto", "sugestao", "correcao", "fundamento"];
/** os três lugares da mesa, na ordem em que sentam */
export const ASSENTOS: Record<PapelMembro, { nome: string; faz: string; cor: number }> = {
  verificador: { nome: "Aura", faz: "confere com as fontes", cor: 0x7fe8ff },
  especialista: { nome: "Mentor do domínio", faz: "olha com o olho da área", cor: 0xb98cff },
  refutador: { nome: "Crítico Científico", faz: "tenta derrubar", cor: 0xffb46b },
};
export const ROTULO_VOTO: Record<ValorVoto, string> = { verdadeira: "Verdadeira", falsa: "Falsa", incerta: "Incerta" };
export const COR_VOTO: Record<ValorVoto, number> = { verdadeira: 0x54e39a, falsa: 0xff6b7a, incerta: 0xffc46b };
export const ROTULO_VEREDITO: Record<Veredito, string> = { comprovado: "Comprovado", corrigido: "Corrigido", suposicao: "Suposição", em_revisao: "Em revisão" };
export const COR_VEREDITO: Record<Veredito, number> = { comprovado: 0x54e39a, corrigido: 0x7fb8ff, suposicao: 0xffc46b, em_revisao: 0xb9c2d0 };
export const ROTULO_PENDENCIA: Record<Pendencia, string> = {
  busca: "faltou achar fonte", modelo: "o modelo não respondeu", teto: "passou do limite desta rodada",
  sugestao: "há uma sugestão de ajuste", correcao: "há uma correção a aplicar", fundamento: "falta fundamento",
};
export const LIMITE_MESA = { afirmacao: 280, porque: 320, historico: 40, id: 80 } as const;

const txt = (s: unknown, n: number): string | null => { if (typeof s !== "string") return null; const t = s.replace(/\s+/g, " ").trim(); return t ? t.slice(0, n) : null; };
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v < 1e6 ? Math.floor(v) : null);
const um = <T extends string>(lista: readonly T[], v: unknown): T | null => (typeof v === "string" && (lista as readonly string[]).includes(v) ? (v as T) : null);

/** o que chegou da rede vira um evento LIMPO (textos cortados) ou null — nada de fora mexe no estado sem passar aqui */
export function eventoLimpo(raw: unknown): EventoVerificacao | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>, noId = txt(r.noId, LIMITE_MESA.id); if (!noId) return null;
  if (r.tipo === "inicio") { const n = num(r.afirmacoes); return n === null ? null : { tipo: "inicio", noId, afirmacoes: n }; }
  if (r.tipo === "fim") {
    const res = r.resumo && typeof r.resumo === "object" ? (r.resumo as Record<string, unknown>) : null; if (!res) return null;
    const resumo = Object.fromEntries(VEREDITOS.map((v) => [v, num(res[v]) ?? 0])) as Record<Veredito, number>;
    return { tipo: "fim", noId, resumo, chamadas: num(r.chamadas) ?? 0 };
  }
  const chave = txt(r.chave, LIMITE_MESA.id), afirmacao = txt(r.afirmacao, LIMITE_MESA.afirmacao); if (!chave || !afirmacao) return null;
  if (r.tipo === "voto") {
    const v = r.voto && typeof r.voto === "object" ? (r.voto as Record<string, unknown>) : null; if (!v) return null;
    const papel = um(PAPEIS, v.papel), voto = um(VOTOS, v.voto), membro = txt(v.membro, 40); if (!papel || !voto || !membro) return null;
    return { tipo: "voto", noId, chave, afirmacao, voto: { membro, papel, voto, porque: txt(v.porque, LIMITE_MESA.porque) ?? "" } };
  }
  if (r.tipo === "veredito") {
    const veredito = um(VEREDITOS, r.veredito); if (!veredito) return null;
    const pendencia = um(PENDENCIAS, r.pendencia);
    return { tipo: "veredito", noId, chave, afirmacao, veredito, ...(pendencia ? { pendencia } : {}) };
  }
  return null;
}
export const ehEventoVerificacao = (raw: unknown): boolean => eventoLimpo(raw) !== null;

export type Debate = { chave: string; afirmacao: string; votos: Partial<Record<PapelMembro, VotoDaMesa>>; veredito: Veredito | null; pendencia?: Pendencia };
export type EstadoMesa = {
  /** vazia = ninguém debate; debatendo = votos chegando; veredito = a afirmação fechou; fim = a rodada acabou */
  fase: "vazia" | "debatendo" | "veredito" | "fim";
  noId: string | null;
  /** quantas afirmações a rodada tem e quantas já fecharam */
  total: number; fechadas: number;
  /** a afirmação na mesa agora */
  atual: Debate | null;
  /** quem falou por último (o lugar que acende) */
  falou: PapelMembro | null;
  /** as que já fecharam, da mais nova pra mais antiga */
  historico: Debate[];
  resumo: Record<Veredito, number> | null;
};
export const mesaVazia = (): EstadoMesa => ({ fase: "vazia", noId: null, total: 0, fechadas: 0, atual: null, falou: null, historico: [], resumo: null });

/** o redutor: um evento limpo → o estado novo (nunca muda o estado que recebeu) */
export function reduzirMesa(m: EstadoMesa, e: EventoVerificacao): EstadoMesa {
  if (e.tipo === "inicio") return { ...mesaVazia(), fase: "debatendo", noId: e.noId, total: e.afirmacoes };
  // um evento de OUTRA rodada (outro nó) no meio desta: começa a rodada nova em vez de misturar
  const base = m.noId && m.noId !== e.noId ? { ...mesaVazia(), noId: e.noId } : m.noId ? m : { ...m, noId: e.noId };
  if (e.tipo === "fim") return { ...base, fase: "fim", atual: null, falou: null, resumo: e.resumo };
  const mesma = base.atual && base.atual.chave === e.chave ? base.atual : null;
  // chegou voto/veredito de outra afirmação com uma aberta na mesa: a aberta vai pro histórico como está
  const historico = !mesma && base.atual && !base.atual.veredito ? [base.atual, ...base.historico].slice(0, LIMITE_MESA.historico) : base.historico;
  const atual: Debate = mesma ?? { chave: e.chave, afirmacao: e.afirmacao, votos: {}, veredito: null };
  if (e.tipo === "voto") return { ...base, fase: "debatendo", historico, atual: { ...atual, votos: { ...atual.votos, [e.voto.papel]: e.voto }, veredito: null }, falou: e.voto.papel };
  const fechado: Debate = { ...atual, veredito: e.veredito, ...(e.pendencia ? { pendencia: e.pendencia } : {}) };
  const jaContada = historico.some((d) => d.chave === e.chave && d.veredito);
  return { ...base, fase: "veredito", atual: fechado, falou: null, fechadas: jaContada ? base.fechadas : base.fechadas + 1,
    historico: [fechado, ...historico.filter((d) => d.chave !== e.chave)].slice(0, LIMITE_MESA.historico) };
}

/** uma frase curta do que a mesa está fazendo (o letreiro em 3D e o leitor de tela) */
export function fraseDaMesa(m: EstadoMesa): string {
  if (m.fase === "vazia") return "A mesa está livre.";
  if (m.fase === "fim") { const r = m.resumo; return r ? `Rodada encerrada: ${r.comprovado} comprovadas, ${r.corrigido} corrigidas, ${r.suposicao} suposições, ${r.em_revisao} em revisão.` : "Rodada encerrada."; }
  const n = m.total ? ` (${Math.min(m.fechadas + (m.fase === "debatendo" ? 1 : 0), m.total)} de ${m.total})` : "";
  if (m.fase === "veredito" && m.atual?.veredito) return `Veredito${n}: ${ROTULO_VEREDITO[m.atual.veredito]}.`;
  return `Em debate${n}.`;
}

/** o MODO DEMONSTRAÇÃO: um debate de exemplo, com o tempo de cada fala (ms desde o passo anterior). O assunto é neutro
 *  e as falas são curtas; a tela marca "Demonstração" o tempo todo — isto não é sobre um estudo da pessoa. */
export function roteiroDemo(): { espera: number; evento: EventoVerificacao }[] {
  const noId = "demonstracao";
  const v = (chave: string, afirmacao: string, papel: PapelMembro, voto: ValorVoto, porque: string): EventoVerificacao =>
    ({ tipo: "voto", noId, chave, afirmacao, voto: { membro: papel === "verificador" ? "aura" : papel === "especialista" ? "mentor" : "critico", papel, voto, porque } });
  const A = "A fotossíntese transforma luz, água e gás carbônico em açúcar e oxigênio.";
  const B = "As plantas só respiram à noite.";
  const C = "Toda a massa de uma árvore vem do solo.";
  return [
    { espera: 600, evento: { tipo: "inicio", noId, afirmacoes: 3 } },
    { espera: 1400, evento: v("a", A, "verificador", "verdadeira", "Bate com os livros de biologia básica: é a equação geral do processo.") },
    { espera: 2200, evento: v("a", A, "especialista", "verdadeira", "Está certa para este nível. Depois vale separar a fase clara da escura.") },
    { espera: 2200, evento: v("a", A, "refutador", "verdadeira", "Tentei um contraexemplo e não achei. Passa.") },
    { espera: 1600, evento: { tipo: "veredito", noId, chave: "a", afirmacao: A, veredito: "comprovado" } },
    { espera: 2600, evento: v("b", B, "verificador", "falsa", "As fontes dizem que a respiração acontece o tempo todo.") },
    { espera: 2200, evento: v("b", B, "especialista", "falsa", "Erro comum: de dia a fotossíntese só esconde a respiração.") },
    { espera: 2200, evento: v("b", B, "refutador", "falsa", "Concordo: basta medir o gás carbônico de uma folha no escuro e no claro.") },
    { espera: 1600, evento: { tipo: "veredito", noId, chave: "b", afirmacao: B, veredito: "corrigido", pendencia: "correcao" } },
    { espera: 2600, evento: v("c", C, "verificador", "incerta", "Achei fontes dizendo que a maior parte vem do ar, mas não o número.") },
    { espera: 2200, evento: v("c", C, "especialista", "falsa", "O carbono vem do gás carbônico do ar. O solo dá água e sais.") },
    { espera: 2200, evento: v("c", C, "refutador", "incerta", "Falta uma fonte com a medida. Sem ela, eu não fecho.") },
    { espera: 1600, evento: { tipo: "veredito", noId, chave: "c", afirmacao: C, veredito: "em_revisao", pendencia: "busca" } },
    { espera: 2400, evento: { tipo: "fim", noId, resumo: { comprovado: 1, corrigido: 1, suposicao: 0, em_revisao: 1 }, chamadas: 9 } },
  ];
}
