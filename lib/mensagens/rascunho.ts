"use client";
/**
 * lib/mensagens/rascunho.ts — #978 (item 2): o que ficou meio escrito numa conversa não se perde ao trocar de conversa
 * nem ao recarregar a página. Fica no localStorage deste aparelho, uma chave por conversa; a lista mostra
 * "Rascunho: …" no lugar da prévia. Sem localStorage (modo privado antigo, bloqueado), simplesmente não guarda.
 */
import { useEffect, useState } from "react";

const PREFIXO = "zaeon:rascunho:";
/** avisa a lista (nesta aba) que um rascunho mudou; outras abas ficam sabendo pelo evento "storage" */
export const EV_RASCUNHO = "zaeon:rascunho";

const armazem = (): Storage | null => {
  try { return typeof window !== "undefined" ? window.localStorage : null; } catch { return null; }
};

export function lerRascunho(canalId: string): string {
  try { return armazem()?.getItem(PREFIXO + canalId) ?? ""; } catch { return ""; }
}

/** guarda (ou apaga, se só tiver espaço) e avisa a lista */
export function guardarRascunho(canalId: string, texto: string): void {
  const a = armazem();
  if (!a) return;
  try {
    if (texto.trim()) a.setItem(PREFIXO + canalId, texto);
    else a.removeItem(PREFIXO + canalId);
  } catch { return; }
  try { window.dispatchEvent(new CustomEvent(EV_RASCUNHO, { detail: { canalId } })); } catch { /* ignore */ }
}

/** todos os rascunhos deste aparelho: canalId → texto (com espaço dos lados tirado, para a prévia) */
export function lerTodosRascunhos(): Map<string, string> {
  const out = new Map<string, string>();
  const a = armazem();
  if (!a) return out;
  try {
    for (let i = 0; i < a.length; i++) {
      const k = a.key(i);
      if (!k?.startsWith(PREFIXO)) continue;
      const v = (a.getItem(k) ?? "").trim();
      if (v) out.set(k.slice(PREFIXO.length), v);
    }
  } catch { /* ignore */ }
  return out;
}

/** a lista acompanha os rascunhos: muda quando a conversa escreve (nesta aba ou em outra) */
export function useRascunhos(): Map<string, string> {
  const [todos, setTodos] = useState<Map<string, string>>(() => new Map());
  useEffect(() => {
    const ler = () => setTodos(lerTodosRascunhos());
    ler();
    const outraAba = (e: StorageEvent) => { if (!e.key || e.key.startsWith(PREFIXO)) ler(); };
    window.addEventListener(EV_RASCUNHO, ler);
    window.addEventListener("storage", outraAba);
    return () => { window.removeEventListener(EV_RASCUNHO, ler); window.removeEventListener("storage", outraAba); };
  }, []);
  return todos;
}
