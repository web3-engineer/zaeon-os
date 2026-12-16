"use client";
/**
 * #981 — as figurinhas dos agentes da Zaeon na tela (lib/mensagens/emojisAgentes).
 * - Figurinha: a imagem (96×96, fundo transparente), com o nome para o leitor de tela ("Aura: adorei").
 * - TextoComFigurinhas: o texto da mensagem com os códigos (`:aura-adorei:`) trocados pelas figurinhas, do tamanho da
 *   letra; mensagem só com 1 a 3 figurinhas mostra as figurinhas grandes, como no WhatsApp.
 * - ReacaoVisual: o emoji da reação — o de sempre (👍) ou a figurinha do agente.
 * As imagens só baixam quando aparecem (loading="lazy").
 * #983: FigurinhaSolta — a mensagem que é só figurinha aparece grande e sem balão (Bolha), com a arte maior (srcGrande).
 */
import { useMemo } from "react";
import { emojiAgente, partesDoTexto, soFigurinhas, type EmojiAgente } from "@/lib/mensagens/emojisAgentes";

export function Figurinha({ emoji, tam, className = "", grande = false }: { emoji: EmojiAgente; tam: number; className?: string; grande?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img data-figurinha={emoji.codigo} src={grande ? emoji.srcGrande : emoji.src} alt={emoji.rotulo} title={emoji.rotulo} width={tam} height={tam}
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
        {partes.flatMap((p, i) => (p.tipo === "figurinha" ? [<Figurinha key={i} emoji={p.emoji} tam={TAM_GRANDE} grande />] : []))}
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

/**
 * #983: a figurinha mandada sozinha — grande (110px no celular, 130px no computador; 2 ou 3 juntas, das mensagens antigas,
 * ficam com 80/96px) e sem balão. Quem desenha a hora por cima é a Bolha.
 */
export function FigurinhaSolta({ emojis }: { emojis: EmojiAgente[] }) {
  const tam = emojis.length > 1 ? "h-20 w-20 sm:h-24 sm:w-24" : "h-[110px] w-[110px] sm:h-[130px] sm:w-[130px]";
  return (
    <span data-figurinha-solta="" className="flex flex-wrap items-end gap-1">
      {emojis.map((e, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={i} data-figurinha={e.codigo} src={e.srcGrande} alt={e.rotulo} title={e.rotulo} width={192} height={192}
          loading="lazy" decoding="async" draggable={false} className={`block select-none object-contain ${tam}`} />
      ))}
    </span>
  );
}
