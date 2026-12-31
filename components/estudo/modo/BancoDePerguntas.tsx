"use client";
/** O banco de perguntas do estudo, fechado numa linha: ver todas, marcar as favoritas e baixar só elas como cartões. */
import { useEffect, useState } from "react";
import ChatMarkdown from "@/components/study/ChatMarkdown";
import { cartoesAnki, type PerguntaDoBanco } from "@/lib/estudo/levar";
import { alternarFavorita, lerFavoritas, marcaDa, soFavoritas } from "@/lib/estudo/favoritas";
import { nomeDoArquivo } from "@/lib/docs/exportarMd";
import { C } from "../estilo";

export default function BancoDePerguntas({ titulo, banco }: { titulo: string; banco: readonly PerguntaDoBanco[] }) {
  const [marcas, setMarcas] = useState<string[]>([]), [so, setSo] = useState(false);
  useEffect(() => { try { setMarcas(lerFavoritas(window.localStorage, titulo)); } catch { /* sem armazenamento */ } }, [titulo]);
  const favoritas = soFavoritas(banco, marcas), lista = so ? favoritas : banco;
  const baixar = () => { const u = URL.createObjectURL(new Blob([cartoesAnki(titulo, favoritas)], { type: "text/plain" })); const a = document.createElement("a"); a.href = u; a.download = nomeDoArquivo(`${titulo} favoritas`, "txt"); a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); };
  const bt = "z-foco z-alvo rounded-full border px-3 py-1 text-[13px] font-semibold disabled:opacity-50", borda = { borderColor: C.fio, background: C.folha };
  if (!banco.length) return null;
  return (
    <details className="mt-5">
      <summary className="z-foco w-fit cursor-pointer text-[14px] font-semibold">Banco de perguntas ({banco.length}{favoritas.length ? `, ${favoritas.length} ${favoritas.length === 1 ? "favorita" : "favoritas"}` : ""})</summary>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={bt} style={borda} aria-pressed={so} disabled={!favoritas.length && !so} onClick={() => setSo((v) => !v)}>Só as favoritas</button>
        <button type="button" className={bt} style={borda} disabled={!favoritas.length} onClick={baixar}>Baixar as favoritas para o Anki</button>
      </div>
      {lista.length ? (
        <ul className="mt-3 space-y-2.5">
          {lista.map((p) => { const m = marcaDa(p), on = marcas.includes(m); return (
            <li key={m} className="flex items-start gap-2.5 text-[14.5px] leading-snug">
              <button type="button" aria-pressed={on} aria-label={on ? "Tirar das favoritas" : "Marcar como favorita"} className="z-foco -mt-0.5 flex h-7 w-7 flex-none items-center justify-center rounded-full border text-[15px]" style={{ ...borda, color: on ? C.tinta : C.suave }}
                onClick={() => { try { setMarcas(alternarFavorita(window.localStorage, titulo, m)); } catch { /* sem armazenamento */ } }}>{on ? "★" : "☆"}</button>
              <div className="min-w-0"><ChatMarkdown text={p.q.pergunta} /><span className="text-[12.5px]" style={{ color: C.suave }}>{p.numero} {p.licao}{p.erros === undefined ? "" : p.erros === 0 ? ", acertou de primeira" : ", vale rever"}</span></div>
            </li>); })}
        </ul>
      ) : <p className="mt-3 text-[14px]" style={{ color: C.suave }}>Nenhuma favorita ainda. Toque na estrela ao lado de uma pergunta.</p>}
    </details>
  );
}
