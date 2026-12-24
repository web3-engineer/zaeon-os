/**
 * lib/estudo/engrenagens.ts — as ENGRENAGENS DE CIRCUITO da árvore do estudo (estilo "B · Circuito", escolhido pelo
 * dono). PURO: o estado de cada engrenagem, a coluna da árvore minimizada e o contorno da engrenagem.
 *   feita = ciano, acesa e parada · agora = âmbar, a única que gira · depois = apagada, parada (fio pontilhado).
 * O progresso é o de QUEM ESTÁ OLHANDO (`estadoDa`, o mesmo das marcas de hoje).
 */
import type { NoEstudo } from "./tipos";

export type EstadoLicao = "feita" | "agora" | "depois";
export type NoTrilho = { id: string; numero: string; titulo: string; tipo: "modulo" | "licao" };

/** as lições de um nó em qualquer profundidade (uma lição dentro de pasta também conta), em ordem, com a posição de
 *  cada uma entre os irmãos dela — a mesma numeração da árvore aberta */
function licoesDe(no: NoEstudo): { no: NoEstudo; pos: number }[] {
  return no.filhos.flatMap((f, j) => (f.tipo === "licao" ? [{ no: f, pos: j }] : []).concat(licoesDe(f)));
}

/** a 1ª lição de um módulo (em qualquer profundidade) */
export function primeiraLicao(modulo: NoEstudo): string | undefined {
  return licoesDe(modulo)[0]?.no.id;
}

/** módulo: feita se todas as lições dele estão feitas; agora se tem a lição atual; senão depois */
export function estadoDoModulo(modulo: NoEstudo, estadoDa: (id: string) => EstadoLicao): EstadoLicao {
  const es = licoesDe(modulo).map(({ no }) => estadoDa(no.id));
  if (es.includes("agora")) return "agora";
  return es.length > 0 && es.every((e) => e === "feita") ? "feita" : "depois";
}

/** a árvore minimizada: só módulos e lições, em ordem, com a mesma numeração da árvore aberta */
export function trilhoMini(arvore: readonly NoEstudo[]): NoTrilho[] {
  const out: NoTrilho[] = [];
  arvore.forEach((m, i) => {
    if (m.tipo !== "modulo") return;
    out.push({ id: m.id, numero: `${i + 1}`, titulo: m.titulo, tipo: "modulo" });
    for (const { no: l, pos } of licoesDe(m)) out.push({ id: l.id, numero: `${i + 1}.${pos + 1}`, titulo: l.titulo, tipo: "licao" });
  });
  return out;
}

/**
 * o fio do tronco que SEGUE abaixo do irmão `i` (até os de baixo): aceso enquanto houver energia para levar.
 * agora (âmbar) se algum de baixo é o atual; feita (ciano) se algum de baixo está feito; senão depois (pontilhado).
 * null = é o último (o tronco acaba no cotovelo dele).
 */
export function energiaSegue(estados: readonly EstadoLicao[], i: number): EstadoLicao | null {
  const abaixo = estados.slice(i + 1);
  if (!abaixo.length) return null;
  return abaixo.includes("agora") ? "agora" : abaixo.includes("feita") ? "feita" : "depois";
}

/** o contorno de uma engrenagem de `dentes` dentes e raio externo `r`, centrada em (0,0) — path SVG */
export function caminhoEngrenagem(dentes: number, r: number): string {
  const ri = r * 0.74, passo = (Math.PI * 2) / dentes, f = (n: number) => n.toFixed(2);
  const pts: string[] = [];
  for (let k = 0; k < dentes; k++) {
    const a = k * passo - Math.PI / 2;
    // base do dente, topo (mais estreito, trapézio) e a volta para o raio interno
    for (const [ang, raio] of [[a - passo * 0.27, ri], [a - passo * 0.15, r], [a + passo * 0.15, r], [a + passo * 0.27, ri]] as const) {
      pts.push(`${f(Math.cos(ang) * raio)},${f(Math.sin(ang) * raio)}`);
    }
  }
  return `M${pts.join(" L")} Z`;
}
