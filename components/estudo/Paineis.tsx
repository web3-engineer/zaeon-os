"use client";
/**
 * Paineis — o que faz os painéis da Sala de Estudo mudarem de tamanho (computador):
 *   usePaineisSala  — o tamanho de cada painel, guardado por pessoa (localStorage `zaeon.sala.paineis`)
 *   BordaArrastavel — a alça fina na borda interna: arrastar (pointer events), setas ±16 px, duplo clique = normal
 *   BotoesTamanho   — minimizar · normal · expandir (aria-pressed)
 */
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { ChevronsLeft, ChevronsRight, Maximize2, RectangleVertical } from "lucide-react";
import { LIMIAR_MINI, MINI, PADRAO, PASSO_TECLADO, lerPaineis, type EstadoPaineis, type EstadoPainel, type Painel, type Tamanho } from "@/lib/estudo/paineis";
import { escalaDe, naSala } from "@/lib/estudo/telaGrande";
import { C } from "./estilo";

export const CHAVE_PAINEIS = "zaeon.sala.paineis";
/** cada conta tem a sua arrumação (duas pessoas no mesmo navegador não se sobrescrevem) */
export const chavePaineis = (eu: string | null | undefined) => `${CHAVE_PAINEIS}:${eu || "anon"}`;
const ler = (chave: string): EstadoPaineis => {
  try { return lerPaineis(localStorage.getItem(chave)); } catch { return PADRAO; /* armazenamento bloqueado */ }
};
const NOME: Record<Painel, string> = { arvore: "a árvore", conversa: "a conversa" };

export function usePaineisSala(eu?: string | null): { estado: EstadoPaineis; mudar(p: Painel, e: EstadoPainel): void } {
  const chave = chavePaineis(eu);
  const [estado, setEstado] = useState<EstadoPaineis>(PADRAO);
  // lido depois de montar (o servidor não tem localStorage: o 1º desenho é o padrão); outra aba mudou = acompanha
  useEffect(() => {
    setEstado(ler(chave));
    const outraAba = (e: StorageEvent) => { if (e.key === chave) setEstado(lerPaineis(e.newValue)); };
    window.addEventListener("storage", outraAba);
    return () => window.removeEventListener("storage", outraAba);
  }, [chave]);
  const mudar = useCallback((p: Painel, e: EstadoPainel) => {
    // mescla com o que está SALVO agora (outra aba pode ter mudado o outro painel), não com a memória desta aba.
    // Se o navegador não deixar gravar (modo privado, cota cheia), o tamanho vale só nesta visita — é só arrumação.
    const n = { ...ler(chave), [p]: e };
    try { localStorage.setItem(chave, JSON.stringify(n)); } catch { /* sem armazenamento */ }
    setEstado(n);
  }, [chave]);
  return { estado, mudar };
}

/**
 * a alça na borda INTERNA do painel (`lado`: em qual borda dele ela fica — a árvore tem a sua à direita, a conversa à
 * esquerda). Durante o arraste, `onArrastando(px)` mostra a largura ao vivo; ao soltar, `onSoltar(px)` decide.
 */
export function BordaArrastavel({ painel, lado, largura, max, onArrastando, onSoltar, onNormal }: {
  painel: Painel;
  lado: "direita" | "esquerda";
  largura: number;
  max: number;
  onArrastando(px: number | null): void;
  onSoltar(px: number): void;
  onNormal(): void;
}) {
  const inicio = useRef<{ x: number; w: number; /** a escala da sala (tela enorme) */ k: number } | null>(null);
  const ultimo = useRef(largura);
  const [ativa, setAtiva] = useState(false);
  const calcular = (x: number) => {
    const i = inicio.current!, dx = naSala(x - i.x, i.k);
    return Math.max(0, Math.min(max, lado === "direita" ? i.w + dx : i.w - dx));
  };
  const descer = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    // a captura pode falhar (ponteiro que já não está ativo): o arraste segue sem ela
    try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { /* sem captura */ }
    inicio.current = { x: e.clientX, w: largura, k: escalaDe(e.currentTarget) }; ultimo.current = largura;
    setAtiva(true);
  };
  const mover = (e: PointerEvent<HTMLDivElement>) => {
    if (!inicio.current) return;
    ultimo.current = calcular(e.clientX);
    onArrastando(ultimo.current);
  };
  const subir = () => {
    if (!inicio.current) return;
    inicio.current = null; setAtiva(false);
    onArrastando(null);
    onSoltar(ultimo.current);
  };
  const tecla = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const cresce = (lado === "direita") === (e.key === "ArrowRight");
    // minimizado: crescer volta ao normal de uma vez (16 px a mais ainda seria "mini"); encolher não faz nada
    if (largura < LIMIAR_MINI) { if (cresce) onNormal(); return; }
    onSoltar(Math.max(0, Math.min(max, largura + (cresce ? PASSO_TECLADO : -PASSO_TECLADO))));
  };
  return (
    <div
      role="separator" aria-orientation="vertical" tabIndex={0}
      aria-label={`Largura d${NOME[painel]} (setas mudam; duplo clique volta ao normal)`}
      aria-valuenow={Math.round(largura)} aria-valuemin={MINI[painel]} aria-valuemax={Math.round(max)}
      onPointerDown={descer} onPointerMove={mover} onPointerUp={subir} onPointerCancel={subir}
      onDoubleClick={onNormal} onKeyDown={tecla}
      className="z-borda group absolute inset-y-0 z-20 hidden w-2 cursor-col-resize touch-none md:block"
      style={{ [lado === "direita" ? "right" : "left"]: -4 }}
    >
      <span aria-hidden className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
        style={{ background: C.traco, opacity: ativa ? 1 : undefined, boxShadow: `0 0 6px ${C.traco}` }} />
    </div>
  );
}

export function BotoesTamanho({ painel, tamanho, onTamanho }: { painel: Painel; tamanho: Tamanho; onTamanho(t: Tamanho): void }) {
  const Mini = painel === "arvore" ? ChevronsLeft : ChevronsRight;
  const botoes: { t: Tamanho; rotulo: string; Icone: typeof Mini }[] = [
    { t: "mini", rotulo: `Minimizar ${NOME[painel]}`, Icone: Mini },
    { t: "normal", rotulo: `${NOME[painel][0].toUpperCase()}${NOME[painel].slice(1)} no tamanho normal`, Icone: RectangleVertical },
    { t: "expandido", rotulo: `Expandir ${NOME[painel]}`, Icone: Maximize2 },
  ];
  return (
    <div role="group" aria-label={`Tamanho d${NOME[painel]}`} className="hidden items-center gap-0.5 md:flex">
      {botoes.map(({ t, rotulo, Icone }) => (
        <button key={t} type="button" aria-label={rotulo} title={rotulo} aria-pressed={tamanho === t} onClick={() => onTamanho(t)}
          className="z-foco grid h-6 w-6 place-items-center rounded-[3px]"
          style={{ color: tamanho === t ? C.ambarTexto : C.apagado, background: tamanho === t ? "rgba(255,211,107,.08)" : undefined }}>
          <Icone className="h-3.5 w-3.5" aria-hidden />
        </button>
      ))}
    </div>
  );
}
