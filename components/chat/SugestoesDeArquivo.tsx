"use client";
/** Enquanto a pessoa digita "@art" no fim da mensagem, mostra os arquivos da biblioteca dela que combinam; escolher um o anexa e tira o "@art" do texto. */
import { mencaoNoFim, semMencao, sugerirArquivos, type ArquivoCitavel } from "@/lib/chat/mencaoDeArquivo";

export function SugestoesDeArquivo({ texto, arquivos, aoEscolher }: { texto: string; arquivos: readonly ArquivoCitavel[]; aoEscolher: (arquivo: ArquivoCitavel, textoSemMencao: string) => void }) {
  const m = mencaoNoFim(texto);
  if (!m) return null;
  const lista = sugerirArquivos(m.termo, arquivos);
  if (!lista.length) return arquivos.length ? null : <p data-sem-arquivos className="px-1 pb-2 text-[12px] text-slate-500 dark:text-white/50">Sua biblioteca está vazia: anexe um arquivo para poder citá-lo com @.</p>;
  return (
    <ul data-sugestoes-de-arquivo aria-label="Arquivos da sua biblioteca" className="flex flex-wrap gap-1.5 px-1 pb-2">
      {lista.map((a) => (
        <li key={a.id} className="max-w-full"><button type="button" data-arquivo={a.id} title={`Anexar “${a.title}” a esta mensagem`} onClick={() => aoEscolher(a, semMencao(texto))} className="max-w-full truncate rounded-full border border-slate-300 px-2.5 py-0.5 text-[12px] text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 dark:border-white/15 dark:text-white/80">{a.title.trim().slice(0, 60)}</button></li>
      ))}
    </ul>
  );
}
