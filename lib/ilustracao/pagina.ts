/**
 * lib/ilustracao/pagina — a página montada pela skill (1,6 a 1,8 MB) em duas partes: o MOTOR, igual em todas as páginas
 * do mesmo idioma (1,6 MB, guardado uma vez), e a FOLHA do desenho (título, cabeçalho e os dados: 30 a 190 KB).
 * `juntar` refaz a página e põe a ponte. PURO.
 */
import { CSS_PALCO, CSS_ROTULOS, OLHO, PONTE } from "./ponte";
import type { Folha } from "./tipos";

const DADOS = /(<script[^>]*id="illustrate-data"[^>]*>)([\s\S]*?)(<\/script>)/;
const TITULO = /<title>([\s\S]*?)<\/title>/;
// do desenho até o fim da introdução: o rótulo do desenho, o título e o texto de abertura
const CABECA = /<canvas id="gl"[\s\S]*?<p id="intro"[^>]*>[\s\S]*?<\/p>/;
const M_TITULO = "<!--Z:TITULO-->", M_CABECA = "<!--Z:CABECA-->", M_DADOS = "/*Z:DADOS*/";

export function separar(html: string): { motor: string; folha: Folha } | null {
  const d = DADOS.exec(html), t = TITULO.exec(html), c = CABECA.exec(html);
  if (!d || !t || !c || [M_TITULO, M_CABECA, M_DADOS].some((m) => html.includes(m))) return null;
  // um de cada vez, com função: o conteúdo pode ter "$&" e afins
  const motor = html.replace(DADOS, (_, a: string, __: string, z: string) => `${a}${M_DADOS}${z}`).replace(TITULO, () => `<title>${M_TITULO}</title>`).replace(CABECA, () => M_CABECA);
  return { motor, folha: { titulo: t[1]!, cabeca: c[0], dados: d[2]! } };
}

/** a página pronta para o iframe isolado; `palco` = só o desenho */
export function juntar(motor: string, folha: Folha, o: { palco?: boolean } = {}): string | null {
  if (![M_TITULO, M_CABECA, M_DADOS].every((m) => motor.includes(m)) || !/<head[^>]*>/.test(motor) || !motor.includes("</body>")) return null;
  // a folha não fecha o elemento dos dados nem abre script fora dele
  if (/<\/script/i.test(folha.dados) || /<script/i.test(folha.cabeca) || /[<>]/.test(folha.titulo)) return null;
  const pagina = motor.replace(M_DADOS, () => folha.dados).replace(M_TITULO, () => folha.titulo).replace(M_CABECA, () => folha.cabeca);
  return pagina.replace(/<head[^>]*>/, (h) => `${h}${OLHO}${CSS_ROTULOS}${o.palco ? CSS_PALCO : ""}`).replace("</body>", () => `${PONTE}</body>`);
}

/** as peças e o que está escrito no desenho, lidos dos dados da folha */
export function lerFolha(folha: Folha): { pecas: { id: string; nome: string }[]; escrito: string; passos: string[][] } | null {
  try {
    const d = JSON.parse(folha.dados) as { parts?: { id?: unknown; name?: unknown }[]; labels?: { text?: unknown; name?: unknown }[]; names?: { text?: unknown; name?: unknown }[]; steps?: { name?: unknown; caption?: unknown; zone?: unknown }[] };
    const s = (x: unknown) => (typeof x === "string" ? x : "");
    const pecas = (d.parts ?? []).map((p) => ({ id: s(p.id), nome: s(p.name) })).filter((p) => p.id);
    const escrito = [...pecas.map((p) => p.nome), ...[...(d.labels ?? []), ...(d.names ?? [])].flatMap((l) => [s(l.text), s(l.name)]), ...(d.steps ?? []).flatMap((x) => [s(x.name), s(x.caption)])].filter(Boolean).join(" ");
    return { pecas, escrito, passos: (d.steps ?? []).map((x) => (Array.isArray(x.zone) ? x.zone.filter((z): z is string => typeof z === "string") : [])) };
  } catch { return null; }
}
