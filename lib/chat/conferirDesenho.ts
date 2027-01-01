/**
 * CONFERIR O DESENHO (PURO): olha um fluxograma depois de pronto e aponta o que costuma atrapalhar a leitura: caixa
 * solta, seta repetida, seta de uma caixa para ela mesma, texto comprido demais numa caixa e caixas demais num desenho só.
 * São regras fixas sobre o código do diagrama (lib/chat/diagramaDrawio), sem modelo: não é o agente olhando a imagem,
 * e não julga se o desenho está certo quanto ao assunto. Só vale para fluxogramas.
 */
import { lerFluxograma } from "./diagramaDrawio";

export type Ponto = { tipo: "solta" | "repetida" | "em-si" | "texto-longo" | "lotado"; texto: string };
export const MAX_CAIXAS_LEGIVEIS = 18, MAX_TEXTO_DA_CAIXA = 60, MAX_PONTOS = 8, MAX_PEDIDO_DE_CONSERTO = 900;

const nome = (t: string) => { const s = t.replace(/\s+/g, " ").trim(); return s.length > 40 ? `${s.slice(0, 39)}…` : s; };

/** os pontos a olhar, do mais grave para o mais leve; lista vazia quando não é fluxograma ou não há nada a apontar */
export function conferirDesenho(codigo: string): Ponto[] {
  const f = lerFluxograma(codigo);
  if ("erro" in f) return [];
  const pontos: Ponto[] = [], rotulo = new Map(f.nos.map((n) => [n.id, nome(n.texto)] as const)), r = (id: string) => rotulo.get(id) ?? id;
  const ligados = new Set<string>(); for (const a of f.arestas) { ligados.add(a.de); ligados.add(a.para); }
  if (f.nos.length > 1) for (const n of f.nos) if (!ligados.has(n.id)) pontos.push({ tipo: "solta", texto: `A caixa “${r(n.id)}” não se liga a nenhuma outra.` });
  const vistas = new Set<string>(), ditas = new Set<string>();
  for (const a of f.arestas) {
    if (a.de === a.para) { const k = `si|${a.de}`; if (!ditas.has(k)) { ditas.add(k); pontos.push({ tipo: "em-si", texto: `A caixa “${r(a.de)}” tem uma seta para ela mesma.` }); } continue; }
    const k = `${a.de}|${a.para}|${a.rotulo}`;
    if (vistas.has(k) && !ditas.has(k)) { ditas.add(k); pontos.push({ tipo: "repetida", texto: `A seta de “${r(a.de)}” para “${r(a.para)}” aparece mais de uma vez.` }); }
    vistas.add(k);
  }
  for (const n of f.nos) if (n.texto.replace(/\s+/g, " ").trim().length > MAX_TEXTO_DA_CAIXA) pontos.push({ tipo: "texto-longo", texto: `O texto da caixa “${r(n.id)}” é comprido (mais de ${MAX_TEXTO_DA_CAIXA} letras).` });
  if (f.nos.length > MAX_CAIXAS_LEGIVEIS) pontos.push({ tipo: "lotado", texto: `São ${f.nos.length} caixas num desenho só; acima de ${MAX_CAIXAS_LEGIVEIS} fica difícil de ler.` });
  return pontos.slice(0, MAX_PONTOS);
}

/** o pedido que vai para a caixa de mensagem: a pessoa lê, ajusta e manda; nada é enviado sozinho */
export function pedidoDeConserto(titulo: string, pontos: readonly Ponto[]): string {
  if (!pontos.length) return "";
  const qual = titulo.trim() ? `o diagrama “${titulo.trim().slice(0, 80)}”` : "o último diagrama";
  return `Refaça ${qual} corrigindo estes pontos, sem mudar o resto:\n${pontos.map((p) => `- ${p.texto}`).join("\n")}`.slice(0, MAX_PEDIDO_DE_CONSERTO);
}
