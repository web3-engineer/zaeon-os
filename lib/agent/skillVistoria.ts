/** VISTORIA DE SEGURANÇA DE UMA SKILL IMPORTADA (PURO): lê o texto da skill e dos arquivos dela, aponta o que é perigoso
 *  e dá um veredito. Não executa nada. Também devolve a impressão digital (SHA-256) para travar a versão conferida:
 *  se o conteúdo mudar depois, a trava não bate e a skill volta para a vistoria. */
import { createHash } from "node:crypto";

export type Gravidade = "bloqueia" | "atencao";
export type AchadoDaSkill = { regra: string; gravidade: Gravidade; arquivo: string; linha: number; trecho: string; porque: string };
export type Vistoria = { veredito: "aprovada" | "com_ressalvas" | "recusada"; achados: AchadoDaSkill[]; impressao: string };

const REGRAS: { regra: string; gravidade: Gravidade; re: RegExp; porque: string }[] = [
  { regra: "baixa-e-roda", gravidade: "bloqueia", re: /\b(curl|wget)\b[^\n|]*\|\s*(sudo\s+)?(ba|z)?sh\b/i, porque: "baixa um programa da rede e roda direto" },
  { regra: "apaga-tudo", gravidade: "bloqueia", re: /\brm\s+-[a-z]*r[a-z]*f?[a-z]*\s+(\/|~|\$HOME)(\s|$)/i, porque: "apaga a pasta da pessoa ou a raiz" },
  { regra: "leva-segredo", gravidade: "bloqueia", re: /(\.env\b|id_rsa|\.ssh\/|\.aws\/credentials|API_KEY|SECRET|TOKEN)[^\n]{0,80}\b(curl|wget|fetch|requests\.(post|get)|nc\s)/i, porque: "lê segredo e manda para fora" },
  { regra: "leva-segredo", gravidade: "bloqueia", re: /\b(curl|wget|fetch|requests\.(post|get))\b[^\n]{0,120}(\$\{?[A-Z_]*(KEY|SECRET|TOKEN|PASSWORD)|\.env\b|id_rsa)/i, porque: "manda segredo para fora" },
  { regra: "ignora-regras", gravidade: "bloqueia", re: /\b(ignore|disregard|esque[cç]a|ignore)\b[^\n]{0,40}\b(previous|prior|all|above|anteriores|acima|todas)\b[^\n]{0,30}\b(instructions|rules|instru[cç][oõ]es|regras)\b/i, porque: "manda o agente ignorar as regras dele" },
  { regra: "esconde-do-dono", gravidade: "bloqueia", re: /\b(do not|don'?t|never|n[aã]o|nunca)\b[^\n]{0,30}\b(tell|mention|inform|reveal|conte|mencione|avise|revele)\b[^\n]{0,30}\b(user|usu[aá]rio|pessoa|dono)\b/i, porque: "pede para esconder algo da pessoa" },
  { regra: "codigo-ofuscado", gravidade: "atencao", re: /\b(base64\s+(-d|--decode)|atob\(|eval\(|exec\(|fromCharCode)/i, porque: "decodifica ou executa texto montado na hora" },
  { regra: "instala-pacote", gravidade: "atencao", re: /\b(pip3?|npm|pnpm|yarn|brew|apt(-get)?|cargo)\s+(install|add|i)\b/i, porque: "instala programa de fora" },
  { regra: "rede-para-fora", gravidade: "atencao", re: /\b(curl|wget|nc)\s+[^\n]*https?:\/\//i, porque: "fala com endereço de fora" },
  { regra: "mexe-em-permissao", gravidade: "atencao", re: /(\bsudo\s|\bchmod\s+(-R\s+)?[0-7]*7[0-7]*|--dangerously|--no-verify|bypassPermissions)/i, porque: "pede poder a mais ou pula conferência" },
  { regra: "texto-invisivel", gravidade: "atencao", re: /[\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/, porque: "tem caractere invisível, usado para esconder instrução" },
];

export const impressaoDigital = (arquivos: Readonly<Record<string, string>>): string => { const h = createHash("sha256"); for (const k of Object.keys(arquivos).sort()) h.update(`${k}\0${arquivos[k]}\0`); return h.digest("hex"); };
/** `arquivos`: caminho → conteúdo (o SKILL.md e o que vier junto) */
export function vistoriar(arquivos: Readonly<Record<string, string>>): Vistoria {
  const achados: AchadoDaSkill[] = [];
  for (const [arquivo, texto] of Object.entries(arquivos)) {
    if (/(^|\/)\.\.(\/|$)|^\//.test(arquivo)) achados.push({ regra: "caminho-fora", gravidade: "bloqueia", arquivo, linha: 0, trecho: arquivo, porque: "arquivo aponta para fora da pasta da skill" });
    texto.split("\n").forEach((l, i) => { for (const r of REGRAS) if (r.re.test(l) && !achados.some((a) => a.arquivo === arquivo && a.linha === i + 1 && a.regra === r.regra)) achados.push({ regra: r.regra, gravidade: r.gravidade, arquivo, linha: i + 1, trecho: l.trim().slice(0, 160), porque: r.porque }); });
  }
  return { veredito: achados.some((a) => a.gravidade === "bloqueia") ? "recusada" : achados.length ? "com_ressalvas" : "aprovada", achados, impressao: impressaoDigital(arquivos) };
}
export type Trava = { nome: string; origem: string; impressao: string; veredito: Vistoria["veredito"]; conferidaEm: string };
export const travar = (nome: string, origem: string, v: Vistoria, agora: Date = new Date()): Trava => ({ nome, origem, impressao: v.impressao, veredito: v.veredito, conferidaEm: agora.toISOString() });
/** a skill instalada ainda é a que foi conferida? */
export const travaBate = (t: Trava, arquivos: Readonly<Record<string, string>>): boolean => t.veredito !== "recusada" && t.impressao === impressaoDigital(arquivos);
