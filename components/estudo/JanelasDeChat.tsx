"use client";
/**
 * JanelasDeChat — as janelinhas de conversa direta da Sala de Estudo, no canto de baixo, estilo o chat do Facebook (e do
 * widget antigo do lounge): barra com foto, nome, bolinha verde, selo de não lidas, "–" e "×"; aberta, a conversa das
 * Mensagens (a MESMA da aba Mensagens). Minimizada não monta a Conversa (montada, ela marcaria como lida sem a pessoa
 * ver). #947 PR 2: segue o tema, como a sala (antes ficava sempre escura, com a classe `dark`). Lado a lado, a mais
 * nova na ponta direita; só cabem as que a largura da tela comporta (as mais novas); em tela estreita, só a mais nova, e
 * nenhuma enquanto a conversa da Aura (tela cheia no celular) está aberta, para não cobrir onde se escreve.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Minus, X } from "lucide-react";
import Conversa from "@/components/mensagens/Conversa";
import type { ChatDaSala } from "./useChatDaSala";
import { Foto } from "./GenteDoEstudo";
import { C, LETRA } from "./estilo";
import { escalaDe, naSala } from "@/lib/estudo/telaGrande";
import { useFecharNoVoltar } from "@/lib/ui/useFecharNoVoltar";

export const LARGURA_JANELA = 320;
const ALTURA_JANELA = 440, VAO = 12;

export const LARGURA_ESTREITA = 700;

/**
 * #947 PR 2: a altura da janela aberta conta a partir do QUADRO da sala, não da tela. O quadro tem blur no fundo, e
 * isso faz o `fixed` daqui ficar preso nele: com `100vh`, no celular deitado (quadro de ~230 px) a janela passava do
 * topo do quadro e a barra com o nome e o × ficava cortada — sem jeito de fechar. `100%` é o quadro (ou a tela, se
 * não houver quadro), e os 56 px deixam o cabeçalho do estudo à vista.
 */
export const alturaAberta = `min(${ALTURA_JANELA}px, calc(100% - 56px))`;

/** quantas janelas cabem lado a lado com `direita` px ocupados (ao menos 1; a tela estreita só mostra 1) */
export function quantasCabem(largura: number, direita: number): number {
  if (largura < LARGURA_ESTREITA) return 1;
  return Math.max(1, Math.floor((largura - direita - VAO) / (LARGURA_JANELA + VAO)));
}

export default function JanelasDeChat({ chat, direita = 16, auraAberta = false, auraGrande = false }: {
  /** a janela da Aura está expandida: cobre as outras, que voltam quando ela encolhe */
  auraGrande?: boolean;
  chat: ChatDaSala;
  /** px livres à direita (a coluna da conversa da Aura) */
  direita?: number;
  /** a conversa da Aura está aberta (no celular ela ocupa a tela: as janelinhas saem da frente) */
  auraAberta?: boolean;
}) {
  const [largura, setLargura] = useState(1280) /* a de verdade vem no efeito: o 1º desenho tem que ser igual ao do servidor */;
  useEffect(() => {
    const ver = () => setLargura(naSala(window.innerWidth, escalaDe(document.querySelector(".z-sala"))));
    ver(); window.addEventListener("resize", ver);
    return () => window.removeEventListener("resize", ver);
  }, []);
  const estreita = largura < LARGURA_ESTREITA;
  const pessoa = useMemo(() => new Map(chat.gente.map((p) => [p.userId, p])), [chat.gente]);
  const lista = chat.janelas.filter((j) => pessoa.has(j.userId));
  const vistas = !chat.ligado || (estreita && auraAberta) || auraGrande ? [] : lista.slice(-quantasCabem(largura, direita));
  // o hook precisa saber quais janelas abertas estão NA TELA (as que não couberam recebem o aviso e o selo)
  const chaveNaTela = vistas.filter((j) => j.aberta).map((j) => j.userId).join(",");
  const { naTela, lida } = chat;
  useEffect(() => { naTela(chaveNaTela ? chaveNaTela.split(",") : []); }, [naTela, chaveNaTela]);
  // celular: a janela aberta cobre boa parte da tela; o ◀ do aparelho a minimiza, em vez de sair da sala
  const abertaNoCelular = estreita ? vistas.find((j) => j.aberta)?.userId : undefined;
  useFecharNoVoltar(!!abertaNoCelular, () => { if (abertaNoCelular) chat.minimizar(abertaNoCelular); });
  if (!chat.ligado || (!vistas.length && !chat.erro)) return null;

  return (
    <div style={{ fontFamily: LETRA }}>
      {chat.erro && (
        <div role="alert" className="fixed bottom-3 z-[60] rounded-[4px] border px-3 py-2 text-[13px]" style={{ right: direita, borderColor: C.ambar, background: C.folha, color: C.ambarTexto }}>{chat.erro}</div>
      )}
      {vistas.map((j, i) => {
        const p = pessoa.get(j.userId)!, item = chat.itens[j.userId], n = chat.naoLidas[j.userId] ?? 0, on = chat.online.has(j.userId);
        // a última da lista (a aberta por último) fica na ponta direita
        const pos = vistas.length - 1 - i;
        const right = estreita ? 8 : direita + pos * (LARGURA_JANELA + VAO);
        return (
          <section key={j.userId} aria-label={`Conversa com ${p.nome}`} data-janela={j.userId} data-aberta={j.aberta}
            className="fixed bottom-0 z-[55] flex flex-col overflow-hidden rounded-t-[10px] border border-b-0 shadow-[0_-12px_40px_-16px_rgba(0,0,0,.75)]"
            style={{ right, width: estreita ? "calc(100% - 16px)" : LARGURA_JANELA, height: j.aberta ? alturaAberta : undefined, borderColor: C.fio, background: C.fundo }}>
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
                  <span className="grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[11px] font-bold tabular-nums" style={{ background: C.ambar, color: C.sobre }}>{n > 99 ? "99+" : n}</span>
                )}
              </button>
              {j.aberta && (
                <button type="button" onClick={() => chat.minimizar(j.userId)} aria-label="Minimizar" title="Minimizar" className="z-foco z-icone grid h-8 w-8 place-items-center rounded-[4px]" style={{ color: C.suave }}>
                  <Minus className="h-4 w-4" aria-hidden />
                </button>
              )}
              <button type="button" onClick={() => chat.fechar(j.userId)} aria-label={`Fechar a conversa com ${p.nome}`} title="Fechar" className="z-foco z-icone grid h-8 w-8 place-items-center rounded-[4px]" style={{ color: C.suave }}>
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
            {j.aberta && (
              <div className="min-h-0 flex-1">
                {chat.conversaDaPrevia ? chat.conversaDaPrevia(j.userId) : item
                  ? <ConversaDaJanela item={item} userId={j.userId} lida={lida} />
                  : <p className="py-8 text-center text-[13px]" style={{ color: C.suave }}>Abrindo a conversa…</p>}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

/** a Conversa com callbacks ESTÁVEIS: callback novo a cada render faria a Conversa refazer a assinatura do canal
 *  (e perder a mensagem que chegasse no meio) */
function ConversaDaJanela({ item, userId, lida }: { item: ChatDaSala["itens"][string]; userId: string; lida: ChatDaSala["lida"] }) {
  const onLida = useCallback(() => lida(userId), [lida, userId]);
  return <Conversa key={item.id} item={item} semCabecalho onLida={onLida} onMudou={nada} />;
}
const nada = () => undefined;
