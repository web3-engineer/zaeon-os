/**
 * SAÍDA GRANDE COM ALÇA: quando uma ferramenta devolve texto demais, o texto inteiro fica guardado no processo e o
 * que segue para o modelo é o começo, o fim e uma alça. Com a alça dá para procurar trechos no texto guardado, então
 * nada se perde. Guardado por pessoa (uma alça só abre para quem a criou), com teto de quantidade e de tempo.
 */
import { palavrasDe } from "@/lib/obras/saude";

type Guardada = { texto: string; userId: string; em: number };
const g = globalThis as unknown as { __zaeonSaidas?: Map<string, Guardada> };
const S: Map<string, Guardada> = (g.__zaeonSaidas ??= new Map());
export const LIMITE_DIRETO = 6000;
export const MAX_GUARDADAS = 60;
export const VALIDADE_MS = 30 * 60_000;

function limpar(agora: number): void {
  for (const [k, v] of S) if (agora - v.em > VALIDADE_MS) S.delete(k);
  while (S.size > MAX_GUARDADAS) S.delete(S.keys().next().value as string);
}
export type Encurtada = { texto: string; alca: string | null; letras: number };
/** texto curto passa inteiro (alça null); texto longo vira começo + fim + aviso com a alça */
export function encurtarSaida(texto: string, userId: string, agora = Date.now(), limite = LIMITE_DIRETO): Encurtada {
  if (texto.length <= limite) return { texto, alca: null, letras: texto.length };
  limpar(agora);
  const alca = `s_${agora.toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  S.set(alca, { texto, userId, em: agora });
  const cabeca = Math.floor(limite * 0.7), cauda = limite - cabeca;
  return { alca, letras: texto.length, texto: `${texto.slice(0, cabeca)}\n[… ${texto.length - limite} letras guardadas fora daqui; alça ${alca} …]\n${texto.slice(-cauda)}` };
}
export const MAX_GUARDADO = 400_000;
/** guarda o texto inteiro (até MAX_GUARDADO letras) e devolve só a alça, para a ferramenta montar o próprio aviso */
export function guardarSaida(texto: string, userId: string, agora = Date.now()): string {
  limpar(agora);
  const alca = `s_${agora.toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  S.set(alca, { texto: texto.slice(0, MAX_GUARDADO), userId, em: agora });
  return alca;
}
export type Trecho = { inicio: number; texto: string; acertos: number };
/** os trechos do texto guardado que mais casam com o pedido; [] se a alça não existe, venceu ou é de outra pessoa */
export function buscarNaSaida(alca: string, userId: string, pedido: string, max = 3, janela = 600, agora = Date.now()): Trecho[] {
  const s = S.get(alca);
  if (!s || s.userId !== userId || agora - s.em > VALIDADE_MS) return [];
  const alvo = palavrasDe(pedido);
  if (!alvo.size) return [];
  const trechos: Trecho[] = [];
  for (let i = 0; i < s.texto.length; i += Math.floor(janela / 2)) {
    const t = s.texto.slice(i, i + janela);
    const acertos = [...palavrasDe(t)].filter((p) => alvo.has(p)).length;
    if (acertos) trechos.push({ inicio: i, texto: t, acertos });
  }
  const escolhidos: Trecho[] = [];
  for (const t of trechos.sort((a, b) => b.acertos - a.acertos || a.inicio - b.inicio)) {
    if (escolhidos.every((e) => Math.abs(e.inicio - t.inicio) >= janela)) escolhidos.push(t);
    if (escolhidos.length >= max) break;
  }
  return escolhidos;
}
