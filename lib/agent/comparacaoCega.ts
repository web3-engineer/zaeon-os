/**
 * COMPARAR DUAS RESPOSTAS ÀS CEGAS (PURO): a mesma pergunta ou lição respondida por dois modelos; as duas respostas
 * aparecem como "Resposta 1" e "Resposta 2", em ordem sorteada e sem o nome de quem escreveu; a pessoa vota por
 * critério e só depois o nome aparece. Rodadas se somam num placar. Aqui nenhum modelo é chamado: as respostas são
 * coladas. Poucas rodadas não provam que um modelo é melhor, e o placar diz isso.
 */
export const CRITERIOS = ["correcao", "clareza", "completude", "fontes", "geral"] as const;
export type Criterio = (typeof CRITERIOS)[number];
export const NOME_DO_CRITERIO: Record<Criterio, string> = { correcao: "Está certa", clareza: "Está clara", completude: "Cobre o que foi pedido", fontes: "Mostra de onde tirou", geral: "No conjunto" };
export type Voto = 1 | 2 | "empate";
export type Votos = Partial<Record<Criterio, Voto>>;
/** qual lado (a ou b) aparece como Resposta 1 */
export type Ordem = "ab" | "ba";
export type Rodada = { pergunta: string; ordem: Ordem; votos: Votos };
export type Placar = { a: number; b: number; empates: number; vencedor: "a" | "b" | "empate"; porCriterio: { criterio: Criterio; de: "a" | "b" | "empate" }[] };

/** sorteio que dá para repetir: o mesmo número dá a mesma ordem */
export const sortear = (semente: number): Ordem => { let x = (Math.floor(Math.abs(Number(semente)) || 0) ^ 0x9e3779b9) >>> 0; x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0; x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0; return ((x ^ (x >>> 16)) & 1) === 0 ? "ab" : "ba"; };
export const ladoDe = (voto: Voto, ordem: Ordem): "a" | "b" | "empate" => (voto === "empate" ? "empate" : (voto === 1) === (ordem === "ab") ? "a" : "b");
export const limpo = (v: unknown, max = 20_000): string => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ").trim().slice(0, max) : "");
/** o nome do modelo não pode aparecer dentro da resposta, senão a revisão deixa de ser cega */
export function vazamentos(nomeA: string, nomeB: string, respA: string, respB: string): string[] {
  const out: string[] = [], tem = (texto: string, nome: string) => nome.trim().length >= 3 && texto.toLowerCase().includes(nome.trim().toLowerCase());
  for (const [nome, qual] of [[nomeA, "primeiro"], [nomeB, "segundo"]] as const) if (tem(respA, nome) || tem(respB, nome)) out.push(`O nome do ${qual} modelo (${nome.trim()}) aparece dentro de uma das respostas: tire antes de revisar.`);
  if (respA.trim() && respA.trim() === respB.trim()) out.push("As duas respostas são iguais: não há o que comparar.");
  const la = respA.trim().length, lb = respB.trim().length; if (la && lb && Math.max(la, lb) / Math.min(la, lb) >= 3) out.push("Uma resposta é pelo menos três vezes maior que a outra: o tamanho pode entregar quem escreveu.");
  return out;
}
export const pronta = (v: Votos): boolean => CRITERIOS.every((c) => v[c] === 1 || v[c] === 2 || v[c] === "empate");
export function placarDaRodada(r: Rodada): Placar {
  const porCriterio = CRITERIOS.filter((c) => r.votos[c] !== undefined).map((criterio) => ({ criterio, de: ladoDe(r.votos[criterio] as Voto, r.ordem) }));
  const partes = porCriterio.filter((p) => p.criterio !== "geral"), a = partes.filter((p) => p.de === "a").length, b = partes.filter((p) => p.de === "b").length, geral = porCriterio.find((p) => p.criterio === "geral")?.de;
  return { a, b, empates: partes.length - a - b, vencedor: geral && geral !== "empate" ? geral : a > b ? "a" : b > a ? "b" : "empate", porCriterio };
}
export function somarRodadas(rs: readonly Rodada[]): { a: number; b: number; empates: number; rodadas: number } {
  let a = 0, b = 0, empates = 0; for (const r of rs) { const v = placarDaRodada(r).vencedor; if (v === "a") a++; else if (v === "b") b++; else empates++; }
  return { a, b, empates, rodadas: rs.length };
}
export function fraseDaRodada(p: Placar, nomeA: string, nomeB: string): string {
  const n = (l: "a" | "b") => (l === "a" ? nomeA.trim() || "primeiro modelo" : nomeB.trim() || "segundo modelo");
  if (p.vencedor === "empate") return `Empate entre ${n("a")} e ${n("b")}: ${p.a} a ${p.b} nos critérios${p.empates ? `, ${p.empates} ${p.empates === 1 ? "empatado" : "empatados"}` : ""}.`;
  const outro = p.vencedor === "a" ? "b" : "a", pv = p.vencedor === "a" ? p.a : p.b, po = p.vencedor === "a" ? p.b : p.a;
  return `Você preferiu a resposta de ${n(p.vencedor)}: ${pv} a ${po} nos critérios contra ${n(outro)}${pv < po ? ", mas no conjunto ficou com ela" : ""}.`;
}
export function fraseDoPlacar(rs: readonly Rodada[], nomeA: string, nomeB: string): string {
  const s = somarRodadas(rs), a = nomeA.trim() || "primeiro modelo", b = nomeB.trim() || "segundo modelo";
  if (!s.rodadas) return "Nenhuma rodada guardada ainda.";
  const base = `${s.rodadas} ${s.rodadas === 1 ? "rodada" : "rodadas"}: ${a} ${s.a}, ${b} ${s.b}${s.empates ? `, ${s.empates} ${s.empates === 1 ? "empate" : "empates"}` : ""}.`;
  return s.rodadas < 10 ? `${base} Com menos de dez rodadas isto é só uma impressão, não uma medida.` : `${base} Vale para as perguntas que você testou e para o seu gosto; não é uma medida geral dos modelos.`;
}
export function ataDaComparacao(rs: readonly Rodada[], nomeA: string, nomeB: string): string {
  const a = nomeA.trim() || "primeiro modelo", b = nomeB.trim() || "segundo modelo", n = (l: "a" | "b" | "empate") => (l === "a" ? a : l === "b" ? b : "empate");
  return [`# Comparação às cegas: ${a} e ${b}`, "", fraseDoPlacar(rs, nomeA, nomeB), "", ...rs.flatMap((r, i) => { const p = placarDaRodada(r); return [`## Rodada ${i + 1}`, "", `Pergunta: ${r.pergunta.replace(/\s+/g, " ").slice(0, 300) || "(sem pergunta anotada)"}`, "", `Ordem na tela: Resposta 1 era de ${r.ordem === "ab" ? a : b}.`, "", ...p.porCriterio.map((c) => `- ${NOME_DO_CRITERIO[c.criterio]}: ${n(c.de)}`), "", `Preferida: ${n(p.vencedor)}.`, ""]; })].join("\n").trimEnd() + "\n";
}
