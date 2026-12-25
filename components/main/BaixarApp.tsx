"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Download, Monitor, Smartphone, TabletSmartphone, type LucideIcon } from "lucide-react";
import { BORDA, TituloSecao } from "@/components/layout/secao";
import { LANCAMENTOS, rotaDoDownload } from "@/lib/apps/downloads";
import { aparelhoDe, type Aparelho } from "@/lib/apps/aparelho";

/**
 * Seção "App" da página inicial: a Zaeon no Windows, no Android e no iPhone.
 *
 * - Windows: o instalador (.exe) do lançamento atual (lib/apps/downloads.ts).
 * - Android: o APK assinado do lançamento atual. O site reconhece a chave dele em public/.well-known/assetlinks.json,
 *   e é isso que faz o app abrir sem a barra de endereço. Sem lançamento, o cartão cai no passo a passo do Chrome.
 * - iPhone e iPad: não há app na App Store; o caminho é a Tela de Início do Safari.
 *
 * O cartão do aparelho de quem está lendo vem marcado. Isso só se sabe no navegador, depois de montar.
 */

const BOTAO =
  "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full px-5 text-[0.875rem] font-semibold transition-colors " +
  "bg-cyan-700 text-white hover:bg-cyan-800 dark:bg-cyan-400 dark:text-slate-950 dark:hover:bg-cyan-300 " +
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-500";

function Cartao({ id, Icone, nome, texto, este, rotuloEste, children }: {
  id: Aparelho; Icone: LucideIcon; nome: string; texto: string; este: boolean; rotuloEste: string; children: ReactNode;
}) {
  return (
    <li
      data-app={id}
      data-este={este ? "" : undefined}
      className={`flex flex-col rounded-xl border px-5 py-5 text-left backdrop-blur transition-colors
        ${este
          ? "border-cyan-500/70 bg-white/80 shadow-[0_0_28px_-8px_rgba(34,211,238,0.45)] dark:border-cyan-400/60 dark:bg-[#0c111b]/90"
          : "border-slate-200 bg-white/60 dark:border-white/[0.08] dark:bg-[#0c111b]/80"}`}
    >
      <div className="flex items-center gap-3">
        <Icone size={22} aria-hidden="true" className="shrink-0 text-cyan-700 dark:text-cyan-300" />
        <h3 className="font-display text-[1.0625rem] font-semibold text-slate-900 dark:text-white">{nome}</h3>
        {este && (
          <span className="ml-auto rounded-full border border-cyan-600/40 px-2.5 py-0.5 text-[0.6875rem] font-semibold text-cyan-800 dark:border-cyan-300/40 dark:text-cyan-200">
            {rotuloEste}
          </span>
        )}
      </div>
      <p className="mt-2 text-[0.875rem] leading-relaxed text-slate-700 dark:text-slate-300">{texto}</p>
      <div className="mt-4 flex grow flex-col justify-end gap-3">{children}</div>
    </li>
  );
}

const Nota = ({ children }: { children: ReactNode }) => (
  <p className="text-[0.8125rem] leading-relaxed text-slate-600 dark:text-slate-400">{children}</p>
);

/** o passo a passo de quem instala pelo navegador */
const Passos = ({ children }: { children: ReactNode }) => (
  <p className="rounded-lg border border-slate-200/80 bg-slate-50/70 px-3.5 py-3 text-[0.875rem] leading-relaxed text-slate-800 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-slate-200">
    {children}
  </p>
);

export default function BaixarApp() {
  const { t } = useTranslation();
  const [aparelho, setAparelho] = useState<Aparelho | null>(null);
  useEffect(() => { setAparelho(aparelhoDe(navigator.userAgent, navigator.maxTouchPoints)); }, []);

  const tx = (chave: string, valores?: Record<string, string>) => t(`landing.interface.app_${chave}`, { defaultValue: "", ...valores });
  const { windows, android } = LANCAMENTOS;
  const este = tx("este");

  return (
    <section id="app" aria-labelledby="app-titulo" className={`${BORDA} relative z-10 scroll-mt-28 py-12 md:py-16`}>
      <div id="app-titulo">
        <TituloSecao className="mx-auto text-center font-display" forte={tx("titulo")} fraco={tx("subtitulo")} />
      </div>

      <ul className="mx-auto mt-10 grid max-w-[68rem] gap-3 md:grid-cols-3 md:gap-4">
        <Cartao id="windows" Icone={Monitor} nome="Windows" texto={tx("windows_texto")} este={aparelho === "windows"} rotuloEste={este}>
          {windows ? (
            <>
              <a href={rotaDoDownload("windows")} className={BOTAO} data-baixar="windows">
                <Download size={16} aria-hidden="true" />
                {tx("windows_baixar")}
              </a>
              <Nota>{tx("windows_nota", { versao: windows.versao })}</Nota>
            </>
          ) : (
            <Nota>{tx("em_breve")}</Nota>
          )}
        </Cartao>

        <Cartao id="android" Icone={Smartphone} nome="Android" texto={tx("android_texto")} este={aparelho === "android"} rotuloEste={este}>
          {android ? (
            <>
              <a href={rotaDoDownload("android")} className={BOTAO} data-baixar="android">
                <Download size={16} aria-hidden="true" />
                {tx("android_baixar")}
              </a>
              <Nota>{tx("android_nota", { versao: android.versao })}</Nota>
            </>
          ) : (
            <Passos>{tx("android_passos")}</Passos>
          )}
        </Cartao>

        <Cartao id="iphone" Icone={TabletSmartphone} nome={tx("iphone_nome")} texto={tx("iphone_texto")} este={aparelho === "iphone"} rotuloEste={este}>
          <Passos>{tx("iphone_passos")}</Passos>
        </Cartao>
      </ul>
    </section>
  );
}
