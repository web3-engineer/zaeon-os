/**
 * lib/agent/anexos-cache.ts — cache por HASH (SHA-256) das extrações de anexo (#499 Parte 3).
 * Server-only. Extrai um PDF/DOCX UMA única vez por conteúdo + usuário e reaproveita nos
 * turnos seguintes sem reenviar base64 nem reexecutar pdf-loader / pdf.js.
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { AnexoDoTurno } from "@/lib/agent/anexos";

export type EntradaCacheAnexo = {
  hash: string;
  anexos: AnexoDoTurno[];
  em: number;
};

export type OpcoesCacheAnexo = {
  ttlMs?: number;
  maxEntradas?: number;
  maxCharsTotal?: number;
  /** Diretório L2 em disco (sobrevive a dev hot-reload / processos worker do CHAT_BG). `null` = só memória. */
  dir?: string | null;
  agora?: () => number;
};

const PADRAO_TTL_MS = 2 * 60 * 60 * 1000; // 2 horas
const PADRAO_MAX_ENTRADAS = 64;
const PADRAO_MAX_CHARS = 64_000_000;
const HEX_SHA256 = /^[a-f0-9]{64}$/i;

/** SHA-256 em hex minúsculo para bytes binários de um anexo. */
export function hashBytesSha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/** Valida se uma string recebida do cliente tem formato exato de SHA-256 hex (64 chars). */
export function ehHashAnexoValido(hash: unknown): hash is string {
  return typeof hash === "string" && HEX_SHA256.test(hash.trim());
}

function chaveComEscopo(hash: string, userId?: string | null): string {
  const escopo = createHash("sha256").update(String(userId || "anon")).digest("hex").slice(0, 16);
  return `${escopo}_${hash.trim().toLowerCase()}`;
}

function charsDe(anexos: readonly AnexoDoTurno[]): number {
  return anexos.reduce((s, a) => s + (a.texto?.length ?? 0), 0);
}

/** Instância configurável (permite testar disco/TTL em isolamento sem poluir o cache global). */
export function criarCacheAnexos(opts: OpcoesCacheAnexo = {}) {
  const ttlMs = opts.ttlMs ?? PADRAO_TTL_MS;
  const maxEntradas = opts.maxEntradas ?? PADRAO_MAX_ENTRADAS;
  const maxCharsTotal = opts.maxCharsTotal ?? PADRAO_MAX_CHARS;
  const dir = opts.dir === undefined ? path.join(os.tmpdir(), "zaeon-anexos-cache") : opts.dir;
  const agora = opts.agora ?? Date.now;

  const mem = new Map<string, { entry: EntradaCacheAnexo; chars: number }>();
  let charsAtuais = 0;

  const expirou = (e: EntradaCacheAnexo) => agora() - e.em > ttlMs;

  const removerMem = (k: string) => {
    const prev = mem.get(k);
    if (!prev) return;
    charsAtuais -= prev.chars;
    mem.delete(k);
  };

  const gravarMem = (k: string, entry: EntradaCacheAnexo) => {
    removerMem(k);
    const chars = charsDe(entry.anexos);
    mem.set(k, { entry, chars });
    charsAtuais += chars;
    while (mem.size > maxEntradas || (charsAtuais > maxCharsTotal && mem.size > 1)) {
      const maisAntigo = mem.keys().next().value;
      if (!maisAntigo) break;
      removerMem(maisAntigo);
    }
  };

  const arquivoDisco = (k: string) => (dir ? path.join(dir, `${k}.json`) : null);
  const arquivoPdfDisco = (k: string) => (dir ? path.join(dir, `${k}.pdf`) : null);

  const memBytes = new Map<string, { bytes: Uint8Array; em: number }>();
  let bytesAtuais = 0;
  const MAX_BYTES_MEM = 48_000_000;
  const MAX_ENTRADAS_BYTES = 16;

  return {
    async setPdfBytes(hash: string, bytes: Uint8Array, userId?: string | null): Promise<void> {
      if (!ehHashAnexoValido(hash) || !bytes?.length) return;
      const k = chaveComEscopo(hash, userId);
      const prev = memBytes.get(k);
      if (prev) { bytesAtuais -= prev.bytes.byteLength; memBytes.delete(k); }
      const copia = new Uint8Array(bytes);
      memBytes.set(k, { bytes: copia, em: agora() });
      bytesAtuais += copia.byteLength;
      while (memBytes.size > MAX_ENTRADAS_BYTES || (bytesAtuais > MAX_BYTES_MEM && memBytes.size > 1)) {
        const maisAntigo = memBytes.keys().next().value;
        if (!maisAntigo) break;
        const p = memBytes.get(maisAntigo);
        if (p) bytesAtuais -= p.bytes.byteLength;
        memBytes.delete(maisAntigo);
      }
      const arq = arquivoPdfDisco(k);
      if (!arq || !dir) return;
      try {
        await mkdir(dir, { recursive: true });
        const tmp = `${arq}.${process.pid}.${Math.random().toString(36).slice(2, 8)}.tmp`;
        await writeFile(tmp, copia);
        await rename(tmp, arq);
      } catch { /* fallback L1 apenas */ }
    },

    async getPdfBytes(hash: string, userId?: string | null): Promise<Uint8Array | null> {
      if (!ehHashAnexoValido(hash)) return null;
      const k = chaveComEscopo(hash, userId);
      const hit = memBytes.get(k);
      if (hit) {
        if (agora() - hit.em <= ttlMs) return hit.bytes;
        bytesAtuais -= hit.bytes.byteLength;
        memBytes.delete(k);
      }
      const arq = arquivoPdfDisco(k);
      if (!arq) return null;
      try {
        const buf = await readFile(arq);
        if (!buf.length) return null;
        const bytes = new Uint8Array(buf);
        memBytes.set(k, { bytes, em: agora() });
        bytesAtuais += bytes.byteLength;
        return bytes;
      } catch {
        return null;
      }
    },
    async get(hash: string, userId?: string | null): Promise<AnexoDoTurno[] | null> {
      if (!ehHashAnexoValido(hash)) return null;
      const k = chaveComEscopo(hash, userId);

      const hit = mem.get(k);
      if (hit) {
        if (!expirou(hit.entry)) {
          // LRU touch
          mem.delete(k);
          mem.set(k, hit);
          return hit.entry.anexos;
        }
        removerMem(k);
      }

      const arq = arquivoDisco(k);
      if (!arq) return null;
      try {
        const bruto = await readFile(arq, "utf8");
        const parsed = JSON.parse(bruto) as EntradaCacheAnexo;
        if (!parsed || !Array.isArray(parsed.anexos) || expirou(parsed)) return null;
        gravarMem(k, parsed);
        return parsed.anexos;
      } catch {
        return null;
      }
    },

    async set(hash: string, anexos: AnexoDoTurno[], userId?: string | null): Promise<void> {
      if (!ehHashAnexoValido(hash) || !anexos.length) return;
      const k = chaveComEscopo(hash, userId);
      const entry: EntradaCacheAnexo = { hash: hash.trim().toLowerCase(), anexos, em: agora() };
      gravarMem(k, entry);

      const arq = arquivoDisco(k);
      if (!arq || !dir) return;
      try {
        await mkdir(dir, { recursive: true });
        const tmp = `${arq}.${process.pid}.${Math.random().toString(36).slice(2, 8)}.tmp`;
        await writeFile(tmp, JSON.stringify(entry), "utf8");
        await rename(tmp, arq);
      } catch {
        // Melhor esforço no disco (ambiente read-only segue só com L1 em memória).
      }
    },

    limparMem() {
      mem.clear();
      memBytes.clear();
      charsAtuais = 0;
      bytesAtuais = 0;
    },
  };
}

export const anexosCache = criarCacheAnexos();

