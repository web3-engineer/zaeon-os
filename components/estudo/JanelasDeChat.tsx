"use client";
/**
 * JanelasDeChat — as janelinhas de conversa direta da Sala de Estudo, no canto de baixo, estilo o chat do Facebook (e do
 * widget antigo do lounge): barra com foto, nome, bolinha verde, selo de não lidas, "–" e "×"; aberta, a conversa das
 * Mensagens (a MESMA da aba Mensagens). Minimizada não monta a Conversa (montada, ela marcaria como lida sem a pessoa
 * ver). Sempre no modo escuro (classe `dark`), para combinar com a sala mesmo com o app claro. Lado a lado, a mais
 * nova na ponta direita; em tela estreita, só a mais nova.
 */
import { useEffect, useState } from "react";
import { Minus, X } from "lucide-react";
import Conversa from "@/components/mensagens/Conversa";
import type { ChatDaSala } from "./useChatDaSala";
import { Foto } from "./GenteDoEstudo";
import { C, LETRA } from "./estilo";

export const LARGURA_JANELA = 320;
const ALTURA_JANELA = 440, VAO = 12;

export default function JanelasDeChat({ chat, direita = 16 }: { chat: ChatDaSala; /** px livres à direita (a coluna da conversa da Aura) */ direita?: number }) {
  const [estreita, setEstreita] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia?.("(max-width: 699px)");
    if (!mq) return;
    const ver = () => setEstreita(mq.matches);
    ver(); mq.addEventListener?.("change", ver);
    return () => mq.removeEventListener?.("change", ver);
  }, []);
  if (!chat.ligado) return null;
  const pessoa = new Map(chat.gente.map((p) => [p.userId, p]));
  const lista = chat.janelas.filter((j) => pessoa.has(j.userId));
  const vistas = estreita ? lista.slice(-1) : lista;
  if (!vistas.length && !chat.erro) return null;

  return (
    <div className="dark" style={{ fontFamily: LETRA }}>
      {chat.erro && (
        <div role="alert" className="fixed bottom-3 z-[60] rounded-[4px] border px-3 py-2 text-[13px]" style={{ right: direita, borderColor: C.ambar, background: C.folha, color: C.ambar }}>{chat.erro}</div>
      )}
      {vistas.map((j, i) => {
        const p = pessoa.get(j.userId)!, item = chat.itens[j.userId], n = chat.naoLidas[j.userId] ?? 0, on = chat.online.has(j.userId);
        // a última da lista (a aberta por último) fica na ponta direita
        const pos = vistas.length - 1 - i;
        const right = estreita ? 8 : direita + pos * (LARGURA_JANELA + VAO);
        return (
          <section key={j.userId} aria-label={`Conversa com ${p.nome}`} data-janela={j.userId} data-aberta={j.aberta}
            className="fixed bottom-0 z-[55] flex flex-col overflow-hidden rounded-t-[10px] border border-b-0 shadow-[0_-12px_40px_-16px_rgba(0,0,0,.75)]"
            style={{ right, width: estreita ? "calc(100vw - 16px)" : LARGURA_JANELA, height: j.aberta ? `min(${ALTURA_JANELA}px, calc(100vh - 80px))` : undefined, borderColor: C.fio, background: C.fundo }}>
            <div className="flex h-11 shrink-0 items-center gap-2 border-b pl-2 pr-1" style={{ borderColor: C.linha, background: C.folha }}>
              <button type="button" onClick={() => chat.alternar(j.userId)} aria-expanded={j.aberta}
                aria-label={j.aberta ? `Minimizar a conversa com ${p.nome}` : `Abrir a conversa com ${p.nome}${n ? ` (${n} novas)` : ""}`}
                className="z-foco flex min-w-0 flex-1 items-center gap-2 rounded-[4px] py-1 text-left">
                <span className="relative">
                  <Foto p={p} tam={26} />
                  {on && <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2" style={{ background: C.verde, borderColor: C.folha }} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px] font-semibold" style={{ color: C.tinta }}>{p.nome}</span>
                  <span className="block text-[11px]" style={{ color: C.suave }}>{on ? "estudando agora" : "fora do estudo"}</span>
                </span>
                {n > 0 && !j.aberta && (
                  <span className="grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[11px] font-bold tabular-nums" style={{ background: C.ambar, color: C.fundo }}>{n > 99 ? "99+" : n}</span>
                )}
              </button>
              {j.aberta && (
                <button type="button" onClick={() => chat.minimizar(j.userId)} aria-label="Minimizar" title="Minimizar" className="z-foco grid h-8 w-8 place-items-center rounded-[4px]" style={{ color: C.suave }}>
                  <Minus className="h-4 w-4" aria-hidden />
                </button>
              )}
              <button type="button" onClick={() => chat.fechar(j.userId)} aria-label={`Fechar a conversa com ${p.nome}`} title="Fechar" className="z-foco grid h-8 w-8 place-items-center rounded-[4px]" style={{ color: C.suave }}>
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
            {j.aberta && (
              <div className="min-h-0 flex-1">
                {item
                  ? <Conversa key={item.id} item={item} semCabecalho onLida={() => chat.lida(j.userId)} onMudou={() => undefined} />
                  : <p className="py-8 text-center text-[13px]" style={{ color: C.suave }}>Abrindo a conversa…</p>}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
