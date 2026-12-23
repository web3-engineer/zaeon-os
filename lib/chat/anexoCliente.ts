/**
 * lib/chat/anexoCliente.ts — protocolo cliente ↔ servidor pra não reenviar base64 a cada turno (#499 Parte 3).
 * Browser-safe (Web Crypto). No 1º turno manda `fileData`; nos seguintes manda só `{ anexoId, anexoNome }`.
 * Se o cache do servidor expirou/reiniciou (HTTP 410), reenvia `fileData` uma vez sem quebrar o turno.
 */

export type AnexoParaEnvio = {
  id?: string;
  nome: string;
  dataUrl: string;
  hash?: string;
};

const confirmados = new Set<string>();
const MAX_CONFIRMADOS = 64;

function dataUrlParaBytes(dataUrl: string): Uint8Array {
  const m = /^data:([^;]+);base64,(.*)$/s.exec(String(dataUrl ?? ""));
  const b64 = (m ? m[2] : dataUrl) ?? "";
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

/** Calcula SHA-256 hex dos bytes do dataUrl no browser (retorna null se WebCrypto não estiver disponível). */
export async function calcularHashDataUrl(dataUrl: string): Promise<string | null> {
  try {
    const subtle = globalThis.crypto?.subtle;
    if (!subtle || !dataUrl) return null;
    const bytes = dataUrlParaBytes(dataUrl);
    if (!bytes.length) return null;
    const buf = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(buf).set(bytes);
    const dig = await subtle.digest("SHA-256", buf);
    return Array.from(new Uint8Array(dig))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  } catch {
    return null;
  }
}

export function anexoEstaConfirmadoNoServidor(hash?: string | null): boolean {
  return !!hash && confirmados.has(hash);
}

export function confirmarAnexoNoServidor(hash?: string | null): void {
  if (!hash) return;
  confirmados.add(hash);
  while (confirmados.size > MAX_CONFIRMADOS) {
    const primeiro = confirmados.values().next().value;
    if (!primeiro) break;
    confirmados.delete(primeiro);
  }
}

export function invalidarAnexoNoServidor(hash?: string | null): void {
  if (!hash) return;
  confirmados.delete(hash);
}

export function limparAnexosConfirmados(): void {
  confirmados.clear();
}

/**
 * Monta os campos de anexo do POST `/api/ai/chat`:
 *   - 1º turno (ou imagem): `{ fileData, anexoNome }`
 *   - 2º+ turno (hash confirmado): `{ anexoId, anexoNome }` (economiza megabytes por pergunta)
 */
export function camposAnexoParaEnvio(
  anexo: AnexoParaEnvio | null | undefined,
  opts: { forcarBytes?: boolean } = {},
): Record<string, string> {
  if (!anexo?.dataUrl) return {};
  const ehImagem = Boolean(anexo.id?.startsWith("img-") || /^data:image\//i.test(anexo.dataUrl));
  if (!opts.forcarBytes && !ehImagem && anexo.hash && confirmados.has(anexo.hash)) {
    return { anexoId: anexo.hash, anexoNome: anexo.nome };
  }
  return { fileData: anexo.dataUrl, anexoNome: anexo.nome };
}

/**
 * Helper único pro fetch de `/api/ai/chat` com 1 ou vários anexos (#499 Partes 3 e 6):
 *   - 1 anexo: manda `fileData` no 1º turno e só `{ anexoId, anexoNome }` nos seguintes;
 *   - 2+ anexos: manda `anexos: [...]` pelo mesmo protocolo por hash;
 *   - HTTP `410` (`anexo_cache_miss`): invalida hashes e reenvia `fileData` uma vez automaticamente.
 */
export async function fetchChatComAnexo(
  fetcher: typeof fetch,
  corpoBase: Record<string, unknown>,
  anexoOuLista: AnexoParaEnvio | readonly AnexoParaEnvio[] | null | undefined,
  signal?: AbortSignal,
): Promise<Response> {
  const lista = Array.isArray(anexoOuLista)
    ? anexoOuLista.filter((a): a is AnexoParaEnvio => Boolean(a?.dataUrl))
    : anexoOuLista && (anexoOuLista as AnexoParaEnvio).dataUrl
      ? [anexoOuLista as AnexoParaEnvio]
      : [];

  const enviar = async (extra: Record<string, unknown>) =>
    fetcher("/api/ai/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...corpoBase, ...extra }),
      signal,
    });

  if (!lista.length) return enviar({});

  const comHashes = await Promise.all(
    lista.map(async (a) => {
      const ehImg = Boolean(a.id?.startsWith("img-") || /^data:image\//i.test(a.dataUrl));
      const hash = (!ehImg && (a.hash ?? (await calcularHashDataUrl(a.dataUrl)))) || undefined;
      return { item: { ...a, hash }, ehImg };
    }),
  );

  // Caso clássico de 1 anexo (mantém formato exato de fio `fileData` / `anexoId`)
  if (comHashes.length === 1) {
    const { item, ehImg } = comHashes[0]!;
    const campos = camposAnexoParaEnvio(item);
    const res = await enviar(campos);
    if (res.status === 410 && campos.anexoId) {
      invalidarAnexoNoServidor(item.hash);
      const retry = await enviar(camposAnexoParaEnvio(item, { forcarBytes: true }));
      if (retry.ok && !ehImg) confirmarAnexoNoServidor(item.hash);
      return retry;
    }
    if (res.ok && !ehImg) confirmarAnexoNoServidor(item.hash);
    return res;
  }

  // Multi-documento (#499 Parte 6): cada arquivo segue o mesmo protocolo por hash
  const payloadLista = (forcarBytes: boolean) =>
    comHashes.map(({ item }) => camposAnexoParaEnvio(item, { forcarBytes }));
  const iniciais = payloadLista(false);
  const mandouPorId = iniciais.some((c) => Boolean(c.anexoId));
  const res = await enviar({ anexos: iniciais });
  if (res.status === 410 && mandouPorId) {
    for (const { item } of comHashes) invalidarAnexoNoServidor(item.hash);
    const retry = await enviar({ anexos: payloadLista(true) });
    if (retry.ok) for (const { item, ehImg } of comHashes) if (!ehImg) confirmarAnexoNoServidor(item.hash);
    return retry;
  }
  if (res.ok) for (const { item, ehImg } of comHashes) if (!ehImg) confirmarAnexoNoServidor(item.hash);
  return res;
}
