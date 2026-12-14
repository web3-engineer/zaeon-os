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
 * Helper único pro fetch de `/api/ai/chat` com anexo: no 1º turno manda `fileData` (e confirma o
 * hash se der `2xx`); nos seguintes manda só `{ anexoId, anexoNome }`; se o cache do servidor
 * tiver expirado (HTTP `410`), invalida e reenvia `fileData` uma vez automaticamente.
 */
export async function fetchChatComAnexo(
  fetcher: typeof fetch,
  corpoBase: Record<string, unknown>,
  anexo: AnexoParaEnvio | null | undefined,
  signal?: AbortSignal,
): Promise<Response> {
  const enviar = async (campos: Record<string, string>) =>
    fetcher("/api/ai/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...corpoBase, ...campos }),
      signal,
    });

  if (!anexo?.dataUrl) return enviar({});

  const ehImagem = Boolean(anexo.id?.startsWith("img-") || /^data:image\//i.test(anexo.dataUrl));
  const hash = (!ehImagem && (anexo.hash ?? (await calcularHashDataUrl(anexo.dataUrl)))) || undefined;
  const comHash: AnexoParaEnvio = { ...anexo, hash };
  const campos = camposAnexoParaEnvio(comHash);
  const res = await enviar(campos);

  if (res.status === 410 && campos.anexoId) {
    invalidarAnexoNoServidor(hash);
    const retry = await enviar(camposAnexoParaEnvio(comHash, { forcarBytes: true }));
    if (retry.ok && !ehImagem) confirmarAnexoNoServidor(hash);
    return retry;
  }

  if (res.ok && !ehImagem) confirmarAnexoNoServidor(hash);
  return res;
}
