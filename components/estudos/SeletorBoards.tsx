"use client";
/**
 * SeletorBoards — escolhe o board aberto (#901 itens 15 e 16).
 * - 16: era um <select> nativo, e aberto o navegador desenhava a lista do jeito dele (branca e azul do Windows). Agora é
 *   uma lista própria no estilo do menu "Link": "Meu board" e "Compartilhados comigo", ✓ no aberto. Teclado: ↓/Enter
 *   abrem; ↑ ↓ andam; Enter escolhe; Esc fecha e volta o foco pro botão.
 * - 15: quem abre o board de outra pessoa via "Meus estudos (convidado)" e, na lista, outro "Meus estudos" (o seu).
 *   Agora: "Meus estudos — de Giulia" e "Meus estudos (o meu)".
 */
import { useCallback, useId, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { useFecharFora } from "./fecharFora";

type Board = { id: string; titulo: string; papel: "dono" | "editor" | "leitor"; donoId: string };
type Compartilhado = { id: string; titulo: string; donoNome: string };
/** um item da lista: `id` null = o meu board (abre sem id) */
type Opcao = { id: string | null; titulo: string; dono?: string; grupo: "meu" | "outros" };

/** o nome de quem é dono do board aberto: da lista de compartilhados; senão, de quem está no board agora */
export function nomeDoDono(board: Board, compartilhados: Compartilhado[], presentes: { id: string; nome: string }[]): string {
  return compartilhados.find((s) => s.id === board.id)?.donoNome ?? presentes.find((p) => p.id === board.donoId)?.nome ?? "outra pessoa";
}

/** as opções da lista, na ordem: o meu board, depois os compartilhados (o aberto entra entre eles se não for meu) */
export function opcoesDoSeletor(board: Board, compartilhados: Compartilhado[], dono: string): Opcao[] {
  const meu: Opcao = board.papel === "dono" ? { id: board.id, titulo: board.titulo, grupo: "meu" } : { id: null, titulo: "Meus estudos (o meu)", grupo: "meu" };
  const outros: Opcao[] = [];
  if (board.papel !== "dono") outros.push({ id: board.id, titulo: board.titulo, dono, grupo: "outros" });
  for (const s of compartilhados) if (s.id !== board.id) outros.push({ id: s.id, titulo: s.titulo, dono: s.donoNome, grupo: "outros" });
  return [meu, ...outros];
}

export default function SeletorBoards({ board, compartilhados, presentes, onAbrir }: {
  board: Board;
  compartilhados: Compartilhado[];
  presentes: { id: string; nome: string }[];
  onAbrir: (id: string | null) => void;
}) {
  const [aberto, setAberto] = useState(false);
  const [ativo, setAtivo] = useState(0);
  const raiz = useRef<HTMLDivElement>(null), botao = useRef<HTMLButtonElement>(null), lista = useRef<HTMLDivElement>(null);
  const idLista = useId();
  const fechar = useCallback(() => setAberto(false), []);
  useFecharFora(raiz, aberto, fechar, botao);

  const dono = nomeDoDono(board, compartilhados, presentes);
  const opcoes = opcoesDoSeletor(board, compartilhados, dono);
  const atual = opcoes.findIndex((o) => o.id === board.id);
  const rotulo = board.papel === "dono" ? board.titulo : `${board.titulo} — de ${dono}`;

  const abrirLista = () => { setAtivo(Math.max(0, atual)); setAberto(true); setTimeout(() => lista.current?.focus(), 0); };
  const escolher = (o: Opcao) => { setAberto(false); botao.current?.focus(); if (o.id !== board.id) onAbrir(o.id); };
  const teclaBotao = (e: React.KeyboardEvent) => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); abrirLista(); } };
  const teclaLista = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setAtivo((i) => Math.min(opcoes.length - 1, i + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setAtivo((i) => Math.max(0, i - 1)); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); const o = opcoes[ativo]; if (o) escolher(o); }
    else if (e.key === "Escape") { e.preventDefault(); setAberto(false); botao.current?.focus(); }
    else if (e.key === "Tab") setAberto(false);
  };

  const item = (o: Opcao, i: number) => (
    <div key={o.id ?? "meu"} id={`${idLista}-${i}`} role="option" aria-selected={o.id === board.id}
      onPointerDown={(e) => e.preventDefault()} onClick={() => escolher(o)} onPointerEnter={() => setAtivo(i)}
      className={`flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 ${i === ativo ? "bg-sky-600/10 dark:bg-sky-300/[.12]" : ""}`}>
      <div className="min-w-0 flex-1">
        <p className="truncate">{o.titulo}</p>
        {o.dono && <p className="truncate text-[12px] text-slate-600 dark:text-sky-200/75">de {o.dono}</p>}
      </div>
      {o.id === board.id && <span aria-hidden="true" className="text-cyan-700 dark:text-cyan-300">✓</span>}
    </div>
  );
  const meus = opcoes.filter((o) => o.grupo === "meu"), outros = opcoes.filter((o) => o.grupo === "outros");

  return (
    <div ref={raiz} className="relative">
      <button ref={botao} type="button" aria-haspopup="listbox" aria-expanded={aberto} aria-controls={idLista} aria-label={`Board aberto: ${rotulo}`} title={rotulo}
        onClick={() => (aberto ? setAberto(false) : abrirLista())} onKeyDown={teclaBotao}
        className="flex max-w-[170px] items-center gap-1.5 rounded-lg border border-sky-900/20 dark:border-sky-300/25 bg-sky-50 dark:bg-[#082a45] px-2.5 py-2 text-slate-900 dark:text-sky-50 outline-none focus-visible:ring-2 focus-visible:ring-cyan-600 dark:focus-visible:ring-cyan-300 sm:max-w-[240px]">
        <span className="truncate">{rotulo}</span><ChevronDown size={14} aria-hidden="true" className="shrink-0" />
      </button>
      {aberto && (
        <div ref={lista} id={idLista} role="listbox" tabIndex={-1} aria-label="Boards" aria-activedescendant={`${idLista}-${ativo}`} onKeyDown={teclaLista}
          className="absolute left-0 top-full z-[100] mt-2 w-[min(88vw,300px)] rounded-xl border border-sky-900/20 dark:border-sky-300/30 bg-slate-50 dark:bg-[#061e34] p-2 text-[13px] text-slate-900 dark:text-sky-50 shadow-xl outline-none">
          <p className="px-2.5 py-1 text-[12px] uppercase tracking-[0.08em] text-slate-600 dark:text-sky-200/75">Meu board</p>
          {meus.map((o) => item(o, opcoes.indexOf(o)))}
          {outros.length > 0 && <>
            <div className="mx-1 my-1.5 h-px bg-sky-600/15 dark:bg-sky-300/20" />
            <p className="px-2.5 py-1 text-[12px] uppercase tracking-[0.08em] text-slate-600 dark:text-sky-200/75">Compartilhados comigo</p>
            {outros.map((o) => item(o, opcoes.indexOf(o)))}
          </>}
        </div>
      )}
    </div>
  );
}
