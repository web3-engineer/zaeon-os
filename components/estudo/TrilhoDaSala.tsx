"use client";
/**
 * TrilhoDaSala — a barra vertical fina na beira direita da sala, colada na conversa da IA (só no computador): tudo o
 * que antes ocupava o cabeçalho mora aqui, um embaixo do outro —
 *   ✦  a conversa da Aura (abre/fecha; minimizada, volta ao normal)
 *   +  criar um artefato na lição (bloco de notas, lista, tabela, diagrama, código) ou pedir "outra coisa" pra Aura
 *   as fotos de quem estuda junto (abrem o chat direto)
 *   as cores da sala (a skin da pessoa) e Compartilhar (embaixo; só quem administra)
 * No celular a barra não existe: o cabeçalho continua com as fotos, o Compartilhar e a Conversa.
 */
import { useEffect, useRef, useState } from "react";
import { Plus, Share2, Sparkles, X } from "lucide-react";
import { ARTEFATOS, pedidoParaAura, type ModeloArtefato } from "@/lib/estudo/artefatos";
import EscolhaDeSkin from "@/components/skins/EscolhaDeSkin";
import GenteDoEstudo from "./GenteDoEstudo";
import type { ChatDaSala } from "./useChatDaSala";
import { C, ICONE } from "./estilo";

export function TrilhoDaSala({ chat, auraAberta, onAura, criar, onCompartilhar }: {
  chat?: ChatDaSala;
  /** a conversa da Aura está aberta (normal ou grande) */
  auraAberta: boolean;
  onAura(): void;
  /** quem escreve no estudo e tem onde criar (a lição aberta); sem isso o "+" não aparece */
  criar?: { onCriar(m: ModeloArtefato): void; onPedir(texto: string): void };
  onCompartilhar?: () => void;
}) {
  return (
    <nav aria-label="Barra da sala" className="hidden w-12 shrink-0 flex-col items-center gap-3 border-l py-3 md:flex" style={{ borderColor: C.linha, background: C.fundo }}>
      <button type="button" onClick={onAura} aria-pressed={auraAberta} aria-label={auraAberta ? "Fechar a conversa da Aura" : "Abrir a conversa da Aura"} title="Conversa da Aura"
        className="z-foco grid h-8 w-8 place-items-center rounded-full border" style={{ borderColor: auraAberta ? C.ambar : C.fio, color: auraAberta ? C.ambarTexto : C.traco }}>
        <Sparkles className="h-4 w-4" aria-hidden />
      </button>
      {criar && <MenuCriar {...criar} />}
      {chat && chat.gente.length > 0 && (
        <div className="border-t pt-3" style={{ borderColor: C.linha }}>
          <GenteDoEstudo gente={chat.gente} online={chat.online} naoLidas={chat.naoLidas} podeConversar={chat.ligado} onAbrir={(u) => void chat.abrir(u)} vertical />
        </div>
      )}
      <div className="mt-auto"><EscolhaDeSkin className="z-foco grid h-8 w-8 place-items-center rounded-full border" abre="bottom-0 right-full mr-2" /></div>
      {onCompartilhar && (
        <button type="button" onClick={onCompartilhar} aria-label="Compartilhar" title="Compartilhar" className="z-foco grid h-8 w-8 place-items-center rounded-[3px]" style={{ color: C.suave }}>
          <Share2 className="h-4 w-4" aria-hidden />
        </button>
      )}
    </nav>
  );
}

/** o "+": o cardápio abre à esquerda da barra; Esc ou clicar fora fecha */
export function MenuCriar({ onCriar, onPedir }: { onCriar(m: ModeloArtefato): void; onPedir(texto: string): void }) {
  const [aberto, setAberto] = useState(false);
  const [outra, setOutra] = useState("");
  const caixa = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => { if (e.target instanceof Node && !caixa.current?.contains(e.target) && !botao.current?.contains(e.target)) setAberto(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { setAberto(false); botao.current?.focus(); } };
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", fora); document.removeEventListener("keydown", esc); };
  }, [aberto]);
  const pedido = pedidoParaAura(outra);
  const pedir = () => { if (!pedido) return; onPedir(pedido); setOutra(""); setAberto(false); };
  return (
    <div className="relative">
      <button ref={botao} type="button" onClick={() => setAberto((v) => !v)} aria-haspopup="menu" aria-expanded={aberto} aria-label="Criar na lição" title="Criar na lição"
        className="z-foco grid h-8 w-8 place-items-center rounded-full border" style={{ borderColor: aberto ? C.ambar : C.fio, color: aberto ? C.ambarTexto : C.tinta }}>
        {aberto ? <X className="h-4 w-4" aria-hidden /> : <Plus className="h-4 w-4" aria-hidden />}
      </button>
      {aberto && (
        <div ref={caixa} className="absolute right-full top-0 z-50 mr-2 w-[260px] rounded-[4px] border p-1.5 shadow-[0_18px_40px_-16px_rgba(0,0,0,.8)]" style={{ borderColor: C.fio, background: C.folha }}>
          <p className="px-2 pb-1 pt-0.5 text-[12px]" style={{ color: C.suave }}>Criar nesta lição</p>
          <div role="menu" aria-label="Criar nesta lição">
            {ARTEFATOS.map((m) => {
              const Ic = ICONE[m.tipo];
              return (
                <button key={m.id} type="button" role="menuitem" onClick={() => { setAberto(false); onCriar(m); }}
                  className="z-foco flex w-full items-center gap-2.5 rounded-[3px] px-2 py-1.5 text-left hover:bg-black/5 dark:hover:bg-white/5">
                  <Ic className="h-4 w-4 shrink-0" aria-hidden style={{ color: C.traco }} />
                  <span className="min-w-0">
                    <span className="block text-[13px]" style={{ color: C.tinta }}>{m.rotulo}</span>
                    <span className="block text-[11.5px]" style={{ color: C.apagado }}>{m.dica}</span>
                  </span>
                </button>
              );
            })}
          </div>
          <form className="mt-1 border-t px-1 pb-0.5 pt-2" style={{ borderColor: C.linha }} onSubmit={(e) => { e.preventDefault(); pedir(); }}>
            <label className="block px-1 text-[12px]" style={{ color: C.suave }} htmlFor="criar-outra">Outra coisa? A Aura cria</label>
            <div className="mt-1 flex gap-1.5">
              <input id="criar-outra" value={outra} onChange={(e) => setOutra(e.target.value)} placeholder="Ex.: um mapa mental, flashcards…" maxLength={400}
                className="min-w-0 flex-1 rounded-[3px] border bg-transparent px-2 py-1 text-[12.5px] outline-none" style={{ borderColor: C.linha, color: C.tinta }} />
              <button type="submit" disabled={!pedido} className="z-foco rounded-[3px] px-2 text-[12.5px] font-semibold disabled:opacity-40" style={{ background: C.ambar, color: C.sobre }}>Pedir</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
