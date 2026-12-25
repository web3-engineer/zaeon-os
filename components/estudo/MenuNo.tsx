"use client";
/**
 * MenuNo — o menu de um nó da árvore do estudo (só quem edita vê): renomear, nova lição (no módulo) ou nova pasta
 * (na lição/pasta), subir/descer entre os irmãos, apagar. Apagar diz quantos arquivos vão para "Sem lugar" (apagar nó
 * nunca apaga arquivo).
 * MenuArquivo — o menu do arquivo aberto (só quem edita): renomear, MOVER PARA outra lição ou pasta (o jeito de mover
 * sem arrastar: toque e teclado, #896 item 01) e apagar (só a linha do estudo; o documento do Studio e o trabalho da
 * pesquisa ficam onde estão). Apagar não pergunta: a sala mostra "Desfazer" (#896 item 05).
 * MenuEstudo — o menu do estudo no topo da sala: renomear (dono ou editor), apagar (só o dono; a confirmação diz quem
 * perde o acesso, #896 item 12).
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
        <button type="submit" disabled={!limpo} className="z-foco rounded-[3px] px-2.5 py-1 text-[12.5px] font-semibold disabled:opacity-40" style={{ background: C.ambar, color: C.sobre }}>{acao}</button>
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
  <button key={rotulo} type="button" role="menuitem" onClick={onClick} className="z-foco z-alvo block w-full rounded-[3px] px-2.5 py-1.5 text-left text-[13px]" style={{ color: perigo ? C.coral : C.tinta }}>{rotulo}</button>
);

/** um destino do "Mover para…" (lição ou pasta), já com o rótulo de leitura ("1.2 Limites laterais") */
export type Destino = { id: string; rotulo: string; nivel: number };

function Confirmar({ rotulo, titulo, texto, alerta, onCancelar, onOk }: { rotulo: string; titulo: string; texto?: string; alerta?: string | null; onCancelar: () => void; onOk: () => void }) {
  return (
    <div role="alertdialog" aria-label={rotulo}>
      <p className="text-[13px] font-semibold">{titulo}</p>
      {alerta && <p className="mt-1 text-[12.5px] leading-snug" style={{ color: C.coral }}>{alerta}</p>}
      {texto && <p className="mt-1 text-[12.5px] leading-snug" style={{ color: C.suave }}>{texto}</p>}
      <div className="mt-2.5 flex justify-end gap-1.5">
        <button type="button" onClick={onCancelar} className="z-foco rounded-[3px] px-2 py-1 text-[12.5px]" style={{ color: C.suave }}>Cancelar</button>
        <button type="button" onClick={onOk} className="z-foco rounded-[3px] px-2.5 py-1 text-[12.5px] font-semibold" style={{ background: C.coral, color: C.sobreCoral }}>Apagar</button>
      </div>
    </div>
  );
}

function Gatilho({ rotulo, aberto, onClick, children, caixa, largura = 230, toque = false }: { rotulo: string; aberto: boolean; onClick: () => void; children: ReactNode; caixa: RefObject<HTMLDivElement>; largura?: number; toque?: boolean }) {
  return (
    <div ref={caixa} className="relative shrink-0">
      <button
        type="button" aria-label={rotulo} aria-haspopup="menu" aria-expanded={aberto} onClick={onClick}
        className={`z-foco z-menu z-icone grid h-6 w-6 place-items-center rounded-[3px] ${toque ? "z-toque" : ""}`} style={{ color: C.apagado }}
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
export function MenuArquivo({ nome, onRenomear, onApagar, destinos, atual, onMover }: {
  nome: string; onRenomear: (nome: string) => void; onApagar: () => void;
  /** as lições e pastas para onde o arquivo pode ir; sem destinos (ou sem onMover) o "Mover para…" não aparece */
  destinos?: Destino[]; /** onde o arquivo está agora */ atual?: string; onMover?: (noId: string) => void;
}) {
  const { modo, setModo, caixa, fechar } = useMenu<"menu" | "renomear" | "mover">();
  const podeMover = !!(onMover && destinos && destinos.some((d) => d.id !== atual));
  let painel: ReactNode = null;
  if (modo === "menu") {
    painel = (
      <div role="menu" aria-label={`Ações de ${nome}`}>
        {itemMenu("Renomear", () => setModo("renomear"))}
        {podeMover && itemMenu("Mover para…", () => setModo("mover"))}
        {itemMenu("Apagar", () => { fechar(); onApagar(); }, true)}
      </div>
    );
  } else if (modo === "renomear") {
    painel = <CampoNome rotulo="Novo nome do arquivo" inicial={nome} acao="Salvar" onCancelar={fechar} onOk={(t) => { fechar(); onRenomear(t); }} />;
  } else if (modo === "mover" && destinos && onMover) {
    painel = (
      <div role="menu" aria-label={`Mover ${nome} para`} className="max-h-[calc(60*var(--z-vh,1vh))] overflow-y-auto">
        <p className="px-2.5 pb-1 pt-0.5 text-[12px]" style={{ color: C.apagado }}>Escolha a lição ou a pasta</p>
        {destinos.map((d) => (d.id === atual ? (
          <p key={d.id} className="py-1.5 pr-2.5 text-[13px]" style={{ color: C.suave, paddingLeft: 10 + d.nivel * 12 }}>{d.rotulo} · <span style={{ color: C.ambarTexto }}>aqui</span></p>
        ) : (
          <button key={d.id} type="button" role="menuitem" onClick={() => { fechar(); onMover(d.id); }} className="z-foco z-alvo block w-full rounded-[3px] py-1.5 pr-2.5 text-left text-[13px]" style={{ color: C.tinta, paddingLeft: 10 + d.nivel * 12 }}>{d.rotulo}</button>
        )))}
      </div>
    );
  }
  return <Gatilho rotulo="Mais ações do arquivo" aberto={!!modo} onClick={() => setModo((m) => (m ? null : "menu"))} caixa={caixa} largura={modo === "mover" ? 280 : 250}>{painel}</Gatilho>;
}

/** o menu do estudo, no topo da sala: renomear (quem edita) e apagar (`onApagar` só para o dono) */
export function MenuEstudo({ titulo, onRenomear, onApagar, quemPerde }: {
  titulo: string; onRenomear?: (titulo: string) => void; onApagar?: () => void;
  /** lê quem perde o acesso se o estudo for apagado ("2 pessoas vão perder o acesso: Ana e Bruno."); null = ninguém */
  quemPerde?: () => Promise<string | null>;
}) {
  const { modo, setModo, caixa, fechar } = useMenu<"menu" | "renomear" | "apagar">();
  const [alerta, setAlerta] = useState<string | null>(null);
  useEffect(() => {
    if (modo !== "apagar" || !quemPerde) { setAlerta(null); return; }
    let vivo = true;
    quemPerde().then((t) => { if (vivo) setAlerta(t); }).catch(() => {});
    return () => { vivo = false; };
  }, [modo, quemPerde]);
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
    painel = <Confirmar rotulo={`Apagar o estudo ${titulo}`} titulo={`Apagar o estudo “${titulo}”?`} alerta={alerta} texto="Os arquivos do Studio e os trabalhos não são apagados." onCancelar={fechar} onOk={() => { fechar(); onApagar(); }} />;
  }
  if (!onRenomear && !onApagar) return null;
  return <Gatilho rotulo="Mais ações do estudo" aberto={!!modo} onClick={() => setModo((m) => (m ? null : "menu"))} caixa={caixa} largura={280} toque>{painel}</Gatilho>;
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
