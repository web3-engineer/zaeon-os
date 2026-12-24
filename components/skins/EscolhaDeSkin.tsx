"use client";
/**
 * EscolhaDeSkin — trocar as cores sem sair da Sala de Estudo. É a MESMA escolha de Configurações (lib/skins/preferencia):
 * vale na hora no laboratório inteiro, fica neste navegador e sobe para a conta. Esc ou clicar fora fecha.
 */
import { useEffect, useRef, useState } from "react";
import { Check, Palette } from "lucide-react";
import { SKINS, SKINS_ID, SKIN_PADRAO, type SkinId } from "@/lib/skins/paletas";
import { EVT_SKIN, escolherSkin, lerSkinLocal } from "@/lib/skins/preferencia";
import { C } from "@/components/estudo/estilo";

export default function EscolhaDeSkin({ className, abre }: { className: string; /** para onde o cardápio abre */ abre: string }) {
  const [aberto, setAberto] = useState(false);
  const [skin, setSkin] = useState<SkinId>(SKIN_PADRAO);
  const caixa = useRef<HTMLDivElement>(null), botao = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const ler = () => setSkin(lerSkinLocal());
    ler();
    window.addEventListener(EVT_SKIN, ler); window.addEventListener("storage", ler);
    return () => { window.removeEventListener(EVT_SKIN, ler); window.removeEventListener("storage", ler); };
  }, []);
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => { if (e.target instanceof Node && !caixa.current?.contains(e.target)) setAberto(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { setAberto(false); botao.current?.focus(); } };
    document.addEventListener("pointerdown", fora); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", fora); document.removeEventListener("keydown", esc); };
  }, [aberto]);
  return (
    <div ref={caixa} className="relative">
      <button ref={botao} type="button" onClick={() => setAberto((v) => !v)} aria-haspopup="true" aria-expanded={aberto} aria-label="Cores da sala" title="Cores da sala" className={className}
        style={{ borderColor: aberto ? C.ambar : C.fio, color: aberto ? C.ambarTexto : C.suave, background: C.folha }}>
        <Palette className="h-4 w-4" aria-hidden />
      </button>
      {aberto && (
        <div className={`absolute z-50 w-[200px] rounded-[10px] border p-1.5 shadow-[0_18px_40px_-16px_rgba(0,0,0,.8)] ${abre}`} style={{ borderColor: C.fio, background: C.folha }}>
          <p className="px-2 pb-1 pt-0.5 text-[12px]" style={{ color: C.suave }}>Cores da sala</p>
          <div role="radiogroup" aria-label="Cores da sala">
            {SKINS_ID.map((id) => (
              <button key={id} type="button" role="radio" aria-checked={skin === id} onClick={() => setSkin(escolherSkin(id))}
                className="z-foco z-alvo flex w-full items-center gap-2.5 rounded-[6px] px-2 py-1.5 text-left text-[13px]" style={{ color: C.tinta }}>
                <span aria-hidden className="h-4 w-4 shrink-0 rounded-full border" style={{ background: SKINS[id].amostra, borderColor: C.fio }} />
                <span className="min-w-0 flex-1 truncate">{SKINS[id].nome}</span>
                {skin === id && <Check className="h-3.5 w-3.5 shrink-0" style={{ color: C.ambarTexto }} aria-hidden />}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
