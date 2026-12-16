"use client";
/**
 * #981 — as figurinhas dos agentes da Zaeon na tela (lib/mensagens/emojisAgentes).
 * - Figurinha: a imagem (96×96, fundo transparente), com o nome para o leitor de tela ("Aura: adorei").
 * - TextoComFigurinhas: o texto da mensagem com os códigos (`:aura-adorei:`) trocados pelas figurinhas, do tamanho da
 *   letra; mensagem só com 1 a 3 figurinhas mostra as figurinhas grandes, como no WhatsApp.
 * - ReacaoVisual: o emoji da reação — o de sempre (👍) ou a figurinha do agente.
 * As imagens só baixam quando aparecem (loading="lazy").
 */
import { useMemo } from "react";
import { emojiAgente, partesDoTexto, soFigurinhas, type EmojiAgente } from "@/lib/mensagens/emojisAgentes";

export function Figurinha({ emoji, tam, className = "" }: { emoji: EmojiAgente; tam: number; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img data-figurinha={emoji.codigo} src={emoji.src} alt={emoji.rotulo} title={emoji.rotulo} width={tam} height={tam}
      loading="lazy" decoding="async" draggable={false} className={`inline-block select-none object-contain ${className}`} style={{ width: tam, height: tam }} />
  );
}

/** tamanho no meio do texto (a linha é de 15px com leading-relaxed) e sozinha na mensagem */
export const TAM_NO_TEXTO = 22;
export const TAM_GRANDE = 64;

export function TextoComFigurinhas({ texto }: { texto: string }) {
  const partes = useMemo(() => partesDoTexto(texto), [texto]);
  if (!partes.some((p) => p.tipo === "figurinha")) return <span className="whitespace-pre-wrap">{texto}</span>;
  if (soFigurinhas(texto)) {
    return (
      <span data-so-figurinhas="" className="flex flex-wrap items-center gap-1 py-0.5">
        {partes.flatMap((p, i) => (p.tipo === "figurinha" ? [<Figurinha key={i} emoji={p.emoji} tam={TAM_GRANDE} />] : []))}
      </span>
    );
  }
  return (
    <span className="whitespace-pre-wrap">
      {partes.map((p, i) => (p.tipo === "texto" ? <span key={i}>{p.texto}</span>
        : <Figurinha key={i} emoji={p.emoji} tam={TAM_NO_TEXTO} className="mx-px align-[-0.3em]" />))}
    </span>
  );
}

/** só troca os códigos por figurinhas pequenas, no meio de outro texto (trecho respondido, Escritório) */
export function TextoInline({ texto, tam = TAM_NO_TEXTO }: { texto: string; tam?: number }) {
  const partes = useMemo(() => partesDoTexto(texto), [texto]);
  return <>{partes.map((p, i) => (p.tipo === "texto" ? <span key={i}>{p.texto}</span> : <Figurinha key={i} emoji={p.emoji} tam={tam} className="mx-px align-[-0.3em]" />))}</>;
}

/** o emoji da reação: o de sempre ou a figurinha do agente */
export function ReacaoVisual({ emoji, tam = 18 }: { emoji: string; tam?: number }) {
  const e = emojiAgente(emoji);
  return e ? <Figurinha emoji={e} tam={tam} /> : <span aria-hidden>{emoji}</span>;
}

/** o nome da reação para o leitor de tela ("👍" ou "Aura: adorei") */
export const nomeDaReacao = (emoji: string): string => emojiAgente(emoji)?.rotulo ?? emoji;
