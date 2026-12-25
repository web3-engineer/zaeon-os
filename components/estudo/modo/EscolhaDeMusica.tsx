"use client";
/** EscolhaDeMusica — trocar a música de fundo da vista "Estudar", ou ficar sem. Esc ou clicar fora fecha. */
import { useEffect, useRef, useState } from "react";
import { Check, Music2 } from "lucide-react";
import { FAIXAS, type FaixaId } from "@/lib/audio/faixasDeEstudo";
import { C } from "../estilo";

export default function EscolhaDeMusica({ faixa, tocando, onEscolher, onSemMusica, className }: {
  faixa: FaixaId; tocando: boolean; onEscolher: (id: FaixaId) => void; onSemMusica: () => void; className: string;
}) {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null), botao = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => { if (e.target instanceof Node && !caixa.current?.contains(e.target)) setAberto(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { setAberto(false); botao.current?.focus(); } };
    document.addEventListener("pointerdown", fora); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", fora); document.removeEventListener("keydown", esc); };
  }, [aberto]);
  const linha = (id: string, nome: string, on: boolean, escolher: () => void) => (
    <button key={id} type="button" role="radio" aria-checked={on} onClick={escolher} className="z-foco z-alvo flex w-full items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-left text-[13.5px]" style={{ color: on ? C.ambarTexto : C.tinta }}>
      <span className="min-w-0 flex-1">{nome}</span>{on && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden />}
    </button>
  );
  return (
    <div ref={caixa} className="relative">
      <button ref={botao} type="button" onClick={() => setAberto((v) => !v)} aria-haspopup="true" aria-expanded={aberto} aria-label="Escolher a música" title="Escolher a música" className={className}
        style={{ borderColor: aberto ? C.ambar : C.fio, background: C.folha, color: aberto ? C.ambarTexto : C.suave }}>
        <Music2 className="h-4 w-4" aria-hidden />
      </button>
      {aberto && (
        <div role="radiogroup" aria-label="Música de fundo" className="absolute bottom-full left-0 z-50 mb-2 w-[190px] rounded-[10px] border p-1.5 shadow-[0_18px_40px_-16px_rgba(0,0,0,.8)]" style={{ borderColor: C.fio, background: C.folha }}>
          {FAIXAS.map((f) => linha(f.id, f.nome, tocando && faixa === f.id, () => onEscolher(f.id)))}
          {linha("sem", "Sem música", !tocando, onSemMusica)}
        </div>
      )}
    </div>
  );
}
