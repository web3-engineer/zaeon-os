"use client";
/**
 * Salvas — #991 PR 2 (item 7): as mensagens que eu salvei para revisar, no lugar da lista (o 🔖 ao lado do lápis abre).
 * Cada uma com quem escreveu, de que conversa veio, o trecho e a hora; tocar leva até ela na conversa; o 🔖− tira dos
 * salvos (como o "Salvar para depois" do Slack e as favoritas do WhatsApp). Só eu vejo.
 */
import { useCallback, useEffect, useState } from "react";
import { BookmarkMinus, ChevronLeft } from "lucide-react";
import type { MensagemWire } from "@/lib/canal/wire";
import type { ItemLista } from "@/lib/mensagens/lista";
import { avisarSalva, ouvirSalva } from "@/lib/mensagens/salvaMudou";
import { textoDaPrevia } from "@/lib/mensagens/emojisAgentes";
import { TXT, TXT_2, TXT_MUDO } from "@/lib/canal/vidro";

const H = { "Content-Type": "application/json" };
const quando = (iso: string) => {
  const d = new Date(iso);
  const hoje = new Date();
  return d.toDateString() === hoje.toDateString()
    ? d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
};

export default function Salvas({ conversaDe, onIr, onVoltar }: {
  /** a conversa (da lista) de onde a mensagem veio */
  conversaDe: (canalId: string) => ItemLista | undefined;
  onIr: (canalId: string, mensagemId: string) => void;
  onVoltar: () => void;
}) {
  const [salvas, setSalvas] = useState<MensagemWire[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [eu, setEu] = useState<string | null>(null);
  const carregar = useCallback(async () => {
    setErro(null);
    try {
      const r = await fetch("/api/mensagens/salvas");
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j?.error || `status ${r.status}`);
      setSalvas(j.salvas ?? []); setEu(j.eu ?? null);
    } catch {
      setSalvas((s) => s ?? []);
      setErro("Não deu para carregar as salvas.");
    }
  }, []);
  useEffect(() => { void carregar(); }, [carregar]);
  // #998 (item 5): salvou ou tirou pela conversa ao lado → a lista acompanha
  useEffect(() => ouvirSalva(({ id, salva }) => {
    if (salva) void carregar();
    else setSalvas((s) => (s?.some((x) => x.id === id) ? s.filter((x) => x.id !== id) : s));
  }), [carregar]);

  const tirar = async (m: MensagemWire) => {
    avisarSalva({ id: m.id, salva: false }); // some daqui e o 🔖 some da bolha, na hora
    const r = await fetch(`/api/canal/${m.canalId}/mensagem/${m.id}/salvar`, { method: "POST", headers: H, body: JSON.stringify({ salva: false }) }).catch(() => null);
    if (!r?.ok) { setErro("Não deu para tirar dos salvos."); avisarSalva({ id: m.id, salva: true }); }
  };

  return (
    <section aria-label="Mensagens salvas" data-salvas="" className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-1 px-2 pb-1">
        <button type="button" onClick={onVoltar} aria-label="Voltar para as conversas"
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 ${TXT_2}`}><ChevronLeft className="h-5 w-5" aria-hidden /></button>
        <h3 className={`text-[15px] font-bold ${TXT}`}>Salvas</h3>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {erro && <p role="alert" className="px-3 py-2 text-[13px] font-semibold text-rose-600 dark:text-rose-300">{erro}</p>}
        {salvas === null ? (
          <p role="status" className={`px-3 py-4 text-[13px] ${TXT_MUDO}`}>Carregando as salvas…</p>
        ) : !salvas.length ? (
          <div role="status" className="px-4 py-8 text-center">
            <p className={`text-[14px] font-semibold ${TXT}`}>Nada salvo ainda</p>
            <p className={`mt-1 text-[13px] ${TXT_2}`}>No menu de uma mensagem, toque em “Salvar” para revisar depois.</p>
          </div>
        ) : (
          <ul className="flex flex-col gap-1">
            {salvas.map((m) => {
              const c = conversaDe(m.canalId);
              const autor = m.autorId === eu ? "Você" : m.autorNome ?? "Alguém";
              const de = c ? (c.tipo === "grupo" ? `em ${c.titulo}` : c.titulo === autor ? "" : `com ${c.titulo}`) : "";
              return (
                <li key={m.id} data-salva-item={m.id} className="group/salva flex items-start gap-1 rounded-2xl hover:bg-white/60 dark:hover:bg-white/[0.06]">
                  <button type="button" onClick={() => onIr(m.canalId, m.id)} aria-label={`Ir até a mensagem de ${autor}${de ? ` ${de}` : ""}: ${textoDaPrevia(m.texto)}`}
                    className="min-w-0 flex-1 rounded-2xl px-3 py-2 text-left">
                    <span className="flex items-baseline gap-2">
                      <span className={`min-w-0 flex-1 truncate text-[13px] font-semibold ${TXT}`}>{autor}{de && <span className={`font-normal ${TXT_2}`}> · {de}</span>}</span>
                      <span className={`shrink-0 text-[11px] ${TXT_MUDO}`}>{quando(m.createdAt)}</span>
                    </span>
                    <span className={`mt-0.5 line-clamp-2 text-[13px] ${TXT_2}`}>{textoDaPrevia(m.texto)}</span>
                    <span className="mt-1 block text-[11px] font-semibold text-cyan-700 dark:text-cyan-300">Ir até ela</span>
                  </button>
                  <button type="button" onClick={() => void tirar(m)} aria-label="Tirar dos salvos" title="Tirar dos salvos"
                    className={`mr-1 mt-1.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 ${TXT_2}`}>
                    <BookmarkMinus className="h-4 w-4" aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
