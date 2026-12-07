/**
 * lib/ui/versaoNova.ts — #756: a aba aberta ficou com a versão VELHA do site depois de um deploy. PURO.
 *
 * Dois sintomas nos testes do #749:
 *  - "Application error: a client-side exception" ao navegar: o pedaço de código (chunk) que a página velha pede não
 *    existe mais no servidor → ChunkLoadError. Aqui a página recarrega sozinha (uma vez por minuto, no máximo, para
 *    nunca entrar em laço se o erro for outro);
 *  - a página não quebra, mas roda o código velho (o gráfico de barras saía "gráfico sem funções"). Aqui o commit do ar
 *    (/api/versao) mudou desde que a aba abriu → aviso "Tem uma versão nova da Zaeon".
 */

/** o erro é de pedaço do site que sumiu (deploy novo)? Chrome/Edge/Firefox/Safari escrevem diferente. */
export function ehErroDeChunk(e: unknown): boolean {
  const o = e as { name?: unknown; message?: unknown } | null | undefined;
  const nome = typeof o?.name === "string" ? o.name : "";
  const msg = typeof e === "string" ? e : typeof o?.message === "string" ? o.message : "";
  if (nome === "ChunkLoadError") return true;
  return /Loading (CSS )?chunk [\w-]+ failed|Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed/i.test(msg);
}

/** recarregar de novo só depois de 60 s do último recarregamento automático (sem laço).
 *  Hora guardada NO FUTURO (o relógio do aparelho voltou) não vale: senão travaria a recarga até o relógio alcançar. */
export const INTERVALO_RECARGA_MS = 60_000;
export function podeRecarregar(agora: number, ultima: number | null): boolean {
  return ultima === null || !Number.isFinite(ultima) || ultima > agora || agora - ultima >= INTERVALO_RECARGA_MS;
}

/** onde fica a hora da última recarga automática (por aba: sessionStorage) */
export const CHAVE_RECARGA = "zaeon:recarga-por-versao";

export type Recarga = "recarregou" | "ja_recarregou" | "nao_e_chunk";

/**
 * #927: o erro é de pedaço que sumiu? Recarrega a página (se não recarregou há menos de 1 min) e diz o que fez.
 * Usado pelo AvisoVersaoNova (erro solto na janela) E pelas telas de erro do app (app/error, app/global-error):
 * o erro que acontece DESENHANDO a tela o React segura na fronteira de erro e ele nunca chega à janela —
 * era por isso que o #756 não pegava a tela branca do #927.
 */
export function recarregarSeForChunk(
  e: unknown,
  amb: { agora?: number; storage?: Pick<Storage, "getItem" | "setItem"> | null; recarregar: () => void },
): Recarga {
  if (!ehErroDeChunk(e)) return "nao_e_chunk";
  const agora = amb.agora ?? Date.now();
  // Sem conseguir LER e GRAVAR a hora da recarga, não recarrega sozinha: sem essa memória, um erro que volta depois
  // da recarga viraria laço infinito. Mostra a tela com o botão Atualizar (a pessoa decide).
  if (!amb.storage) return "ja_recarregou";
  let ultima: number | null;
  try { const v = amb.storage.getItem(CHAVE_RECARGA); ultima = v ? Number(v) : null; } catch { return "ja_recarregou"; }
  if (!podeRecarregar(agora, ultima)) return "ja_recarregou";
  try {
    amb.storage.setItem(CHAVE_RECARGA, String(agora));
    if (amb.storage.getItem(CHAVE_RECARGA) !== String(agora)) return "ja_recarregou";
  } catch { return "ja_recarregou"; }
  amb.recarregar();
  return "recarregou";
}

/** o commit do ar mudou desde que a aba abriu? "unknown"/vazio (dev, sem GIT_SHA) nunca avisa. */
export function versaoMudou(daAba: string | null, doAr: string | null): boolean {
  const ok = (c: string | null): c is string => !!c && c !== "unknown";
  return ok(daAba) && ok(doAr) && daAba !== doAr;
}
