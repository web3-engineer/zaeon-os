/**
 * lib/mensagens/previaLink.server.ts — o servidor busca a página (ou a imagem) da prévia de link (#988, ideia 8).
 *
 * Proteção: a URL vem de uma mensagem, então nada de endereço interno. Cada salto usa o `buscarSeguro`
 * (lib/scholar/buscaSegura): o nome é resolvido no DNS, qualquer IP interno derruba o pedido e o socket conecta no IP
 * que foi conferido (trocar o DNS no meio não passa). Segue no máximo 3 redirecionamentos, conferindo cada um.
 * Limites: 5 s por salto, 300 KB de página (só o <head> importa), 2 MB de imagem, só text/html e image/*.
 * Guarda o resultado por 6 h (a mesma prévia não vira outra visita ao site).
 */
import { buscarSeguro, enderecoBloqueado, lerTexto, type RespostaSegura } from "@/lib/scholar/buscaSegura";
import { lerPrevia, type PreviaDeLink } from "./previaLink";

const SALTOS = 3;
const TEMPO_MS = 5_000;
export const MAX_PAGINA = 300_000;
export const MAX_IMAGEM = 2_000_000;
const GUARDA_MS = 6 * 60 * 60_000;
const GUARDA_MAX = 500;
const CABECALHOS = { "User-Agent": "ZaeonBot/1.0 (+https://zaeon.com.br) previa-de-link", Accept: "text/html,application/xhtml+xml" };

const guardadas = new Map<string, { em: number; previa: PreviaDeLink | null }>();

/** GET seguindo redirecionamento (cada salto conferido). null = bloqueado, fora do ar ou demais saltos. */
async function buscar(url: string, aceita: string): Promise<{ res: RespostaSegura; url: string } | null> {
  let atual = url;
  for (let i = 0; i <= SALTOS; i++) {
    if (enderecoBloqueado(atual)) return null;
    let res: RespostaSegura;
    try { res = await buscarSeguro(atual, { ...CABECALHOS, Accept: aceita }, TEMPO_MS); } catch { return null; }
    if (res.status >= 300 && res.status < 400 && res.location) {
      res.corpo.destroy();
      try { atual = new URL(res.location, atual).toString(); } catch { return null; }
      continue;
    }
    if (res.status !== 200) { res.corpo.destroy(); return null; }
    return { res, url: atual };
  }
  return null;
}

export async function previaDoLink(url: string, agora = Date.now()): Promise<PreviaDeLink | null> {
  const g = guardadas.get(url);
  if (g && agora - g.em < GUARDA_MS) return g.previa;
  let previa: PreviaDeLink | null = null;
  const r = await buscar(url, CABECALHOS.Accept);
  if (r) {
    if (/^(text\/html|application\/xhtml\+xml)/.test(r.res.tipo)) {
      const html = await lerTexto(r.res.corpo, MAX_PAGINA).catch(() => "");
      previa = lerPrevia(html, r.url);
      if (previa) previa = { ...previa, url };
    } else r.res.corpo.destroy();
  }
  if (guardadas.size >= GUARDA_MAX) guardadas.delete(guardadas.keys().next().value as string);
  guardadas.set(url, { em: agora, previa });
  return previa;
}

/** a imagem da prévia, passando pelo nosso servidor (o aparelho da pessoa não visita o site de ninguém) */
export async function imagemDoLink(url: string): Promise<{ tipo: string; bytes: Buffer } | null> {
  const r = await buscar(url, "image/avif,image/webp,image/png,image/jpeg,image/gif;q=0.9,*/*;q=0.1");
  if (!r) return null;
  const tipo = r.res.tipo.split(";")[0]!.trim();
  // SVG pode ter script: fica de fora
  if (!/^image\/(png|jpe?g|gif|webp|avif)$/.test(tipo)) { r.res.corpo.destroy(); return null; }
  return new Promise((resolve) => {
    const partes: Buffer[] = [];
    let total = 0;
    r.res.corpo.on("data", (c: Buffer) => {
      total += c.length;
      if (total > MAX_IMAGEM) { r.res.corpo.destroy(); resolve(null); return; }
      partes.push(c);
    });
    r.res.corpo.on("end", () => resolve({ tipo, bytes: Buffer.concat(partes) }));
    r.res.corpo.on("error", () => resolve(null));
  });
}
