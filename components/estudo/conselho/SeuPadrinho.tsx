"use client";
/**
 * SeuPadrinho — o especialista do conselho que acompanha a pessoa logada: rosto, nome, o último recado e "Falar com
 * ele" (abre a conversa 1:1 nas Mensagens: POST /api/mensagens/agente) e "Apagar meu Caderno" (com confirmação).
 * Mora na coluna fixa dos agentes. Sem padrinho, não desenha nada.
 */
import { useState } from "react";
import { MessageCircle, NotebookPen, Trash2 } from "lucide-react";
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

export default function SeuPadrinho({ padrinho, onFalar = abrirDmDoPadrinho, onApagarCaderno }: {
  padrinho: PadrinhoVisto | null; onFalar?: (agentKey: string) => Promise<string | null>;
  /** apaga o Caderno da pessoa neste estudo (o que o padrinho guardou das conversas dela); devolve o erro, ou null */
  onApagarCaderno?: () => Promise<string | null>;
}) {
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [caderno, setCaderno] = useState<"fechado" | "confirma" | "apagando" | "apagado">("fechado");
  if (!padrinho) return null;
  const falar = async () => {
    setOcupado(true); setAviso(null);
    const erro = await onFalar(padrinho.agentKey).catch(() => "Não deu para abrir a conversa agora.");
    setOcupado(false); setAviso(erro);
  };
  const apagar = async () => {
    setCaderno("apagando"); setAviso(null);
    const erro = await onApagarCaderno!().catch(() => "Não deu para apagar agora. Tente de novo.");
    setCaderno(erro ? "fechado" : "apagado"); setAviso(erro);
  };
  const acao = "z-foco z-alvo flex w-full items-center gap-2 rounded-[6px] border px-2.5 py-2 text-left text-[12.5px] disabled:opacity-50";
  return (
    <section aria-label="Seu padrinho" data-seu-padrinho className="rounded-[8px] border p-2.5" style={{ borderColor: C.fio, background: C.folha, fontFamily: LETRA, color: C.tinta }}>
      <div className="flex items-center gap-2.5">
        <AvatarConselho nome={padrinho.nome} avatar={padrinho.avatar} tamanho={38} />
        <div className="min-w-0 flex-1">
          <div className="text-[11px] uppercase tracking-wider" style={{ color: C.apagado }}>Seu padrinho</div>
          <div className="truncate text-[13.5px] font-semibold">{padrinho.nome}</div>
          {padrinho.rotulo ? <div className="truncate text-[11.5px]" style={{ color: C.suave }}>{padrinho.rotulo}</div> : null}
        </div>
      </div>
      {padrinho.ultimoRecado
        ? <p data-recado className="m-0 mt-2 whitespace-pre-wrap text-[13px] leading-snug" style={{ color: C.tinta }}>{padrinho.ultimoRecado}</p>
        : <p className="m-0 mt-2 text-[12.5px] leading-snug" style={{ color: C.apagado }}>{padrinho.silenciado ? "Os recados deste estudo estão em silêncio." : "Nenhum recado ainda. É com essa pessoa que você fala quando travar."}</p>}
      <div className="mt-2.5 grid gap-1.5">
        <button type="button" onClick={() => void falar()} disabled={ocupado} className={acao} style={{ borderColor: C.traco, color: C.traco }}>
          <MessageCircle className="h-4 w-4 flex-none" aria-hidden /> Falar com {padrinho.nome}
        </button>
        {onApagarCaderno && (caderno === "confirma" || caderno === "apagando"
          ? (
            <div role="group" aria-label="Apagar o Caderno" data-confirma-caderno className="rounded-[6px] border p-2" style={{ borderColor: C.coral }}>
              <p className="m-0 text-[12.5px] leading-snug">Apagar tudo o que {padrinho.nome} anotou das suas conversas neste estudo? Não dá para desfazer.</p>
              <div className="mt-2 flex gap-1.5">
                <button type="button" onClick={() => void apagar()} disabled={caderno === "apagando"} className="z-foco flex items-center gap-1.5 rounded-[4px] px-2.5 py-1 text-[12.5px] font-semibold disabled:opacity-50" style={{ background: C.coral, color: C.fundo }}><Trash2 className="h-3.5 w-3.5" aria-hidden /> Apagar</button>
                <button type="button" onClick={() => setCaderno("fechado")} disabled={caderno === "apagando"} className="z-foco rounded-[4px] border px-2.5 py-1 text-[12.5px]" style={{ borderColor: C.fio, color: C.suave }}>Cancelar</button>
              </div>
            </div>
          )
          : (
            <button type="button" onClick={() => { setCaderno("confirma"); setAviso(null); }} className={acao} style={{ borderColor: C.linha, color: C.suave }} title="Apaga o que este padrinho guardou das suas conversas neste estudo">
              <NotebookPen className="h-4 w-4 flex-none" aria-hidden /> Apagar meu Caderno
            </button>
          ))}
      </div>
      {caderno === "apagado" && <p role="status" className="m-0 mt-2 text-[12.5px]" style={{ color: C.verde }}>Caderno apagado.</p>}
      {aviso && <p role="alert" className="m-0 mt-2 text-[12.5px]" style={{ color: C.coral }}>{aviso}</p>}
    </section>
  );
}
