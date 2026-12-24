"use client";
/**
 * Atalhos (#991, item 11) — a lista dos atalhos de teclado das Mensagens (Ctrl+/ abre e fecha; Esc e tocar fora fecham).
 * Como o Ctrl+/ do Slack e do Discord: quem usa muito o teclado descobre o que dá para fazer sem o mouse.
 */
import { useEffect, useId } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { TXT, TXT_2, VIDRO_POPOVER_SOLIDO } from "@/lib/canal/vidro";
import { separarFixadas, type ItemLista } from "@/lib/mensagens/lista";
import { casaBusca } from "./ListaConversas";

/** no Mac a tecla é ⌘ (o Ctrl de lá é outra coisa) */
export function teclaCtrl(plataforma = typeof navigator !== "undefined" ? navigator.platform : ""): string {
  return /mac|iphone|ipad/i.test(plataforma) ? "⌘" : "Ctrl";
}

export function listaDeAtalhos(ctrl: string): { teclas: string[]; faz: string }[] {
  return [
    { teclas: [ctrl, "K"], faz: "Buscar conversa" },
    { teclas: ["Alt", "↑"], faz: "Conversa de cima" },
    { teclas: ["Alt", "↓"], faz: "Conversa de baixo" },
    { teclas: ["Enter"], faz: "Enviar" },
    { teclas: ["Shift", "Enter"], faz: "Pular linha" },
    { teclas: ["↑"], faz: "Editar a sua última mensagem (campo vazio)" },
    { teclas: [ctrl, "V"], faz: "Colar um PDF para enviar" },
    { teclas: ["Esc"], faz: "Fechar, cancelar ou sair da seleção" },
    { teclas: [ctrl, "/"], faz: "Ver os atalhos" },
  ];
}

/**
 * Alt+↑/↓: as conversas na ordem em que a lista mostra — as fixadas, as conversas, os agentes com conversa e (buscando)
 * as arquivadas. #991 PR 2 (achado 12): sai dos DADOS da lista, não dos botões desenhados — com a janela estreita ou no
 * celular com a conversa aberta a lista não está na tela, e o atalho não fazia nada.
 */
export function ordemDaLista(l: { agentes: readonly ItemLista[]; conversas: readonly ItemLista[]; arquivadas?: readonly ItemLista[] }, busca = ""): ItemLista[] {
  const ags = l.agentes.filter((a) => casaBusca(a.titulo, busca) && a.id && a.ultima && !a.arquivada);
  const { conversas, agentes } = separarFixadas(l.conversas.filter((c) => casaBusca(c.titulo, busca)), ags);
  const arqs = busca.trim() ? (l.arquivadas ?? []).filter((c) => casaBusca(c.titulo, busca)) : [];
  return [...conversas, ...agentes, ...arqs];
}

/** a conversa de cima (-1) ou de baixo (+1) da aberta, nessa ordem; sem nenhuma aberta, a primeira (ou a última) */
export function proximaConversa(ordem: readonly ItemLista[], abertaId: string | null, passo: 1 | -1): ItemLista | null {
  if (!ordem.length) return null;
  const atual = abertaId ? ordem.findIndex((i) => i.id === abertaId) : -1;
  if (atual < 0) return passo > 0 ? ordem[0]! : ordem[ordem.length - 1]!;
  return ordem[atual + passo] ?? null;
}

export default function Atalhos({ onFechar }: { onFechar: () => void }) {
  const tituloId = useId();
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); onFechar(); } };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onFechar]);
  const ctrl = teclaCtrl();
  return createPortal(
    <div data-atalhos-fundo="" className="fixed inset-0 z-[600] flex items-start justify-center bg-slate-900/40 p-4 pt-[8vh] backdrop-blur-[2px] dark:bg-black/60" onClick={onFechar}>
      <div role="dialog" aria-modal="true" aria-labelledby={tituloId} data-atalhos=""
        className={`w-full max-w-[400px] rounded-3xl p-4 ${VIDRO_POPOVER_SOLIDO}`} onClick={(e) => e.stopPropagation()}>
        <div className="mb-2 flex items-center justify-between gap-3">
          <h2 id={tituloId} className={`text-[17px] font-bold ${TXT}`}>Atalhos do teclado</h2>
          <button type="button" autoFocus onClick={onFechar} aria-label="Fechar"
            className={`flex h-9 w-9 items-center justify-center rounded-full border border-slate-300 hover:bg-slate-100 dark:border-white/15 dark:hover:bg-white/10 ${TXT_2}`}>
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
        <dl className="divide-y divide-slate-900/[0.06] dark:divide-white/10">
          {listaDeAtalhos(ctrl).map((a) => (
            <div key={a.faz} className="flex items-center justify-between gap-3 py-2">
              <dt className={`text-[13px] ${TXT_2}`}>{a.faz}</dt>
              <dd className="flex shrink-0 items-center gap-1">
                {a.teclas.map((k) => (
                  <kbd key={k} className={`min-w-[26px] rounded-lg border border-slate-300 bg-white px-1.5 py-0.5 text-center font-sans text-[12px] font-semibold shadow-[0_1px_0_rgba(15,23,42,0.15)] dark:border-white/20 dark:bg-white/[0.08] ${TXT}`}>{k}</kbd>
                ))}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </div>,
    document.body,
  );
}
