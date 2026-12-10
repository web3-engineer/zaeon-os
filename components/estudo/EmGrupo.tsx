"use client";
/**
 * EmGrupo — #934: a seção "Em grupo" da Sala de Estudos (na lista grande e na sidebar). Junta o que é de mais de uma
 * pessoa: as salas COLETIVAS (flag ESTUDO_COLETIVO; abrem em /coletivo/:id) e os BOARDS de estudos (o meu e os de
 * convite; abrem na Sala, pelo `abrirBoard` — lib/chat/conversasNav). Substitui o "Estudos antigos": era o único
 * caminho do menu até o board e o fórum.
 */
import { useEffect, useState } from "react";
import { abrirBoard } from "@/lib/chat/conversasNav";
import { useColetivoFlag, useSalasColetivas } from "@/components/coletivo/ListaColetivos";
import { C, MONO } from "./estilo";

type BoardResumo = { id: string; titulo: string; donoNome?: string };
type ListaBoards = { meu: { id: string; titulo: string } | null; compartilhados: BoardResumo[] };

/** os boards da sidebar (GET /api/estudos/board?lista=1 — não cria o meu). null = carregando. Se a leitura falhar,
 *  fica só o "Meu board" (abre o meu, ou cria): o caminho até o board nunca some da tela */
export function useBoardsDaSala(chave = 0): ListaBoards | null {
  const [l, setL] = useState<ListaBoards | null>(null);
  useEffect(() => {
    let vivo = true;
    fetch("/api/estudos/board?lista=1", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null)
      .then((d) => { if (vivo) setL(d ? { meu: d.meu ?? null, compartilhados: Array.isArray(d.compartilhados) ? d.compartilhados : [] } : { meu: null, compartilhados: [] }); });
    return () => { vivo = false; };
  }, [chave]);
  return l;
}

/** o nome que o board ganha ao nascer (lib/estudos/board-server): não diz de quem é */
const TITULO_PADRAO = "Meus estudos";
const personalizado = (t?: string) => (t && t.trim() && t.trim() !== TITULO_PADRAO ? t.trim() : undefined);

export type LinhaEmGrupo = { chave: string; titulo: string; tipo: "coletivo" | "board"; detalhe?: string; href?: string; abrir?: () => void };
type Linha = LinhaEmGrupo;

/** #947: as linhas do "Em grupo" (as salas coletivas e os boards). null = ainda nada para mostrar (carregando). A lista
 *  grande usa para contar na aba "Em grupo (N)" e desenhar a aba; a sidebar, pelo EmGrupo. */
export function useLinhasEmGrupo(chave = 0, onEntrar?: () => void): LinhaEmGrupo[] | null {
  const salas = useSalasColetivas(useColetivoFlag(), chave);
  const boards = useBoardsDaSala(chave);
  // #947: só com as duas fontes lidas (os boards e as salas coletivas) — antes a aba contava só os boards se eles
  // chegassem primeiro. Nenhuma das duas fica null para sempre: falhar vira lista vazia (ou só o "Meu board")
  if (!boards || salas === null) return null;
  return [
    ...(salas ?? []).map((s): Linha => ({ chave: `c-${s.id}`, titulo: s.titulo, tipo: "coletivo", detalhe: `${s.pessoas} ${s.pessoas === 1 ? "pessoa" : "pessoas"}`, href: `/coletivo/${s.id}` })),
    // o MEU board sempre aparece (quem ainda não tem, cria ao abrir — era o que o "Abrir board compartilhado" fazia).
    // #936: dois "Meus estudos" iguais confundiam: o meu é sempre "Meu board" (o nome dado por mim vem embaixo) e o de
    // outra pessoa com o nome padrão vira "Board de Fulano"
    ...(boards ? [{ chave: "b-meu", titulo: "Meu board", tipo: "board" as const, detalhe: personalizado(boards.meu?.titulo), abrir: () => { abrirBoard(boards.meu?.id ?? null); onEntrar?.(); } }] : []),
    ...(boards?.compartilhados ?? []).map((b): Linha => {
      const nome = personalizado(b.titulo), de = b.donoNome ? `de ${b.donoNome}` : undefined;
      return { chave: `b-${b.id}`, titulo: nome ?? (b.donoNome ? `Board de ${b.donoNome}` : "Board compartilhado"), tipo: "board", detalhe: nome ? de : undefined, abrir: () => { abrirBoard(b.id); onEntrar?.(); } };
    }),
  ];
}

export default function EmGrupo({ naSidebar, cores, chave = 0, onEntrar }: {
  naSidebar: boolean;
  cores: { tinta: string; suave: string };
  /** mudar = ler de novo (a sidebar relê quando abre) */
  chave?: number;
  /** fora da Sala (a sidebar em outra tela): abrir um board também entra na Sala */
  onEntrar?: () => void;
}) {
  const linhas = useLinhasEmGrupo(chave, onEntrar);
  if (!linhas) return null;
  return <ListaEmGrupo linhas={linhas} naSidebar={naSidebar} cores={cores} />;
}

/** a lista do "Em grupo". `semTitulo`: na aba "Em grupo" da lista grande (#947) a aba já diz o nome */
export function ListaEmGrupo({ linhas, naSidebar, cores, semTitulo = false }: {
  linhas: LinhaEmGrupo[];
  naSidebar: boolean;
  cores: { tinta: string; suave: string };
  semTitulo?: boolean;
}) {
  const etiqueta = (tipo: Linha["tipo"]) => (
    <span className="shrink-0 rounded-full border px-1.5 text-[10.5px] leading-[16px]" style={{ borderColor: C.fio, color: C.traco, fontFamily: MONO }}>{tipo}</span>
  );

  if (naSidebar) {
    return (
      <section aria-label="Em grupo" className="mb-2">
        <p className="px-2 pb-1 pt-1 text-[12px]" style={{ color: cores.suave }}>Em grupo</p>
        {linhas.map((l) => {
          const dentro = (
            <>
              <span className="flex w-full min-w-0 items-center gap-1.5"><span className="min-w-0 flex-1 truncate">{l.titulo}</span>{etiqueta(l.tipo)}</span>
              {l.detalhe && <span className="truncate text-[12px]" style={{ color: cores.suave }}>{l.detalhe}</span>}
            </>
          );
          const cls = "z-foco flex w-full flex-col gap-0.5 rounded-[10px] px-2 py-1.5 text-left text-[13px]";
          return l.href
            ? <a key={l.chave} href={l.href} className={cls} style={{ color: cores.tinta }}>{dentro}</a>
            : <button key={l.chave} type="button" onClick={l.abrir} className={cls} style={{ color: cores.tinta }}>{dentro}</button>;
        })}
      </section>
    );
  }

  return (
    <section role="region" aria-label="Em grupo" className={semTitulo ? "" : "mt-6"}>
      {!semTitulo && <h2 className="mb-2 text-[11px] font-semibold tracking-[.06em]" style={{ color: cores.suave }}>EM GRUPO</h2>}
      {linhas.length === 0 && <p className="px-1 py-2 text-[13px]" style={{ color: cores.suave }}>Nada em grupo ainda.</p>}
      <ul className="flex flex-col gap-2">
        {linhas.map((l) => {
          const dentro = (
            <>
              <span className="flex w-full min-w-0 items-center gap-2">
                <span className="min-w-0 truncate text-[14px] font-semibold">{l.titulo}</span>
                {etiqueta(l.tipo)}
              </span>
              {l.detalhe && <span className="truncate text-[12px]" style={{ color: cores.suave }}>{l.detalhe}</span>}
            </>
          );
          const cls = "z-foco z-alvo flex w-full flex-col gap-1 rounded-[6px] border px-3.5 py-2.5 text-left";
          return (
            <li key={l.chave}>
              {l.href
                ? <a href={l.href} className={cls} style={{ borderColor: C.fio, color: cores.tinta }}>{dentro}</a>
                : <button type="button" onClick={l.abrir} className={cls} style={{ borderColor: C.fio, color: cores.tinta }}>{dentro}</button>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
