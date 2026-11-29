"use client";
/**
 * SidebarLabSimulada — SÓ pra prévia /zz-estudo: imita a sidebar principal do laboratório (app/research-lab: vidro, trilho
 * de pills de 54 px que abre pra 264 px com o mouse em cima, por cima do conteúdo). Embaixo de "Sala de Estudos" fica
 * um LUGAR (slot) onde a sala desenha por portal — o mesmo mecanismo do BlueprintsSlot de verdade.
 * "Prender aberta" é uma proposta (a sidebar de hoje não prende).
 */
import { useRef, useState, type ReactNode } from "react";
import { Sparkles, BookOpen, Library, FlaskConical, FolderKanban, Building2, Store, User, Pin, PinOff } from "lucide-react";

export const SIDEBAR_FECHADA = 54, SIDEBAR_ABERTA = 264;

const BASE = "flex items-center gap-3 rounded-2xl border p-2 transition-colors";
const OCIOSO = "border-transparent text-white/45 hover:border-white/10 hover:bg-white/[0.07] hover:text-white/90";
const ATIVO = "border-white/30 bg-white/[0.16] text-white ring-1 ring-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.4),0_8px_18px_-8px_rgba(0,0,0,0.6)]";
const DESTAQUE = "border-cyan-300/30 bg-gradient-to-r from-violet-500/15 to-cyan-500/15 text-cyan-100";

function Item({ icone: Ic, nome, aberta, ativo, destaque }: { icone: typeof Sparkles; nome: string; aberta: boolean; ativo?: boolean; destaque?: boolean }) {
  return (
    <button type="button" className={`${BASE} ${ativo ? ATIVO : destaque ? DESTAQUE : OCIOSO} shrink-0 overflow-hidden ${aberta ? "w-full" : "w-[38px]"}`}>
      <Ic className="h-[18px] w-[18px] shrink-0" />
      <span className={`min-w-0 truncate text-[13px] font-bold tracking-tight transition-opacity duration-200 ${aberta ? "opacity-100" : "opacity-0"}`}>{nome}</span>
    </button>
  );
}

export default function SidebarLabSimulada({ presa, onPresa, onSlot }: { presa: boolean; onPresa: (v: boolean) => void; onSlot: (el: HTMLDivElement | null) => void }) {
  const [hover, setHover] = useState(false);
  const t = useRef<ReturnType<typeof setTimeout>>();
  const aberta = presa || hover;
  const entrar = () => { clearTimeout(t.current); t.current = setTimeout(() => setHover(true), 120); };
  const sair = () => { clearTimeout(t.current); t.current = setTimeout(() => setHover(false), 320); };
  const lugar: ReactNode = <div ref={onSlot} className={aberta ? "" : "hidden"} />;

  return (
    <nav
      onMouseEnter={entrar} onMouseLeave={sair}
      aria-label="Navegação do laboratório (simulada)"
      className="fixed left-4 top-4 z-[50] h-[calc(100vh-32px)] overflow-hidden rounded-[24px] border border-white/10 py-6 backdrop-blur-2xl"
      style={{ width: aberta ? SIDEBAR_ABERTA : SIDEBAR_FECHADA, transition: "width .22s cubic-bezier(.22,.61,.36,1)", background: "rgba(16,20,34,.72)", boxShadow: "0 12px 40px -12px rgba(0,0,0,.6)", fontFamily: "var(--font-tech), sans-serif" }}
    >
      <div className="flex h-full flex-col" style={{ width: SIDEBAR_ABERTA - 2 }}>
        <div className="no-scrollbar flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overflow-x-hidden px-[7px]">
          <Item icone={Sparkles} nome="Aura" aberta={aberta} />
          <Item icone={BookOpen} nome="Sala de Estudos" aberta={aberta} ativo />
          {lugar}
          <Item icone={Library} nome="Biblioteca" aberta={aberta} />
          <Item icone={FlaskConical} nome="Pesquisa" aberta={aberta} />
          <Item icone={FolderKanban} nome="Projetos" aberta={aberta} />
          <Item icone={Building2} nome="Escritório" aberta={aberta} />
        </div>
        <div className="mt-3 flex flex-col gap-3 px-[7px]">
          <Item icone={Store} nome="Marketplace" aberta={aberta} destaque />
          <Item icone={User} nome="Perfil" aberta={aberta} />
          <button type="button" onClick={() => onPresa(!presa)} aria-pressed={presa}
            className={`${BASE} ${presa ? ATIVO : OCIOSO} shrink-0 overflow-hidden ${aberta ? "w-full" : "w-[38px]"}`}>
            {presa ? <PinOff className="h-[18px] w-[18px] shrink-0" /> : <Pin className="h-[18px] w-[18px] shrink-0" />}
            <span className={`min-w-0 truncate text-[13px] font-bold tracking-tight ${aberta ? "opacity-100" : "opacity-0"}`}>{presa ? "Soltar a sidebar" : "Prender aberta"}</span>
          </button>
        </div>
      </div>
    </nav>
  );
}
