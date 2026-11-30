"use client";
/**
 * MenuNo — o menu de um nó da árvore do estudo (só quem edita vê): renomear, nova lição (no módulo) ou nova pasta
 * (na lição/pasta), subir/descer entre os irmãos, apagar. Apagar diz quantos arquivos vão para "Sem lugar" (apagar nó
 * nunca apaga arquivo).
 * MenuArquivo — o menu do arquivo aberto (só quem edita): renomear, apagar (só a linha do estudo; o documento do Studio
 * e o trabalho da pesquisa ficam onde estão).
 * MenuEstudo — o menu do estudo no topo da sala: renomear (dono ou editor), apagar (só o dono).
 * CampoNome — o campo curto de nome, usado aqui e no "Novo módulo" do pé da árvore.
 */
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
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

/** abrir/fechar um menu: clique fora e Esc fecham */
function useMenu<M extends string>() {
  const [modo, setModo] = useState<M | null>(null);
  const caixa = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!modo) return;
    const fora = (e: MouseEvent) => { if (caixa.current && !caixa.current.contains(e.target as Node)) setModo(null); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setModo(null); };
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", fora); document.removeEventListener("keydown", esc); };
  }, [modo]);
  return { modo, setModo, caixa, fechar: () => setModo(null) };
}

const itemMenu = (rotulo: string, onClick: () => void, perigo = false) => (
  <button key={rotulo} type="button" role="menuitem" onClick={onClick} className="z-foco block w-full rounded-[3px] px-2.5 py-1.5 text-left text-[13px]" style={{ color: perigo ? C.coral : C.tinta }}>{rotulo}</button>
);

function Confirmar({ rotulo, titulo, texto, onCancelar, onOk }: { rotulo: string; titulo: string; texto?: string; onCancelar: () => void; onOk: () => void }) {
  return (
    <div role="alertdialog" aria-label={rotulo}>
      <p className="text-[13px] font-semibold">{titulo}</p>
      {texto && <p className="mt-1 text-[12.5px] leading-snug" style={{ color: C.suave }}>{texto}</p>}
      <div className="mt-2.5 flex justify-end gap-1.5">
        <button type="button" onClick={onCancelar} className="z-foco rounded-[3px] px-2 py-1 text-[12.5px]" style={{ color: C.suave }}>Cancelar</button>
        <button type="button" onClick={onOk} className="z-foco rounded-[3px] px-2.5 py-1 text-[12.5px] font-semibold" style={{ background: C.coral, color: C.fundo }}>Apagar</button>
      </div>
    </div>
  );
}

function Gatilho({ rotulo, aberto, onClick, children, caixa, largura = 230 }: { rotulo: string; aberto: boolean; onClick: () => void; children: ReactNode; caixa: RefObject<HTMLDivElement>; largura?: number }) {
  return (
    <div ref={caixa} className="relative shrink-0">
      <button
        type="button" aria-label={rotulo} aria-haspopup="menu" aria-expanded={aberto} onClick={onClick}
        className="z-foco z-menu grid h-6 w-6 place-items-center rounded-[3px]" style={{ color: C.apagado }}
      >
        <MoreHorizontal className="h-4 w-4" />
      </button>
      {children && (
        <div className="absolute right-0 top-7 z-20 rounded-[4px] border p-1.5 shadow-[0_12px_32px_-12px_rgba(0,0,0,.6)]" style={{ width: largura, background: C.fundo, borderColor: C.fio, color: C.tinta }}>
          {children}
        </div>
      )}
    </div>
  );
}

/** o menu do arquivo aberto (só quem edita). `aponta` = o arquivo aponta pro Studio ou pra Pesquisa (só a linha sai). */
export function MenuArquivo({ nome, aponta, onRenomear, onApagar }: {
  nome: string; aponta?: "studio" | "research"; onRenomear: (nome: string) => void; onApagar: () => void;
}) {
  const { modo, setModo, caixa, fechar } = useMenu<"menu" | "renomear" | "apagar">();
  const nota = aponta === "studio" ? "Ele sai do estudo. O documento do Studio não é apagado."
    : aponta === "research" ? "Ele sai do estudo. O trabalho da pesquisa não é apagado." : "Não dá para desfazer.";
  let painel: ReactNode = null;
  if (modo === "menu") painel = <div role="menu" aria-label={`Ações de ${nome}`}>{itemMenu("Renomear", () => setModo("renomear"))}{itemMenu("Apagar", () => setModo("apagar"), true)}</div>;
  else if (modo === "renomear") painel = <CampoNome rotulo="Novo nome do arquivo" inicial={nome} acao="Salvar" onCancelar={fechar} onOk={(t) => { fechar(); onRenomear(t); }} />;
  else if (modo === "apagar") painel = <Confirmar rotulo={`Apagar o arquivo ${nome}`} titulo={`Apagar o arquivo “${nome}”?`} texto={nota} onCancelar={fechar} onOk={() => { fechar(); onApagar(); }} />;
  return <Gatilho rotulo="Mais ações do arquivo" aberto={!!modo} onClick={() => setModo((m) => (m ? null : "menu"))} caixa={caixa} largura={250}>{painel}</Gatilho>;
}

/** o menu do estudo, no topo da sala: renomear (quem edita) e apagar (`onApagar` só para o dono) */
export function MenuEstudo({ titulo, onRenomear, onApagar }: { titulo: string; onRenomear?: (titulo: string) => void; onApagar?: () => void }) {
  const { modo, setModo, caixa, fechar } = useMenu<"menu" | "renomear" | "apagar">();
  let painel: ReactNode = null;
  if (modo === "menu") {
    painel = (
      <div role="menu" aria-label={`Ações do estudo ${titulo}`}>
        {onRenomear && itemMenu("Renomear o estudo", () => setModo("renomear"))}
        {onApagar && itemMenu("Apagar o estudo", () => setModo("apagar"), true)}
      </div>
    );
  } else if (modo === "renomear" && onRenomear) {
    painel = <CampoNome rotulo="Nome do estudo" inicial={titulo} acao="Salvar" onCancelar={fechar} onOk={(t) => { fechar(); onRenomear(t); }} />;
  } else if (modo === "apagar" && onApagar) {
    painel = <Confirmar rotulo={`Apagar o estudo ${titulo}`} titulo={`Apagar o estudo ${titulo}? Os arquivos do Studio e os trabalhos não são apagados.`} onCancelar={fechar} onOk={() => { fechar(); onApagar(); }} />;
  }
  if (!onRenomear && !onApagar) return null;
  return <Gatilho rotulo="Mais ações do estudo" aberto={!!modo} onClick={() => setModo((m) => (m ? null : "menu"))} caixa={caixa} largura={280}>{painel}</Gatilho>;
}

export default function MenuNo({ no, arquivosAbaixo, onRenomear, onNovo, onApagar, onSubir, onDescer }: {
  no: NoEstudo;
  /** quantos arquivos moram neste nó e embaixo dele (vão para "Sem lugar" se ele for apagado) */
  arquivosAbaixo: number;
  onRenomear: (titulo: string) => void;
  onNovo: (titulo: string) => void;
  onApagar: () => void;
  /** troca de lugar com o irmão de cima / de baixo (ausente = já está na ponta) */
  onSubir?: () => void;
  onDescer?: () => void;
}) {
  const { modo, setModo, caixa, fechar } = useMenu<Exclude<Modo, null>>();
  const filho = no.tipo === "modulo" ? "lição" : "pasta";

  let painel: ReactNode = null;
  if (modo === "menu") {
    painel = (
      <div role="menu" aria-label={`Ações de ${no.titulo}`}>
        {itemMenu("Renomear", () => setModo("renomear"))}
        {itemMenu(no.tipo === "modulo" ? "Nova lição" : "Nova pasta", () => setModo("novo"))}
        {onSubir && itemMenu("Subir", () => { fechar(); onSubir(); })}
        {onDescer && itemMenu("Descer", () => { fechar(); onDescer(); })}
        {itemMenu("Apagar", () => setModo("apagar"), true)}
      </div>
    );
  } else if (modo === "renomear") {
    painel = <CampoNome rotulo="Novo nome" inicial={no.titulo} acao="Salvar" onCancelar={fechar} onOk={(t) => { fechar(); onRenomear(t); }} />;
  } else if (modo === "novo") {
    painel = <CampoNome rotulo={`Nome da ${filho}`} acao="Criar" onCancelar={fechar} onOk={(t) => { fechar(); onNovo(t); }} />;
  } else if (modo === "apagar") {
    painel = (
      <Confirmar
        rotulo={`Apagar ${NOME_TIPO[no.tipo]} ${no.titulo}`} titulo={`Apagar ${NOME_TIPO[no.tipo]} “${no.titulo}”?`}
        texto={arquivosAbaixo > 0 ? avisoSemLugar(arquivosAbaixo) : "Não tem arquivo aqui dentro."}
        onCancelar={fechar} onOk={() => { fechar(); onApagar(); }}
      />
    );
  }

  return <Gatilho rotulo={`Mais ações: ${no.titulo}`} aberto={!!modo} onClick={() => setModo((m) => (m ? null : "menu"))} caixa={caixa}>{painel}</Gatilho>;
}
