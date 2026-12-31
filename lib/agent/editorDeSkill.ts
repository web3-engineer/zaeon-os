/**
 * EDITOR DE HABILIDADE (PURO): monta um SKILL.md a partir de campos simples e confere o resultado com o que a casa já
 * usa para carregar habilidades: o leitor do formato (lib/agent/skills, modo estrito) e a vistoria de segurança
 * (lib/agent/skillRegras). Acrescenta só conselhos de escrita: a descrição diz quando usar? há passos? Não instala nada:
 * o arquivo sai para a pessoa pôr na pasta de habilidades.
 */
import { MAX_DESC, MAX_NAME, validateSkill } from "./skills";
import { achadosDaSkill, type AchadoDaSkill } from "./skillRegras";

export type CamposDaSkill = { nome: string; descricao: string; quando: string; passos: string; cuidados: string };
export const CAMPOS_VAZIOS: CamposDaSkill = { nome: "", descricao: "", quando: "", passos: "", cuidados: "" };
/** "Resumir Artigo Científico!" → "resumir-artigo-cientifico" */
export const nomeDeSkill = (t: string): string => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, MAX_NAME).replace(/-+$/, "");
const limpo = (t: string) => String(t ?? "").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").replace(/\r\n?/g, "\n").trim();
const umaLinha = (t: string) => limpo(t).replace(/\s+/g, " ");
/** os passos, um por linha, viram lista numerada; o que já vem numerado ou marcado perde a marca */
const emLista = (t: string, numerada: boolean) => limpo(t).split("\n").map((l) => l.replace(/^\s*(?:[-*+•]|\d+[.)])\s+/, "").trim()).filter(Boolean).map((l, i) => `${numerada ? `${i + 1}.` : "-"} ${l}`).join("\n");

export function montarSkillMd(c: CamposDaSkill): string {
  const nome = nomeDeSkill(c.nome), desc = [umaLinha(c.descricao), umaLinha(c.quando) ? `Use quando ${umaLinha(c.quando).replace(/^use quando\s+/i, "").replace(/\.$/, "")}.` : ""].filter(Boolean).join(" ").slice(0, MAX_DESC);
  const titulo = umaLinha(c.nome) || nome, passos = emLista(c.passos, true), cuidados = emLista(c.cuidados, false);
  return [`---`, `name: ${nome}`, ...(desc ? ["description: >-", `  ${desc}`] : ["description:"]), `---`, "", `# ${titulo.replace(/^#+\s*/, "")}`, "", ...(umaLinha(c.quando) ? ["## Quando usar", "", limpo(c.quando), ""] : []), ...(passos ? ["## Passos", "", passos, ""] : []), ...(cuidados ? ["## Cuidados", "", cuidados, ""] : [])].join("\n");
}

/** as mensagens do leitor, em palavras de quem está escrevendo a habilidade */
const EM_PALAVRAS: [RegExp, string][] = [
  [/frontmatter/i, "O arquivo não começa com o cabeçalho entre linhas de três traços (---)."],
  [/'name' ausente/, "Falta o nome da habilidade."],
  [/'name' excede/, `O nome passa de ${MAX_NAME} letras.`],
  [/'name' inválido/, "O nome só pode ter letras minúsculas sem acento, números e hífens."],
  [/'description' vazio/, "Falta a descrição."],
  [/path traversal/, "O texto aponta para fora da pasta da habilidade (../ ou caminho absoluto); isso é recusado."],
  [/'description' >/, `A descrição passa de ${MAX_DESC} letras.`],
  [/corpo do SKILL\.md muito grande/, "O corpo está grande demais."],
];
const dizer = (m: string) => EM_PALAVRAS.find(([re]) => re.test(m))?.[1] ?? m;
export type ConferenciaDaSkill = { erros: string[]; conselhos: string[]; seguranca: AchadoDaSkill[]; pronta: boolean };
export function conferirSkill(md: string): ConferenciaDaSkill {
  const v = validateSkill(md, { mode: "strict" }), seguranca = achadosDaSkill({ "SKILL.md": md }), conselhos: string[] = [], erros = [...v.errors, ...v.warnings].map(dizer);
  const desc = v.skill?.description ?? "", corpo = md.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---\r?\n?/, "");
  if (v.ok) {
    if (desc.length < 40) conselhos.push("A descrição é curta. É por ela que o agente decide usar a habilidade: diga o que ela faz e em que situação.");
    else if (!/\b(use quando|usar quando|quando|use when|when|sempre que|ao )\b/i.test(desc)) conselhos.push("A descrição não diz quando usar. Acrescente a situação que deve acionar a habilidade.");
    if (!/^\s*(\d+[.)]|[-*+])\s+\S/m.test(corpo)) conselhos.push("O corpo não tem passos em lista. Um agente segue melhor instruções numeradas.");
    if (corpo.trim().length < 80) conselhos.push("O corpo é muito curto para orientar o trabalho.");
  }
  return { erros, conselhos, seguranca, pronta: v.ok && !seguranca.some((a) => a.gravidade === "bloqueia") };
}
