/**
 * HISTÓRICO DOS AJUSTES DO CHAT, NESTE APARELHO (PURO): cada mudança nos ajustes vira uma versão com o antes e o depois,
 * dita em frases, e pode ser desfeita. Mudanças seguidas no mesmo campo, em menos de um minuto (digitar as instruções,
 * por exemplo), contam como uma só. Guarda as últimas MAX_VERSOES. Fica no navegador; nada é enviado.
 */
import { NOME_ALCANCE, NOME_AULA, NOME_ESFORCO, NOME_REGISTRO, PACOTES_DE_REGRAS, TODOS_OS_PACOTES, lerPreferencias, type Preferencias } from "@/lib/agent/preferenciasDoTurno";

export const CHAVE_AJUSTES = "zaeon:chat:ajustes", CHAVE_HISTORICO = "zaeon:chat:ajustes:historico";
export const MAX_VERSOES = 30, JANELA_MS = 60_000;
export type Versao = { quando: string; antes: Preferencias; depois: Preferencias };

const CAMPOS = ["esforco", "semPerguntas", "semInternet", "soConsulta", "registro", "aula", "alcance", "regras", "instrucoes", "meta"] as const;
const igual = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
export const camposMudados = (a: Preferencias, b: Preferencias): string[] => CAMPOS.filter((c) => !igual(c === "semPerguntas" || c === "semInternet" || c === "soConsulta" ? !!a[c] : a[c], c === "semPerguntas" || c === "semInternet" || c === "soConsulta" ? !!b[c] : b[c]));
const texto = (nome: string, a: string | undefined, b: string | undefined) => { const x = (a ?? "").trim().length, y = (b ?? "").trim().length; return !x ? `${nome}: escritas (${y} letras).` : !y ? `${nome}: apagadas.` : `${nome}: alteradas (de ${x} para ${y} letras).`; };

/** a mudança em frases que a pessoa entende */
export function diferencas(a: Preferencias, b: Preferencias): string[] {
  const s: string[] = [];
  if (a.esforco !== b.esforco) s.push(`Esforço: de ${NOME_ESFORCO[a.esforco]} para ${NOME_ESFORCO[b.esforco]}.`);
  if (!!a.semPerguntas !== !!b.semPerguntas) s.push(`"Não me faça perguntas de volta": ${b.semPerguntas ? "ligado" : "desligado"}.`);
  if (!!a.semInternet !== !!b.semInternet) s.push(`"Não buscar na internet": ${b.semInternet ? "ligado" : "desligado"}.`);
  if (!!a.soConsulta !== !!b.soConsulta) s.push(`"Só consultar": ${b.soConsulta ? "ligado" : "desligado"}.`);
  if ((a.registro ?? "livre") !== (b.registro ?? "livre")) s.push(`O que a resposta faz: de ${NOME_REGISTRO[a.registro ?? "livre"]} para ${NOME_REGISTRO[b.registro ?? "livre"]}.`);
  if ((a.aula ?? "livre") !== (b.aula ?? "livre")) s.push(`Estilo da aula: de ${NOME_AULA[a.aula ?? "livre"]} para ${NOME_AULA[b.aula ?? "livre"]}.`);
  if ((a.alcance ?? "livre") !== (b.alcance ?? "livre")) s.push(`Tamanho da pesquisa: de ${NOME_ALCANCE[a.alcance ?? "livre"]} para ${NOME_ALCANCE[b.alcance ?? "livre"]}.`);
  for (const k of TODOS_OS_PACOTES) { const x = !!a.regras?.includes(k), y = !!b.regras?.includes(k); if (x !== y) s.push(`Regra ${y ? "ligada" : "desligada"}: ${PACOTES_DE_REGRAS[k].nome}.`); }
  if ((a.instrucoes ?? "") !== (b.instrucoes ?? "")) s.push(texto("Suas instruções", a.instrucoes, b.instrucoes));
  if ((a.meta ?? "") !== (b.meta ?? "")) s.push(texto("O que a resposta precisa ter", a.meta, b.meta));
  return s;
}

/** o que está guardado nunca é confiado: só versões bem formadas passam, com os ajustes relidos */
export function lerHistorico(bruto: string | null | undefined): Versao[] {
  try { const j: unknown = JSON.parse(bruto ?? "null"); if (!Array.isArray(j)) return [];
    return j.filter((v): v is { quando: string; antes: unknown; depois: unknown } => !!v && typeof v === "object" && typeof (v as { quando?: unknown }).quando === "string" && !Number.isNaN(Date.parse((v as { quando: string }).quando))).map((v) => ({ quando: v.quando, antes: lerPreferencias(v.antes), depois: lerPreferencias(v.depois) })).filter((v) => camposMudados(v.antes, v.depois).length > 0).slice(0, MAX_VERSOES);
  } catch { return []; }
}

/** devolve o histórico novo, da mudança mais recente para a mais antiga */
export function registrar(hist: readonly Versao[], antes: Preferencias, depois: Preferencias, agora: Date = new Date()): Versao[] {
  const a = lerPreferencias(antes), d = lerPreferencias(depois), campos = camposMudados(a, d);
  if (!campos.length) return [...hist];
  const topo = hist[0];
  if (topo && agora.getTime() - Date.parse(topo.quando) < JANELA_MS && igual(topo.depois, a) && igual(camposMudados(topo.antes, topo.depois), campos)) {
    const junta = { quando: agora.toISOString(), antes: topo.antes, depois: d };
    return camposMudados(junta.antes, junta.depois).length ? [junta, ...hist.slice(1)] : hist.slice(1);
  }
  return [{ quando: agora.toISOString(), antes: a, depois: d }, ...hist].slice(0, MAX_VERSOES);
}

type Guarda = Pick<Storage, "getItem" | "setItem" | "removeItem">;
/** grava os ajustes novos e a versão; usado pelo chat a cada mudança e pela tela ao desfazer */
export function gravarAjustes(guarda: Guarda, depois: Preferencias, agora: Date = new Date()): Versao[] {
  let antes: Preferencias; try { antes = lerPreferencias(JSON.parse(guarda.getItem(CHAVE_AJUSTES) ?? "null")); } catch { antes = lerPreferencias(null); }
  const hist = registrar(lerHistorico(guarda.getItem(CHAVE_HISTORICO)), antes, depois, agora);
  guarda.setItem(CHAVE_AJUSTES, JSON.stringify(lerPreferencias(depois))); guarda.setItem(CHAVE_HISTORICO, JSON.stringify(hist));
  return hist;
}
