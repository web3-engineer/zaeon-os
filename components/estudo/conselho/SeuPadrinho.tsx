"use client";
/**
 * SeuPadrinho — o especialista do conselho que acompanha a pessoa logada: rosto, nome, o último recado e "Falar com
 * ele" (abre a conversa 1:1 nas Mensagens: POST /api/mensagens/agente). Sem padrinho, não desenha nada.
 */
import { useState } from "react";
import { MessageCircle } from "lucide-react";
import { C, LETRA } from "../estilo";
import AvatarConselho from "./AvatarConselho";
import type { PadrinhoVisto } from "./useConselho";

/** abre (ou cria) a DM com o agente e leva a pessoa para as Mensagens; devolve o recado de erro, ou null */
export async function abrirDmDoPadrinho(agentKey: string): Promise<string | null> {
  const r = await fetch("/api/mensagens/agente", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ agentKey }) }).catch(() => null);
  if (!r?.ok) return "Não deu para abrir a conversa agora. Tente pelas Mensagens.";
  try { window.dispatchEvent(new CustomEvent("zaeon:set-tab", { detail: "mensagens" })); } catch { /* fora do lab */ }
  return null;
}

export default function SeuPadrinho({ padrinho, onFalar = abrirDmDoPadrinho }: { padrinho: PadrinhoVisto | null; onFalar?: (agentKey: string) => Promise<string | null> }) {
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  if (!padrinho) return null;
  const falar = async () => {
    setOcupado(true); setAviso(null);
    const erro = await onFalar(padrinho.agentKey).catch(() => "Não deu para abrir a conversa agora.");
    setOcupado(false); setAviso(erro);
  };
  return (
    <section aria-label="Seu padrinho" data-seu-padrinho className="rounded-[6px] border p-3" style={{ borderColor: C.fio, background: C.folha, fontFamily: LETRA, color: C.tinta }}>
      <div className="flex items-center gap-3">
        <AvatarConselho nome={padrinho.nome} avatar={padrinho.avatar} tamanho={40} />
        <div className="min-w-0 flex-1">
          <div className="text-[11.5px] uppercase tracking-wider" style={{ color: C.apagado }}>Seu padrinho</div>
          <div className="truncate text-[14px] font-semibold">{padrinho.nome}{padrinho.rotulo ? <span className="font-normal" style={{ color: C.suave }}> · {padrinho.rotulo}</span> : null}</div>
        </div>
        <button type="button" onClick={() => void falar()} disabled={ocupado} className="z-foco z-alvo flex shrink-0 items-center gap-1.5 rounded-[4px] border px-2.5 py-1 text-[12.5px] disabled:opacity-50" style={{ borderColor: C.traco, color: C.traco }}>
          <MessageCircle className="h-3.5 w-3.5" aria-hidden /> Falar com {padrinho.nome}
        </button>
      </div>
      {padrinho.ultimoRecado
        ? <p data-recado className="mt-2.5 whitespace-pre-wrap text-[13.5px] leading-snug" style={{ color: C.tinta }}>{padrinho.ultimoRecado}</p>
        : <p className="mt-2.5 text-[13px]" style={{ color: C.apagado }}>{padrinho.silenciado ? "Os recados deste estudo estão em silêncio." : "Nenhum recado ainda. É com essa pessoa que você fala quando travar."}</p>}
      {aviso && <p role="alert" className="mt-2 text-[12.5px]" style={{ color: C.coral }}>{aviso}</p>}
    </section>
  );
}
