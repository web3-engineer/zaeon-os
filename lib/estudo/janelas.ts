/**
 * lib/estudo/janelas.ts — as JANELINHAS de chat da Sala de Estudo (estilo Facebook). PURO.
 * Cada janela é a conversa direta com uma pessoa; aberta ou minimizada (só a barra). Até MAX_JANELAS: abrir mais uma
 * fecha a mais antiga. A última da lista (a aberta por último) fica na ponta direita da tela.
 */
export const MAX_JANELAS = 3;
export type Janela = { userId: string; aberta: boolean };

const semEla = (js: readonly Janela[], userId: string) => js.filter((j) => j.userId !== userId);
const limitar = (js: Janela[]) => js.slice(-MAX_JANELAS);

/** clicou na foto: abre (e traz pra frente se já estava) */
export function abrirJanela(js: readonly Janela[], userId: string): Janela[] {
  return limitar([...semEla(js, userId), { userId, aberta: true }]);
}

/** chegou mensagem de quem não tem janela: aparece MINIMIZADA; quem já tem janela fica como está */
export function avisarJanela(js: readonly Janela[], userId: string): Janela[] {
  return js.some((j) => j.userId === userId) ? [...js] : limitar([...js, { userId, aberta: false }]);
}

export function minimizarJanela(js: readonly Janela[], userId: string): Janela[] {
  return js.map((j) => (j.userId === userId ? { ...j, aberta: false } : j));
}

/** clicou na barra: alterna aberta ⇄ minimizada */
export function alternarJanela(js: readonly Janela[], userId: string): Janela[] {
  return js.map((j) => (j.userId === userId ? { ...j, aberta: !j.aberta } : j));
}

export function fecharJanela(js: readonly Janela[], userId: string): Janela[] {
  return semEla(js, userId);
}

/** o que estava guardado no sessionStorage (qualquer lixo vira lista vazia) */
export function lerJanelas(bruto: string | null): Janela[] {
  try {
    const v = JSON.parse(bruto ?? "[]");
    if (!Array.isArray(v)) return [];
    const ok = v.filter((j): j is Janela => !!j && typeof j.userId === "string" && /^[a-f0-9]{24}$/i.test(j.userId) && typeof j.aberta === "boolean");
    const vistos = new Set<string>();
    return limitar(ok.filter((j) => (vistos.has(j.userId) ? false : (vistos.add(j.userId), true))).map((j) => ({ userId: j.userId, aberta: j.aberta })));
  } catch {
    return [];
  }
}
