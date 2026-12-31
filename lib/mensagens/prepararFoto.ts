/**
 * lib/mensagens/prepararFoto.ts — #998 PR 2 (item 9): a foto antes de subir (CLIENTE).
 * Reduz para até LADO_MAX px e regrava em JPG: a de 6 MB do celular vira uns 300 KB, e as informações escondidas do
 * arquivo (o lugar onde foi tirada) não vão junto. GIF vai como está, para não perder o movimento.
 * #1026 PR 2: gira e corta aqui também, a partir do arquivo original (editar de novo não perde qualidade).
 */
import { FOTO_MAX_BYTES, miniDaFoto } from "./extras";
import { recorte, type Edicao, type Giro } from "./editarFoto";

export const LADO_MAX = 1600;
const QUALIDADE = 0.85;

export type FotoPronta = { arquivo: File; largura: number; altura: number; /** #1026 (item 8) */ mini?: string };

/** #1026 (item 8): o lado maior da foto pequenina que vai junto da mensagem (menos de 1 KB) — aparece desfocada até a de verdade chegar */
const MINI_LADO = 20;
function fazerMini(img: CanvasImageSource, l: number, a: number): string | undefined {
  const { largura, altura } = medidasFinais(l, a, MINI_LADO);
  const c = document.createElement("canvas");
  c.width = largura; c.height = altura;
  const ctx = c.getContext("2d");
  if (!ctx) return undefined;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, largura, altura);
  ctx.drawImage(img, 0, 0, largura, altura);
  try { return miniDaFoto(c.toDataURL("image/jpeg", 0.5)); } catch { return undefined; }
}

/** o tamanho final, sem aumentar foto pequena */
export function medidasFinais(l: number, a: number, max = LADO_MAX): { largura: number; altura: number } {
  const k = Math.min(1, max / Math.max(l, a, 1));
  return { largura: Math.max(1, Math.round(l * k)), altura: Math.max(1, Math.round(a * k)) };
}

/** a foto girada e cortada, num quadro de até LADO_MAX px, com fundo branco */
function desenhar(img: HTMLImageElement, e?: Edicao): HTMLCanvasElement {
  const L = img.naturalWidth, A = img.naturalHeight, r = recorte(L, A, e);
  const { largura, altura } = medidasFinais(r.l, r.a);
  const c = document.createElement("canvas");
  c.width = largura; c.height = altura;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("Não deu para preparar a foto.");
  ctx.fillStyle = "#ffffff"; // PNG com fundo transparente: branco, não preto
  ctx.fillRect(0, 0, largura, altura);
  if (e) {
    ctx.scale(largura / r.l, altura / r.a);
    ctx.translate(-r.x, -r.y);
    if (e.giro === 90) ctx.translate(A, 0);
    else if (e.giro === 180) ctx.translate(L, A);
    else if (e.giro === 270) ctx.translate(0, L);
    ctx.rotate((e.giro * Math.PI) / 180);
    ctx.drawImage(img, 0, 0);
  } else ctx.drawImage(img, 0, 0, largura, altura);
  return c;
}
const emJpg = async (c: HTMLCanvasElement): Promise<Blob> => {
  const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", QUALIDADE));
  if (!blob) throw new Error("Não deu para preparar a foto.");
  return blob;
};

async function comImagem<T>(f: File, fazer: (img: HTMLImageElement) => Promise<T>): Promise<T> {
  const url = URL.createObjectURL(f);
  try {
    const img = new Image();
    await new Promise<void>((ok, falhou) => {
      img.onload = () => ok();
      img.onerror = () => falhou(new Error("Esta foto não abre aqui. Mande em JPG ou PNG."));
      img.src = url;
    });
    return await fazer(img);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** a foto inteira, só girada — a tela do corte mostra o que já foi cortado também (quem chama solta o endereço) */
export const fotoInteira = (f: File, giro: Giro): Promise<string> =>
  comImagem(f, async (img) => URL.createObjectURL(await emJpg(desenhar(img, { giro }))));

export function prepararFoto(f: File, edicao?: Edicao): Promise<FotoPronta> {
  return comImagem(f, async (img) => {
    if (f.type === "image/gif") {
      if (f.size > FOTO_MAX_BYTES) throw new Error("Maior que 10 MB");
      return { arquivo: f, largura: img.naturalWidth, altura: img.naturalHeight, mini: fazerMini(img, img.naturalWidth, img.naturalHeight) };
    }
    const c = desenhar(img, edicao);
    const blob = await emJpg(c);
    const nome = `${f.name.replace(/\.[a-z0-9]{2,5}$/i, "") || "foto"}.jpg`;
    return { arquivo: new File([blob], nome, { type: "image/jpeg" }), largura: c.width, altura: c.height, mini: fazerMini(c, c.width, c.height) };
  });
}
