"use client";
/**
 * PaineisMini — os painéis da Sala MINIMIZADOS (não somem: viram outra coisa).
 *   ArvoreMini   — a coluna de engrenagens: só módulos e lições, ligados por um trilho com faíscas (aceso do feito até
 *                  o agora). Em cima, "2/8": em que etapa a pessoa está; só a engrenagem dela (e a do módulo) gira. Passar o mouse/focar mostra "1.1 Crânio"; clicar escolhe a lição, sem abrir o painel.
 *   ConversaMini — a tira da conversa: ✦ (abre a conversa da Aura no normal), as fotos de quem estuda junto (abrem o
 *                  chat direto) e o Compartilhar.
 */
import { useEffect, useRef, type ReactNode } from "react";
import { ChevronsRight, ChevronsLeft, Share2, Sparkles } from "lucide-react";
import { energiaSegue, primeiraLicao, trilhoMini, type EstadoLicao, type NoTrilho } from "@/lib/estudo/engrenagens";
import type { NoEstudo } from "@/lib/estudo/tipos";
import { EngrenagemCircuito } from "./EngrenagemCircuito";
import GenteDoEstudo from "./GenteDoEstudo";
import type { ChatDaSala } from "./useChatDaSala";
import { C, tom } from "./estilo";

const COR_FIO: Record<EstadoLicao, string> = { feita: tom(C.traco, 55), agora: "rgba(255,211,107,.62)", depois: tom(C.traco, 28) };
const TRECHO = 12;

export function ArvoreMini({ arvore, estadoDe, licao, onEscolher, onAbrir, topo }: {
  /** os jeitos de ver o estudo, em cima das engrenagens */
  topo?: ReactNode;
  arvore: readonly NoEstudo[];
  estadoDe(n: NoTrilho): EstadoLicao;
  /** a lição escolhida agora */
  licao: string | null;
  /** clicou numa lição (num módulo: a 1ª lição dele) */
  onEscolher(licaoId: string): void;
  /** volta o painel ao normal */
  onAbrir(): void;
}) {
  const itens = trilhoMini(arvore), licoes = itens.filter((n) => n.tipo === "licao");
  const etapa = licoes.findIndex((n) => n.id === licao), moduloDaqui = licao ? itens.slice(0, itens.findIndex((n) => n.id === licao)).findLast((n) => n.tipo === "modulo")?.id : undefined;
  // estudo comprido: a engrenagem de agora fica sempre à vista
  const daqui = useRef<HTMLLIElement>(null);
  useEffect(() => { daqui.current?.scrollIntoView?.({ block: "nearest" }); }, [licao]);
  const estados = itens.map(estadoDe);
  const primeiraDe = (moduloId: string) => { const m = arvore.find((x) => x.id === moduloId); return m ? primeiraLicao(m) : undefined; };
  return (
    <nav aria-label="Árvore do estudo (minimizada)" className="flex h-full flex-col items-center overflow-y-auto py-2">
      <button type="button" onClick={onAbrir} aria-label="Abrir a árvore" title="Abrir a árvore" className="z-foco mb-2 grid h-7 w-7 shrink-0 place-items-center rounded-[3px]" style={{ color: C.suave }}>
        <ChevronsRight className="h-4 w-4" aria-hidden />
      </button>
      {topo}
      {etapa >= 0 && <p aria-label={`Etapa ${etapa + 1} de ${licoes.length}`} title={`Etapa ${etapa + 1} de ${licoes.length}`} className="mb-2 text-[13px] font-bold tabular-nums" style={{ color: C.tinta }}>{etapa + 1}<span className="font-normal" style={{ color: C.suave }}>/{licoes.length}</span></p>}
      <ol className="flex flex-col items-center">
        {itens.map((n, i) => {
          const estado = estados[i], segue = energiaSegue(estados, i), modulo = n.tipo === "modulo", aqui = n.id === licao, gira = aqui || n.id === moduloDaqui;
          const alvo = modulo ? primeiraDe(n.id) : n.id;
          // a engrenagem é aria-hidden: o estado vai no nome (o leitor de tela diz "1.1 Crânio (feita)")
          const rotulo = `${n.numero} ${n.titulo} (${estado})`;
          return (
            <li key={n.id} ref={aqui ? daqui : undefined} className="flex flex-col items-center">
              <button type="button" aria-label={rotulo} title={rotulo} aria-current={n.id === licao ? "step" : undefined} disabled={!alvo}
                onClick={() => { if (alvo) onEscolher(alvo); }}
                className="z-foco grid place-items-center rounded-full p-0.5"
                style={{ outline: n.id === licao ? `1px solid ${C.ambar}` : undefined, outlineOffset: 1 }}>
                <EngrenagemCircuito estado={estado} tipo={modulo ? "modulo" : "licao"} gira={gira} tam={modulo ? 28 : aqui ? 24 : 17} numero={modulo ? n.numero : undefined} sentido={i % 2 ? -1 : 1} />
              </button>
              {segue && (
                <span aria-hidden className="relative block" style={{ height: TRECHO, borderLeft: `1.4px ${segue === "depois" ? "dotted" : "solid"} ${COR_FIO[segue]}` }}>
                  {segue === "agora" && (
                    <span className="absolute" style={{ left: -0.7, top: 0, color: C.ambarTexto, ["--z-trilho" as string]: `path("M0 0 L0 ${TRECHO}")`, ["--z-dur" as string]: "1s" }}>
                      <span className="z-faisca" />
                    </span>
                  )}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function ConversaMini({ chat, onAbrir, onCompartilhar }: {
  chat?: ChatDaSala;
  onAbrir(): void;
  /** só quem pode administrar o estudo */
  onCompartilhar?: () => void;
}) {
  return (
    <div className="flex h-full flex-col items-center gap-3 py-2">
      {/* « + ✦ num botão só: volta a conversa da Aura ao normal */}
      <button type="button" onClick={onAbrir} aria-label="Abrir a conversa da Aura" title="Abrir a conversa da Aura" className="z-foco flex flex-col items-center gap-1.5 rounded-[3px] py-1">
        <ChevronsLeft className="h-4 w-4" aria-hidden style={{ color: C.suave }} />
        <span className="grid h-8 w-8 place-items-center rounded-full border" style={{ borderColor: C.fio, color: C.traco }}><Sparkles className="h-4 w-4" aria-hidden /></span>
      </button>
      {chat && chat.gente.length > 0 && (
        <div className="border-t pt-3" style={{ borderColor: C.linha }}>
          <GenteDoEstudo gente={chat.gente} online={chat.online} naoLidas={chat.naoLidas} podeConversar={chat.ligado} onAbrir={(u) => void chat.abrir(u)} vertical />
        </div>
      )}
      {onCompartilhar && (
        <button type="button" onClick={onCompartilhar} aria-label="Compartilhar" title="Compartilhar" className="z-foco mt-auto grid h-8 w-8 place-items-center rounded-[3px]" style={{ color: C.suave }}>
          <Share2 className="h-4 w-4" aria-hidden />
        </button>
      )}
    </div>
  );
}
