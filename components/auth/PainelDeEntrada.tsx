import type { ReactNode } from "react";
import ZaeonLogo from "@/components/main/ZaeonLogo";

/** O painel de vidro do /login, para as telas da ponte de login do app (mesma cara: quem chega não sente que trocou de produto). */
export default function PainelDeEntrada({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="relative min-h-screen flex items-center justify-center p-4 overflow-hidden bg-white dark:bg-[#030014]">
      <div aria-hidden className="pointer-events-none absolute -top-40 -left-32 w-[36rem] h-[36rem] rounded-full bg-cyan-400/10 dark:bg-cyan-500/10 blur-[120px]" />
      <div aria-hidden className="pointer-events-none absolute -bottom-48 -right-32 w-[32rem] h-[32rem] rounded-full bg-indigo-400/10 dark:bg-indigo-500/10 blur-[120px]" />
      <main className="relative w-full max-w-md rounded-[32px] overflow-hidden backdrop-blur-2xl bg-white/40 dark:bg-cyan-950/10 border border-slate-200 dark:border-white/10 shadow-[0_25px_50px_-12px_rgba(0,0,0,0.1)]">
        <div className="p-8 flex flex-col gap-5 text-center">
          <span className="inline-flex self-center" style={{ filter: "drop-shadow(0 0 12px rgba(34,211,238,0.45))" }}>
            <ZaeonLogo aiState="idle" className="w-16 h-16" />
          </span>
          <h1 className="text-xl font-black text-slate-900 dark:text-white">{titulo}</h1>
          {children}
        </div>
      </main>
    </div>
  );
}

export const TEXTO = "text-[13px] text-slate-700 dark:text-white/80 leading-relaxed";
export const TEXTO_MENOR = "text-[12px] text-slate-600 dark:text-white/60 leading-relaxed";
export const BOTAO = `w-full min-h-[44px] bg-black dark:bg-white text-white dark:text-black text-[13px] font-bold py-3.5 rounded-full
  hover:scale-[1.02] transition-transform shadow-md disabled:opacity-50 disabled:hover:scale-100 disabled:cursor-not-allowed
  focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400`;
export const BOTAO_LEVE = `w-full min-h-[44px] rounded-full py-3 text-[13px] font-bold transition-colors text-slate-800 dark:text-white
  bg-white/50 hover:bg-white/80 dark:bg-white/[0.03] dark:hover:bg-white/[0.08] border border-slate-200 dark:border-white/10
  focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400`;
export const ALERTA = "text-[12px] font-bold text-red-600 dark:text-red-300 bg-red-500/10 border border-red-500/25 rounded-2xl px-4 py-3 leading-relaxed";
