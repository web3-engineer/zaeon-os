"use client";
/**
 * MenuNo — o menu de um nó da árvore do estudo (só quem edita vê): renomear, nova lição (no módulo) ou nova pasta
 * (na lição/pasta), apagar. Apagar diz quantos arquivos vão para "Sem lugar" (apagar nó nunca apaga arquivo).
 * CampoNome — o campo curto de nome, usado aqui e no "Novo módulo" do pé da árvore.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { MoreHorizontal } from "lucide-react";
import { MAX_TITULO } from "@/lib/estudo/arvore";
import type { NoEstudo } from "@/lib/estudo/tipos";
import { C } from "./estilo";

const NOME_TIPO: Record<NoEstudo["tipo"], string> = { modulo: "módulo", licao: "lição", pasta: "pasta" };

export function avisoSemLugar(n: number): string {
  return n === 1 ? "1 arquivo vai para Sem lugar." : `${n} arquivos vão para Sem lugar.`;
}

export function CampoNome({ rotulo, inicial = "", acao, onOk, onCancelar }: {
  rotulo: string; inicial?: string; acao: string; onOk: (nome: string) => void; onCancelar: () => void;
}) {
  const [v, setV] = useState(inicial);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { ref.current?.focus(); ref.current?.select(); }, []);
  const limpo = v.trim();
  return (
    <form
      onSubmit={(e) => { e.preventDefault(); if (limpo) onOk(limpo.slice(0, MAX_TITULO)); }}
      onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onCancelar(); } }}
      className="flex flex-col gap-2"
    >
      <input
        ref={ref} value={v} onChange={(e) => setV(e.target.value)} aria-label={rotulo} placeholder={rotulo} maxLength={MAX_TITULO}
        className="w-full rounded-[3px] border bg-transparent px-2 py-1 text-[13px] outline-none" style={{ borderColor: C.fio, color: C.tinta }}
      />
      <div className="flex justify-end gap-1.5">
        <button type="button" onClick={onCancelar} className="z-foco rounded-[3px] px-2 py-1 text-[12.5px]" style={{ color: C.suave }}>Cancelar</button>
        <button type="submit" disabled={!limpo} className="z-foco rounded-[3px] px-2.5 py-1 text-[12.5px] font-semibold disabled:opacity-40" style={{ background: C.ambar, color: C.fundo }}>{acao}</button>
      </div>
    </form>
  );
}

type Modo = null | "menu" | "renomear" | "novo" | "apagar";

export default function MenuNo({ no, arquivosAbaixo, onRenomear, onNovo, onApagar }: {
  no: NoEstudo;
  /** quantos arquivos moram neste nó e embaixo dele (vão para "Sem lugar" se ele for apagado) */
  arquivosAbaixo: number;
  onRenomear: (titulo: string) => void;
  onNovo: (titulo: string) => void;
  onApagar: () => void;
}) {
  const [modo, setModo] = useState<Modo>(null);
  const caixa = useRef<HTMLDivElement>(null);
  const filho = no.tipo === "modulo" ? "lição" : "pasta";
  const fechar = () => setModo(null);

  useEffect(() => {
    if (!modo) return;
    const fora = (e: MouseEvent) => { if (caixa.current && !caixa.current.contains(e.target as Node)) setModo(null); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setModo(null); };
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", fora); document.removeEventListener("keydown", esc); };
  }, [modo]);

  let painel: ReactNode = null;
  if (modo === "menu") {
    const item = (rotulo: string, m: Modo, perigo = false) => (
      <button key={rotulo} type="button" role="menuitem" onClick={() => setModo(m)} className="z-foco block w-full rounded-[3px] px-2.5 py-1.5 text-left text-[13px]" style={{ color: perigo ? C.coral : C.tinta }}>{rotulo}</button>
    );
    painel = (
      <div role="menu" aria-label={`Ações de ${no.titulo}`}>
        {item("Renomear", "renomear")}
        {item(no.tipo === "modulo" ? "Nova lição" : "Nova pasta", "novo")}
        {item("Apagar", "apagar", true)}
      </div>
    );
  } else if (modo === "renomear") {
    painel = <CampoNome rotulo="Novo nome" inicial={no.titulo} acao="Salvar" onCancelar={fechar} onOk={(t) => { fechar(); onRenomear(t); }} />;
  } else if (modo === "novo") {
    painel = <CampoNome rotulo={`Nome da ${filho}`} acao="Criar" onCancelar={fechar} onOk={(t) => { fechar(); onNovo(t); }} />;
  } else if (modo === "apagar") {
    painel = (
      <div role="alertdialog" aria-label={`Apagar ${NOME_TIPO[no.tipo]} ${no.titulo}`}>
        <p className="text-[13px] font-semibold">Apagar {NOME_TIPO[no.tipo]} “{no.titulo}”?</p>
        <p className="mt-1 text-[12.5px] leading-snug" style={{ color: C.suave }}>
          {arquivosAbaixo > 0 ? avisoSemLugar(arquivosAbaixo) : "Não tem arquivo aqui dentro."}
        </p>
        <div className="mt-2.5 flex justify-end gap-1.5">
          <button type="button" onClick={fechar} className="z-foco rounded-[3px] px-2 py-1 text-[12.5px]" style={{ color: C.suave }}>Cancelar</button>
          <button type="button" onClick={() => { fechar(); onApagar(); }} className="z-foco rounded-[3px] px-2.5 py-1 text-[12.5px] font-semibold" style={{ background: C.coral, color: C.fundo }}>Apagar</button>
        </div>
      </div>
    );
  }

  return (
    <div ref={caixa} className="relative shrink-0">
      <button
        type="button" aria-label={`Mais ações: ${no.titulo}`} aria-haspopup="menu" aria-expanded={!!modo}
        onClick={() => setModo((m) => (m ? null : "menu"))}
        className="z-foco z-menu grid h-6 w-6 place-items-center rounded-[3px]" style={{ color: C.apagado }}
      >
        <MoreHorizontal className="h-4 w-4" />
      </button>
      {painel && (
        <div className="absolute right-0 top-7 z-20 w-[230px] rounded-[4px] border p-1.5 shadow-[0_12px_32px_-12px_rgba(0,0,0,.6)]" style={{ background: C.fundo, borderColor: C.fio, color: C.tinta }}>
          {painel}
        </div>
      )}
    </div>
  );
}
