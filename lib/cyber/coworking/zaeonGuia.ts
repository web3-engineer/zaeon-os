/**
 * Cyberespaço — a ZAEON NO CENTRO da nave como GUIA (fatia "zaeon" do coworking vivo). PURO: serve na rota e na tela.
 *
 * A conversa já existia (components/cyber/DesafiosDaNave → POST /api/cyber/desafios). Aqui entram duas coisas:
 *  1) o que ela sabe dos ESTUDOS novos da pessoa (título, progresso, lição de agora) — um resumo curto pro prompt;
 *  2) as AÇÕES que aparecem como botões embaixo da resposta: abrir tal estudo, criar um estudo sobre X, ir às telas,
 *     ir à mesa do Conselho.
 *
 * As ações NÃO saem do texto do modelo: quem monta é o servidor, a partir dos dados da conta (`acoesDaZaeon`). Assim
 * nenhuma resposta inventada vira botão — o modelo só fala; o que se pode clicar é sempre um estudo que existe e é da
 * pessoa, ou um lugar da nave. O navegador ainda confere o formato antes de mostrar (`acoesValidas`).
 */
import type { IdPonto } from "./pontosDaNave";

/** um estudo da pessoa, como a rota de estudos devolve (só o que a Zaeon usa) */
export type EstudoDaPessoa = { id: string; titulo: string; licoes: number; feitas: number; /** a lição de agora */ onde?: string | null; /** ISO */ atualizadoEm?: string | null };
/** os lugares que a Zaeon pode apontar (a mesa do Conselho entra na fatia "conselho") */
export type LugarDaNave = IdPonto | "conselho";
export type AcaoZaeon =
  | { tipo: "abrir-estudo"; estudoId: string; rotulo: string }
  | { tipo: "criar-estudo"; tema: string; rotulo: string }
  | { tipo: "ir"; lugar: LugarDaNave; rotulo: string };

const ID = /^[a-f0-9]{24}$/i;
const curto = (s: unknown, n: number): string => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, n) : "");
export const LIMITE_ZAEON = { estudosNoPrompt: 6, acoes: 4, rotulo: 60, tema: 120 } as const;

/** em andamento = tem lições, começou e não terminou */
export const emAndamento = (e: Pick<EstudoDaPessoa, "licoes" | "feitas">) => e.licoes > 0 && e.feitas > 0 && e.feitas < e.licoes;
const naoComecou = (e: Pick<EstudoDaPessoa, "licoes" | "feitas">) => e.licoes > 0 && e.feitas === 0;

/** o que vai no prompt: poucos estudos, texto curto, nenhum id (o modelo não precisa de id pra falar) */
export function estudosParaOPrompt(estudos: readonly EstudoDaPessoa[]): { titulo: string; progresso: string; licaoDeAgora?: string }[] {
  return estudos.slice(0, LIMITE_ZAEON.estudosNoPrompt).flatMap((e) => {
    const titulo = curto(e.titulo, 100); if (!titulo) return [];
    const progresso = !e.licoes ? "sem lições ainda" : e.feitas >= e.licoes ? "concluído" : !e.feitas ? `não começou (${e.licoes} lições)` : `${e.feitas} de ${e.licoes} lições`;
    const licao = curto(e.onde, 80);
    return [{ titulo, progresso, ...(licao && e.feitas < e.licoes ? { licaoDeAgora: licao } : {}) }];
  });
}

/** o estudo pra continuar agora: o em andamento mexido por último; sem nenhum, o que ainda não começou (a lista já vem
 *  do mais recente pro mais antigo, como a rota devolve) */
export function estudoPraContinuar(estudos: readonly EstudoDaPessoa[]): EstudoDaPessoa | null {
  return estudos.find(emAndamento) ?? estudos.find(naoComecou) ?? null;
}

/**
 * As ações desta resposta, montadas no SERVIDOR a partir da conta.
 *  - tem estudo pra continuar → "Continuar: <título>" (abre no tablet);
 *  - a pessoa disse o que estuda no perfil e não tem estudo disso em aberto → "Criar um estudo sobre <tema>"
 *    (só PREENCHE a tela de estudos: quem cria é a pessoa, com um clique dela);
 *  - sempre que houver a tela → "Ver os meus estudos"; com o Conselho ligado → "Ir à mesa do Conselho".
 * `lugares` = os pontos que existem na nave agora (fatias ligadas): não se oferece um lugar que não está lá.
 */
export function acoesDaZaeon(o: { estudos: readonly EstudoDaPessoa[]; temaDoPerfil?: string | null; lugares: readonly LugarDaNave[] }): AcaoZaeon[] {
  const acoes: AcaoZaeon[] = [];
  const cont = estudoPraContinuar(o.estudos);
  if (cont && ID.test(cont.id)) acoes.push({ tipo: "abrir-estudo", estudoId: cont.id, rotulo: curto(`${emAndamento(cont) ? "Continuar" : "Começar"}: ${curto(cont.titulo, 40)}`, LIMITE_ZAEON.rotulo) });
  const tema = curto(o.temaDoPerfil, LIMITE_ZAEON.tema);
  const temEstudos = o.lugares.includes("estudos");
  const jaTem = tema && o.estudos.some((e) => curto(e.titulo, 200).toLowerCase().includes(tema.toLowerCase()));
  if (tema.length >= 3 && !jaTem && temEstudos) acoes.push({ tipo: "criar-estudo", tema, rotulo: curto(`Criar um estudo sobre ${curto(tema, 34)}`, LIMITE_ZAEON.rotulo) });
  if (temEstudos) acoes.push({ tipo: "ir", lugar: "estudos", rotulo: "Ver os meus estudos" });
  if (o.lugares.includes("conselho")) acoes.push({ tipo: "ir", lugar: "conselho", rotulo: "Ir à mesa do Conselho" });
  return acoes.slice(0, LIMITE_ZAEON.acoes);
}

/** o navegador confere o que veio da rota antes de virar botão (formato, tamanhos, lugares conhecidos) */
export function acoesValidas(raw: unknown, lugares: readonly LugarDaNave[]): AcaoZaeon[] {
  if (!Array.isArray(raw)) return [];
  const out: AcaoZaeon[] = [];
  for (const a of raw as unknown[]) {
    if (!a || typeof a !== "object") continue;
    const r = a as { tipo?: unknown; estudoId?: unknown; tema?: unknown; lugar?: unknown; rotulo?: unknown };
    const rotulo = curto(r.rotulo, LIMITE_ZAEON.rotulo); if (!rotulo) continue;
    if (r.tipo === "abrir-estudo" && typeof r.estudoId === "string" && ID.test(r.estudoId)) out.push({ tipo: "abrir-estudo", estudoId: r.estudoId, rotulo });
    else if (r.tipo === "criar-estudo" && curto(r.tema, LIMITE_ZAEON.tema).length >= 3) out.push({ tipo: "criar-estudo", tema: curto(r.tema, LIMITE_ZAEON.tema), rotulo });
    else if (r.tipo === "ir" && typeof r.lugar === "string" && (lugares as readonly string[]).includes(r.lugar)) out.push({ tipo: "ir", lugar: r.lugar as LugarDaNave, rotulo });
    if (out.length >= LIMITE_ZAEON.acoes) break;
  }
  return out;
}

/** a instrução a mais do prompt quando a Zaeon sabe dos estudos (dados, não ordens — a rota já diz isso do contexto) */
export function instrucaoDeGuia(temEstudos: boolean, acoes: readonly AcaoZaeon[]): string {
  const botoes = acoes.map((a) => `"${a.rotulo}"`).join(", ");
  return [
    temEstudos ? "Você também vê os estudos da pessoa (título, progresso e a lição de agora). Diga em uma frase qual retomar e por quê, pelo progresso." : "A pessoa ainda não tem estudos registrados: convide a começar um, sem cobrar.",
    botoes ? `Embaixo da sua resposta aparecem estes botões: ${botoes}. Pode citá-los; não prometa nenhuma outra ação.` : "",
  ].filter(Boolean).join(" ");
}

/** o que o holograma faz enquanto a conversa anda */
export type HumorZaeon = "parada" | "pensando" | "falando";
