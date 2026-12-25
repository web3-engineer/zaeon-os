/**
 * Cyberespaço — a SKIN DA NAVE inicial (PURO): qual vale, quem pode trocar e o desenho de cada uma pra tela de skins.
 *
 * As skins já existiam (lib/cyber/naveMini: tron e agradável) e o engine já sabia trocar ao vivo, mas ninguém
 * escolhia: só `?skin=` ou uma chave do aparelho que nada gravava. Aqui:
 *  - a escolha fica no aparelho (CHAVE_SKIN_NAVE) e, numa nave com amigos, na SALA (conteudo.skinNave) — todos veem a
 *    mesma nave;
 *  - só o dono da sala troca a skin de uma nave compartilhada.
 */
import { NAVE_MINI, NOME_SKIN_MINI, SKINS_MINI, SKIN_MINI_PADRAO, contornoDoMini, ehSkinMini, moveisDaMini, type SkinMini, type TipoMini } from "@/lib/cyber/naveMini";

export const CHAVE_SKIN_NAVE = "zaeon.skinNave";
type Guarda = Pick<Storage, "getItem" | "setItem">;

export function lerSkinLocal(guarda: Pick<Storage, "getItem"> | null | undefined): SkinMini | null {
  try { const v = guarda?.getItem(CHAVE_SKIN_NAVE); return ehSkinMini(v) ? v : null; } catch { return null; }
}
export function guardarSkinLocal(guarda: Guarda | null | undefined, skin: SkinMini): void {
  try { guarda?.setItem(CHAVE_SKIN_NAVE, skin); } catch { /* armazenamento bloqueado: vale só nesta visita */ }
}

/** a skin que vale agora: o `?skin=` (prévia/teste) → a da sala (compartilhada) → a do aparelho → a padrão */
export function skinEfetiva(o: { url?: unknown; sala?: unknown; local?: unknown }): SkinMini {
  for (const v of [o.url, o.sala, o.local]) if (ehSkinMini(v)) return v;
  return SKIN_MINI_PADRAO;
}

/** quem troca: sozinho (sem sala), sempre; numa sala, só o dono dela */
export const podeTrocarSkin = (o: { temSala: boolean; donoDaSala: boolean }): boolean => !o.temSala || o.donoDaSala;

export type CartaoSkin = { id: SkinMini; nome: string; resumo: string; /** as cores do cartão (fundo, traço do casco, móveis, destaque) */ cores: { fundo: string; casco: string; movel: string; destaque: string } };
export const CARTOES_SKIN: readonly CartaoSkin[] = [
  { id: "tron", nome: NOME_SKIN_MINI.tron, resumo: "Neon da Zaeon: sofás longos, mesa holográfica, terminais e telões.", cores: { fundo: "#070a1c", casco: "#45f0ff", movel: "#7c5cff", destaque: "#ff3fb4" } },
  { id: "agradavel", nome: NOME_SKIN_MINI.agradavel, resumo: "Clara e quente: sofá em arco, lareira, estante e rede.", cores: { fundo: "#f3ece0", casco: "#b98a5e", movel: "#d9b48a", destaque: "#e2733d" } },
];
export const cartaoDaSkin = (id: SkinMini): CartaoSkin => CARTOES_SKIN.find((c) => c.id === id) ?? CARTOES_SKIN[0]!;

/** os móveis que valem destaque na planta (o que a pessoa procura: onde senta, onde estão as telas) */
const DESTAQUE: ReadonlySet<TipoMini> = new Set(["telao", "terminal", "mesaHolo", "lareira", "painel"]);

export type PlantaSkin = { /** a caixa do desenho (viewBox do SVG): x, y, largura, altura */ caixa: [number, number, number, number]; /** o contorno do casco (atributo `points`) */ casco: string; moveis: { x: number; y: number; w: number; h: number; destaque: boolean }[] };
/** a PLANTA da nave vista de cima, pronta pra um SVG: a proa pra cima (o y do desenho = −z) */
export function plantaDaSkin(skin: SkinMini): PlantaSkin {
  const m = 1, { a, b } = NAVE_MINI;
  const casco = contornoDoMini(72).map((p) => `${p.x.toFixed(2)},${(-p.z).toFixed(2)}`).join(" ");
  const moveis = moveisDaMini(skin).map((q) => ({ x: q.x0, y: -q.z1, w: q.x1 - q.x0, h: q.z1 - q.z0, destaque: DESTAQUE.has(q.tipo) }));
  return { caixa: [-a - m, -b - m, (a + m) * 2, (b + m) * 2], casco, moveis };
}
export { SKINS_MINI };
