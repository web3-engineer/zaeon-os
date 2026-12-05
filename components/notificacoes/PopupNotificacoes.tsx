"use client";
/**
 * PopupNotificacoes — o pop-up de notificação nova (#914), montado em app/layout.tsx.
 * #917: só abre COLADO no botão Perfil da barra do Laboratório (ele se registra como âncora). Sem âncora visível —
 * na landing e nas outras páginas, ou no celular, onde a barra lateral fica escondida — não abre: fica só o número
 * (no link LABORATÓRIO do menu, ou no Perfil da barra de baixo). Assim nada cobre o título da landing nem a conversa
 * no celular, e o pop-up abre quando a pessoa entra no Laboratório (ele não foi marcado como visto).
 * Segue o ícone quando a barra abre ou fecha (useSeguirAncora).
 * Uma notificação: Aceitar e abrir / Recusar / Ver depois, e uma linha com o que o papel permite.
 * Duas ou mais: "N convites novos", uma linha por convite (Aceitar / Recusar), Aceitar todos e Ver depois.
 * Esc = Ver depois.
 */
import { useCallback, useEffect, useState } from "react";
import AgentAvatar from "@/components/agents/AgentAvatar";
import { ROTULO_ORIGEM, explicacaoDoPapel, rotuloAceitar, tituloDaFila, type Notificacao } from "@/lib/notificacoes/central";
import { useNotificacoes } from "./NotificacoesProvider";
import { useSeguirAncora } from "./seguirAncora";

type Posicao = { top: number; left: number; seta: boolean } | null;

/** Largura do pop-up e da lista pequena (o maior dos dois) e a folga até a borda da tela. */
const LARGURA = 340;
const FOLGA = 12;

/**
 * Onde o pop-up fica: ao lado da âncora visível, ou null (sem lugar). Exportada para teste.
 * Âncora fora da tela (no celular a barra lateral fica escondida à esquerda) → null: nunca abre cortado.
 * Sem espaço à direita da âncora → null também.
 */
export function posicaoAoLado(
  r: { top: number; left?: number; right: number; width: number; height: number } | null,
  alturaTela: number,
  larguraTela: number = Number.POSITIVE_INFINITY,
): Posicao {
  if (!r || r.width <= 0 || r.height <= 0) return null;
  if (r.right <= 0 || (r.left ?? r.right - r.width) >= larguraTela) return null;
  const left = r.right + 14;
  if (left + LARGURA + FOLGA > larguraTela) return null;
  const top = Math.max(FOLGA, Math.min(r.top + r.height / 2 - 34, alturaTela - 180));
  return { top, left, seta: true };
}

const BOTAO_PRINCIPAL = "min-h-[34px] px-3 rounded-lg text-[12px] font-bold bg-blue-600 text-white dark:bg-cyan-400 dark:text-slate-900 disabled:opacity-40";
const BOTAO_DISCRETO = "min-h-[34px] px-2.5 rounded-lg text-[12px] font-semibold text-slate-600 dark:text-white/70 hover:bg-slate-500/10 dark:hover:bg-white/10 disabled:opacity-40";
const LINK = "min-h-[34px] px-1 ml-auto text-[12px] font-semibold text-slate-500 dark:text-white/55 underline underline-offset-2 hover:text-slate-700 dark:hover:text-white/80 disabled:opacity-40";

function Papel({ n }: { n: Notificacao }) {
  const linha = explicacaoDoPapel(n);
  return linha ? <p data-testid="papel-do-convite" className="mt-0.5 text-[11px] leading-snug text-cyan-800/80 dark:text-cyan-100/70">{linha}</p> : null;
}

export default function PopupNotificacoes() {
  const { filaDoPopup: fila, ocupado, erro, responder, verDepois, aceitarTodas, ancora } = useNotificacoes();
  const [pos, setPos] = useState<Posicao>(null);
  const [aceitando, setAceitando] = useState(false);
  const n = fila[0] ?? null;

  const medir = useCallback(() => {
    setPos(posicaoAoLado(ancora?.isConnected ? ancora.getBoundingClientRect() : null, window.innerHeight, window.innerWidth));
  }, [ancora]);
  useSeguirAncora(ancora, !!n, medir);

  const visivel = !!n && !!pos;
  useEffect(() => {
    if (!visivel) return;
    // durante o "Aceitar todos", Esc não vale: os que faltam seriam aceitos mesmo assim
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape" && !aceitando) verDepois(fila); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [visivel, fila, verDepois, aceitando]);

  if (!n || !pos) return null;
  const varias = fila.length > 1;
  const todas = async () => { setAceitando(true); try { await aceitarTodas(fila); } finally { setAceitando(false); } };

  return (
    <div role="dialog" aria-live="polite" aria-label={varias ? tituloDaFila(fila.length) : "Nova notificação"} data-testid="popup-notificacao"
      style={{ top: pos.top, left: pos.left }}
      className="fixed z-[70] w-[300px] max-h-[calc(100vh-24px)] overflow-y-auto rounded-2xl border border-cyan-400/50 bg-white dark:bg-[#0f1630] p-3 shadow-[0_18px_50px_-20px_rgba(37,99,235,0.55)] dark:shadow-[0_18px_50px_-20px_rgba(0,0,0,0.85)] transition-[top,left] duration-200 ease-out motion-reduce:transition-none">
      {pos.seta && <span aria-hidden className="absolute -left-[7px] top-[26px] h-3 w-3 rotate-45 border-b border-l border-cyan-400/50 bg-white dark:bg-[#0f1630]" />}

      {varias ? (
        <>
          <p className="text-[13px] font-black text-slate-900 dark:text-white">{tituloDaFila(fila.length)}</p>
          <ul className="mt-2 flex flex-col gap-2" data-testid="fila-do-popup">
            {fila.map((x) => (
              <li key={x.chave} className="flex items-start gap-2 rounded-xl bg-cyan-500/[0.06] p-2">
                <AgentAvatar src={x.pessoa.avatar} nome={x.pessoa.nome} size={26} />
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-black uppercase tracking-widest text-cyan-700 dark:text-cyan-300">{ROTULO_ORIGEM[x.origem]}</p>
                  <p className="text-[12px] leading-snug text-slate-900 dark:text-white">{x.texto}</p>
                  <Papel n={x} />
                  <div className="mt-1.5 flex items-center gap-1">
                    <button type="button" onClick={() => void responder(x, true)} disabled={ocupado === x.chave || aceitando}
                      aria-label={`Aceitar: ${x.texto}`} className="min-h-[30px] px-2.5 rounded-lg text-[11.5px] font-bold border border-blue-600/40 text-blue-700 dark:border-cyan-300/40 dark:text-cyan-200 disabled:opacity-40">Aceitar</button>
                    <button type="button" onClick={() => void responder(x, false)} disabled={ocupado === x.chave || aceitando}
                      aria-label={`Recusar: ${x.texto}`} className="min-h-[30px] px-2 rounded-lg text-[11.5px] font-semibold text-slate-600 dark:text-white/70 hover:bg-slate-500/10 dark:hover:bg-white/10 disabled:opacity-40">Recusar</button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-2.5 flex items-center gap-1.5">
            <button type="button" onClick={() => void todas()} disabled={aceitando || !!ocupado} className={BOTAO_PRINCIPAL}>Aceitar todos</button>
            <button type="button" onClick={() => verDepois(fila)} disabled={aceitando} className={LINK}>Ver depois</button>
          </div>
        </>
      ) : (
        <>
          <div className="flex items-start gap-2.5">
            <AgentAvatar src={n.pessoa.avatar} nome={n.pessoa.nome} size={32} />
            <div className="min-w-0 flex-1">
              <p className="text-[10.5px] font-black uppercase tracking-widest text-cyan-700 dark:text-cyan-300">{ROTULO_ORIGEM[n.origem]}</p>
              <p className="text-[12.5px] leading-snug text-slate-900 dark:text-white">{n.texto}</p>
              <Papel n={n} />
            </div>
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <button type="button" onClick={() => void responder(n, true, { abrir: true })} disabled={ocupado === n.chave} className={BOTAO_PRINCIPAL}>{rotuloAceitar(n)}</button>
            <button type="button" onClick={() => void responder(n, false)} disabled={ocupado === n.chave} className={BOTAO_DISCRETO}>Recusar</button>
            <button type="button" onClick={() => verDepois(n)} className={LINK}>Ver depois</button>
          </div>
        </>
      )}
      {erro && <p role="alert" data-testid="erro-do-popup" className="mt-2 text-[11.5px] leading-snug text-red-600 dark:text-red-300">{erro}</p>}
    </div>
  );
}
