"use client";
/**
 * BandejaAnexos — #991 PR 2 (item 13): os PDFs escolhidos, em cima do campo, antes de enviar (rascunho aprovado, achado F).
 * Um cartão por arquivo: ícone, nome com "…", estado e tamanho; a barrinha enquanto sobe; erro com "Tentar de novo";
 * o ✕ tira (ou cancela a subida). Antes era uma linha de texto "📎 nome · pronto".
 */
import { RotateCw, X } from "lucide-react";
import { TXT, TXT_2 } from "@/lib/canal/vidro";
import { tamanhoLegivel } from "@/lib/mensagens/extras";
import { IconePdf } from "./ExtrasDaBolha";

export type AnexoNaBandeja = {
  chave: string;
  nome: string;
  bytes?: number;
  estado: "na_fila" | "enviando" | "guardado" | "erro";
  porcento?: number;
  erro?: string;
  /** #998 PR 2 (item 9): é uma foto — a miniatura no lugar do ícone (vazio enquanto não há) */
  previa?: string;
};

export default function BandejaAnexos({ anexos, onTirar, onTentarDeNovo, onVerFoto }: {
  anexos: readonly AnexoNaBandeja[];
  onTirar: (chave: string) => void;
  onTentarDeNovo?: (chave: string) => void;
  /** #1026 (item 14): tocar na miniatura abre a foto grande, para girar, cortar e mudar a ordem */
  onVerFoto?: (chave: string) => void;
}) {
  if (!anexos.length) return null;
  return (
    <ul data-bandeja-anexos="" aria-label="Arquivos para enviar" className="flex flex-wrap gap-2 px-3 pt-2">
      {anexos.map((a) => {
        const subindo = a.estado === "na_fila" || a.estado === "enviando";
        const tam = a.bytes ? tamanhoLegivel(a.bytes) : "";
        return (
          <li key={a.chave} data-anexo-bandeja={a.estado}
            className={`relative flex w-[min(250px,100%)] items-center gap-2.5 overflow-hidden rounded-[14px] border bg-white/70 py-1.5 pl-2 pr-1.5 dark:bg-white/[0.06] ${a.estado === "erro" ? "border-rose-400/60" : "border-slate-900/10 dark:border-white/[0.12]"}`}>
            {a.previa !== undefined ? (
              <button type="button" onClick={() => onVerFoto?.(a.chave)} aria-label={`Ver grande: ${a.nome}`} title="Ver grande"
                className="h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-slate-200 transition-opacity hover:opacity-80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-600 dark:bg-white/10 dark:focus-visible:outline-cyan-300">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={a.previa} alt="" data-miniatura="" className="h-full w-full object-cover" />
              </button>
            ) : <IconePdf pequeno />}
            <span className="min-w-0 flex-1">
              <span className={`block truncate text-[12.5px] font-semibold ${TXT}`} title={a.nome}>{a.nome}</span>
              <span role="status" className={`block truncate text-[11px] ${a.estado === "guardado" ? "text-emerald-700 dark:text-emerald-300" : a.estado === "erro" ? "text-rose-600 dark:text-rose-300" : TXT_2}`}>
                {a.estado === "guardado" ? `✓ Pronto${tam ? ` · ${tam}` : ""}`
                  : a.estado === "erro" ? (a.erro || "Não subiu")
                  : a.estado === "na_fila" ? "Na fila…" : `Subindo… ${a.porcento ?? 0}%`}
              </span>
            </span>
            {a.estado === "erro" && onTentarDeNovo && (
              <button type="button" onClick={() => onTentarDeNovo(a.chave)} aria-label={`Tentar de novo: ${a.nome}`} title="Tentar de novo"
                className={`grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 ${TXT_2}`}>
                <RotateCw className="h-3.5 w-3.5" aria-hidden />
              </button>
            )}
            <button type="button" onClick={() => onTirar(a.chave)} aria-label={subindo ? `Cancelar: ${a.nome}` : `Tirar: ${a.nome}`} title={subindo ? "Cancelar" : "Tirar"}
              className={`grid h-8 w-8 shrink-0 place-items-center rounded-full bg-slate-900/[0.06] hover:bg-slate-900/10 dark:bg-white/10 dark:hover:bg-white/15 ${TXT_2}`}>
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
            {a.estado === "enviando" && (
              <span aria-hidden data-barra-subindo="" className="absolute bottom-0 left-0 h-[3px] bg-cyan-500 transition-[width] duration-200 dark:bg-cyan-300" style={{ width: `${a.porcento ?? 0}%` }} />
            )}
          </li>
        );
      })}
    </ul>
  );
}
