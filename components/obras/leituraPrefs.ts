/**
 * O que o APARELHO lembra da leitura (localStorage, nada vai ao servidor): a skin do leitor, o tamanho da letra e a
 * última obra aberta. Tudo tolera navegador sem armazenamento (modo privado, servidor): devolve o padrão e segue.
 */
export type Skin = "noite" | "papel" | "sepia";
export const SKINS: readonly Skin[] = ["noite", "papel", "sepia"];
export const NOME_SKIN: Record<Skin, string> = { noite: "Noite", papel: "Papel", sepia: "Sépia" };
/** As cores de cada skin e o filtro que leva o PDF (que nasce branco) para perto dela. */
export const TINTAS: Record<Skin, { fundo: string; folha: string; tinta: string; suave: string; fraca: string; linha: string; citacao: string; pdf: string }> = {
  noite: { fundo: "#06060e", folha: "rgba(255,255,255,0.045)", tinta: "#ececf4", suave: "#a3a3c2", fraca: "#77779a", linha: "rgba(255,255,255,0.12)", citacao: "#ded9c9", pdf: "invert(0.9) hue-rotate(180deg)" },
  papel: { fundo: "#f3f2ee", folha: "#ffffff", tinta: "#1d1d24", suave: "#55556a", fraca: "#7a7a8c", linha: "rgba(20,20,40,0.14)", citacao: "#2b2a26", pdf: "none" },
  sepia: { fundo: "#e9dcc3", folha: "#f4ead5", tinta: "#3a2a17", suave: "#6b563b", fraca: "#8a7558", linha: "rgba(70,45,15,0.2)", citacao: "#3a2a17", pdf: "sepia(0.55) brightness(0.96)" },
};
export const LETRAS: readonly number[] = [13.5, 15, 16.5, 18.5, 21];
/** A página em que a pessoa parou em cada obra (por aparelho). */
export const lerPagina = (obraId: string): number | undefined => { const n = Number(ler(`zaeon:leitura:pagina:${obraId}`)); return Number.isInteger(n) && n > 0 ? n : undefined; };
export const gravarPagina = (obraId: string, pagina: number): void => gravar(`zaeon:leitura:pagina:${obraId}`, String(Math.max(1, Math.floor(pagina))));
/** Quanto do livro já passou: a página sobre o total, entre 0 e 1 (0 quando não se sabe o total). */
export const progressoDe = (pagina: number | undefined, paginas: number | undefined): number =>
  pagina && paginas && paginas > 0 ? Math.min(1, Math.max(0, pagina / paginas)) : 0;
export type UltimaLeitura = { id: string; titulo: string; em: string };

const K = { skin: "zaeon:leitura:skin", letra: "zaeon:leitura:letra", ultima: "zaeon:leitura:ultima" } as const;
function ler(k: string): string | null { try { return typeof window === "undefined" ? null : window.localStorage.getItem(k); } catch { return null; } }
const gravar = (k: string, v: string): void => { try { window.localStorage.setItem(k, v); } catch { /* sem armazenamento: vale só nesta visita */ } };

export const lerSkin = (): Skin => { const v = ler(K.skin); return SKINS.includes(v as Skin) ? (v as Skin) : "noite"; };
export const gravarSkin = (s: Skin): void => gravar(K.skin, s);
export const lerLetra = (): number => { const n = Number(ler(K.letra)); return Number.isInteger(n) && n >= 0 && n < LETRAS.length && ler(K.letra) !== null ? n : 1; };
export const gravarLetra = (n: number): void => gravar(K.letra, String(n));
export function lerUltimaLeitura(): UltimaLeitura | null {
  try { const v = JSON.parse(ler(K.ultima) ?? "null"); return v && typeof v.id === "string" && typeof v.titulo === "string" ? v : null; } catch { return null; }
}
export const gravarUltimaLeitura = (id: string, titulo: string): void => gravar(K.ultima, JSON.stringify({ id, titulo: titulo.slice(0, 200), em: new Date().toISOString() }));
