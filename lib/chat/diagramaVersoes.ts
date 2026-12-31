/** VERSÕES DE UM DIAGRAMA NA CONVERSA: quando a Aura refaz um diagrama com o mesmo título, as versões ficam em fila (na memória
 *  da página, enquanto a conversa está aberta) para a pessoa ver o que mudou e voltar a olhar a anterior. A diferença é por
 *  linha do código do diagrama, que vale para qualquer tipo (fluxo, sequência, classes, estados, entidades). */
export const MAX_VERSOES = 8, MAX_TITULOS = 60;
const VAZIO: readonly string[] = Object.freeze([]);
type Estado = { por: Map<string, readonly string[]>; ouvintes: Set<() => void> };
const g = globalThis as unknown as { __zaeonVersoesDeDiagrama?: Estado };
const E: Estado = (g.__zaeonVersoesDeDiagrama ??= { por: new Map(), ouvintes: new Set() });
const chave = (titulo: string) => titulo.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const avisar = () => { for (const f of E.ouvintes) f(); };

/** guarda a versão no fim da fila do título; a mesma versão não entra duas vezes; sem título não há fila */
export function registrarVersao(titulo: string, mermaid: string): void {
  const k = chave(titulo), m = mermaid.trim(); if (!k || !m) return;
  const atual = E.por.get(k) ?? VAZIO; if (atual.includes(m)) return;
  if (!E.por.has(k) && E.por.size >= MAX_TITULOS) E.por.delete(E.por.keys().next().value as string);
  E.por.set(k, [...atual, m].slice(-MAX_VERSOES)); avisar();
}
export const versoesDe = (titulo: string): readonly string[] => E.por.get(chave(titulo)) ?? VAZIO;
/** trocar de conversa: as filas recomeçam, para um título igual em outra conversa não se misturar */
export function limparVersoes(o: { calado?: boolean } = {}): void { if (!E.por.size) return; E.por.clear(); if (!o.calado) avisar(); }
/** para a tela do chat: limpa DURANTE o desenho, quando a conversa aberta mudou, antes de os diagramas da conversa nova se
 *  registrarem (um efeito do chat rodaria depois dos efeitos dos diagramas e apagaria as versões recém-anotadas). Calado, porque
 *  avisar outros componentes no meio de um desenho não é permitido; os diagramas que ficam leem a fila de novo ao desenhar. */
export function limparSeMudou(guarda: { current: string | null }, conversa: string | null): void {
  if (guarda.current === conversa) return;
  guarda.current = conversa; limparVersoes({ calado: true });
}
export function ouvirVersoes(f: () => void): () => void { E.ouvintes.add(f); return () => { E.ouvintes.delete(f); }; }

const linhas = (m: string) => m.split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter((l) => l && !l.startsWith("%%"));
/** o que entrou e o que saiu entre duas versões, por linha (a primeira linha, que só diz o tipo, não conta quando é igual) */
export function diferencaDeDiagramas(antes: string, depois: string): { entraram: string[]; sairam: string[] } {
  const a = linhas(antes), d = linhas(depois), conta = (ls: string[]) => { const c = new Map<string, number>(); for (const l of ls) c.set(l, (c.get(l) ?? 0) + 1); return c; };
  const ca = conta(a), cd = conta(d), entraram: string[] = [], sairam: string[] = [];
  for (const l of d) { const n = ca.get(l) ?? 0; if (n > 0) ca.set(l, n - 1); else entraram.push(l); }
  for (const l of a) { const n = cd.get(l) ?? 0; if (n > 0) cd.set(l, n - 1); else sairam.push(l); }
  return { entraram, sairam };
}
