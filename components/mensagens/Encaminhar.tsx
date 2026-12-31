"use client";
/**
 * Encaminhar — a janela de ESCOLHER CONVERSAS (#988 ideia 9; #991 itens 4, 5 e 6).
 *
 * #991: tocar no nome MARCA com ✓ (antes já enviava); os escolhidos viram chips no topo (o ✕ tira); até 5 conversas de
 * uma vez (como no WhatsApp e no Discord, contra spam); nota opcional; um só botão "Enviar (N)". Se alguma falhar, a
 * janela fica aberta só com as que falharam marcadas, para tentar de novo.
 *
 * A mesma janela serve para: encaminhar uma mensagem (item 4), encaminhar várias selecionadas (item 6) e escrever uma
 * mensagem nova para várias conversas (item 5, `comTexto`). O fundo escuro cobre a tela toda; Esc e tocar fora fecham.
 */
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Search, X } from "lucide-react";
import AgentAvatar from "@/components/agents/AgentAvatar";
import AvatarPessoa, { AvatarGrupo } from "./AvatarPessoa";
import { casaBusca, ESMAECER_BORDAS } from "./ListaConversas";
import MiniaturaFoto from "./MiniaturaFoto";
import type { ItemLista } from "@/lib/mensagens/lista";
import { textoDaPrevia } from "@/lib/mensagens/emojisAgentes";
import { MAX_TEXTO_MENSAGEM } from "@/lib/mensagens/acoes";
import { TXT, TXT_2, TXT_MUDO, VIDRO_INPUT, VIDRO_POPOVER_SOLIDO } from "@/lib/canal/vidro";

export type Destino = ItemLista & { id: string };

/** #991: até quantas conversas de uma vez (WhatsApp e Discord usam 5) */
export const MAX_DESTINOS = 5;

/** as conversas para onde dá para encaminhar: as que já existem (têm id), sem a de agora, sem repetir */
export function destinosDeEncaminhar(lista: { agentes?: ItemLista[]; conversas?: ItemLista[] } | null, menos: string): Destino[] {
  const vistos = new Set<string>();
  const out: Destino[] = [];
  for (const i of [...(lista?.conversas ?? []), ...(lista?.agentes ?? [])]) {
    if (!i.id || i.id === menos || vistos.has(i.id)) continue;
    if (i.tipo === "agente" && !i.ultima) continue;
    vistos.add(i.id);
    out.push(i as Destino);
  }
  return out;
}

/** "Encaminhada para Ana" / "Encaminhada para 3 conversas" */
export function textoFeito(verbo: string, destinos: { titulo: string }[]): string {
  return destinos.length === 1 ? `${verbo} para ${destinos[0].titulo}` : `${verbo} para ${destinos.length} conversas`;
}

/** "Não foi para Ana e Bia. Tente de novo." */
export function textoFalhou(destinos: { titulo: string }[]): string {
  const nomes = destinos.map((d) => d.titulo);
  const lista = nomes.length > 1 ? `${nomes.slice(0, -1).join(", ")} e ${nomes.at(-1)}` : nomes[0] ?? "";
  return `Não foi para ${lista}. Tente de novo.`;
}

export default function Encaminhar({ titulo = "Encaminhar para…", texto, foto, comTexto = false, canalAtual = "", rotuloBusca = "Buscar conversa para encaminhar", onFechar, onEnviar }: {
  titulo?: string;
  /** a prévia do que vai (a mensagem encaminhada, ou "3 mensagens") */
  texto?: string;
  /** #1026 (item 3): a foto da mensagem encaminhada (aparece ao lado da prévia) */
  foto?: { canalId: string; id: string };
  /** #991 (item 5): em vez da prévia, um campo para escrever a mensagem nova */
  comTexto?: boolean;
  canalAtual?: string;
  rotuloBusca?: string;
  onFechar: () => void;
  /** manda para as escolhidas e devolve as que FALHARAM (vazio = foi tudo) */
  onEnviar: (destinos: Destino[], extra: { nota: string; texto: string }) => Promise<Destino[]>;
}) {
  const tituloId = useId();
  const [destinos, setDestinos] = useState<Destino[] | null>(null);
  const [busca, setBusca] = useState("");
  const [escolhidos, setEscolhidos] = useState<Destino[]>([]);
  const [nota, setNota] = useState("");
  const [mensagem, setMensagem] = useState("");
  const [mandando, setMandando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const campo = useRef<HTMLInputElement>(null);
  const campoTexto = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    let vivo = true;
    void fetch("/api/mensagens").then((r) => (r.ok ? r.json() : null)).catch(() => null)
      .then((j) => { if (vivo) { setDestinos(destinosDeEncaminhar(j, canalAtual)); if (!j) setErro("Não deu para carregar as conversas."); } });
    requestAnimationFrame(() => (comTexto ? campoTexto.current : campo.current)?.focus());
    return () => { vivo = false; };
  }, [canalAtual, comTexto]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onFechar(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onFechar]);

  const achados = useMemo(() => (destinos ?? []).filter((d) => casaBusca(d.titulo, busca)), [destinos, busca]);
  const marcado = (d: Destino) => escolhidos.some((x) => x.id === d.id);
  const cheio = escolhidos.length >= MAX_DESTINOS;
  const alternar = (d: Destino) => {
    setErro(null);
    if (marcado(d)) { setEscolhidos((xs) => xs.filter((x) => x.id !== d.id)); setAviso(null); return; }
    if (cheio) { setAviso(`Dá para mandar para até ${MAX_DESTINOS} conversas de uma vez.`); return; }
    setEscolhidos((xs) => [...xs, d]);
  };
  const textoNovo = mensagem.trim();
  const podeEnviar = escolhidos.length > 0 && !mandando && (!comTexto || (!!textoNovo && textoNovo.length <= MAX_TEXTO_MENSAGEM));
  const enviar = async () => {
    if (!podeEnviar) return;
    setMandando(true); setErro(null);
    const falharam = await onEnviar(escolhidos, { nota: nota.trim(), texto: textoNovo });
    setMandando(false);
    if (!falharam.length) { onFechar(); return; }
    setEscolhidos(falharam);
    setErro(textoFalhou(falharam));
  };

  return createPortal(
    <div data-encaminhar-fundo="" className="fixed inset-0 z-[600] flex items-start justify-center bg-slate-900/40 p-4 pt-[6vh] backdrop-blur-[2px] dark:bg-black/60" onClick={onFechar}>
      <div role="dialog" aria-modal="true" aria-labelledby={tituloId} data-encaminhar=""
        className={`flex max-h-[min(640px,calc(100%-2rem))] w-full max-w-[440px] flex-col rounded-3xl p-4 ${VIDRO_POPOVER_SOLIDO}`}
        onClick={(e) => e.stopPropagation()}>
        <div className="mb-2 flex items-center justify-between gap-3">
          <h2 id={tituloId} className={`text-[17px] font-bold ${TXT}`}>{titulo}</h2>
          <button type="button" onClick={onFechar} aria-label="Fechar"
            className={`flex h-9 w-9 items-center justify-center rounded-full border border-slate-300 hover:bg-slate-100 dark:border-white/15 dark:hover:bg-white/10 ${TXT_2}`}>
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
        {comTexto ? (
          <textarea ref={campoTexto} id="mensagens-enviar-varias-texto" name="mensagem-para-varias" value={mensagem} onChange={(e) => setMensagem(e.target.value)} rows={3}
            placeholder="Escreva a mensagem" aria-label="Mensagem para as conversas escolhidas"
            className={`mb-3 max-h-40 min-h-[76px] resize-none rounded-2xl px-3.5 py-2.5 text-[14px] leading-6 outline-none ${VIDRO_INPUT} ${TXT}`} />
        ) : (
          texto !== undefined && (
            <div className={`mb-3 flex items-center gap-2.5 rounded-xl bg-slate-900/[0.05] px-3 py-2 text-[13px] dark:bg-white/[0.06] ${TXT_2}`}>
              {foto && <MiniaturaFoto canalId={foto.canalId} id={foto.id} />}
              <p data-encaminhar-previa="" className="min-w-0 truncate">{textoDaPrevia(texto)}</p>
            </div>
          )
        )}
        <label className="flex items-center gap-2.5 rounded-2xl border border-cyan-600/50 bg-white px-3.5 py-2.5 focus-within:ring-2 focus-within:ring-cyan-500/40 dark:border-cyan-300/40 dark:bg-white/[0.04]">
          <Search className="h-4 w-4 shrink-0 text-cyan-700 dark:text-cyan-300" aria-hidden />
          <input ref={campo} id="mensagens-encaminhar-busca" name="encaminhar-busca" autoComplete="off" value={busca} onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar conversa" aria-label={rotuloBusca}
            className={`min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-slate-500 dark:placeholder:text-white/45 ${TXT}`} />
        </label>
        {/* #991: os escolhidos ficam à vista, com o ✕ para tirar */}
        {escolhidos.length > 0 && (
          <ul aria-label="Escolhidas" data-escolhidas="" className="mt-2 flex flex-wrap gap-1.5">
            {escolhidos.map((d) => (
              <li key={d.id}>
                <button type="button" onClick={() => alternar(d)} aria-label={`Tirar ${d.titulo}`}
                  className="flex min-h-[32px] items-center gap-1.5 rounded-full border border-cyan-600/40 bg-cyan-500/10 py-1 pl-3 pr-1.5 text-[12px] font-semibold text-cyan-900 hover:bg-cyan-500/20 dark:border-cyan-300/35 dark:text-cyan-100">
                  <span className="max-w-[140px] truncate">{d.titulo}</span>
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-black/10 dark:bg-white/15"><X className="h-3 w-3" aria-hidden /></span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="-mx-1 mt-2 min-h-0 flex-1 overflow-y-auto px-1 pb-1" style={ESMAECER_BORDAS}>
          {destinos === null ? <p role="status" className={`px-2.5 py-4 text-[13px] ${TXT_MUDO}`}>Carregando as conversas…</p>
            : !achados.length ? <p role="status" className={`px-2.5 py-4 text-[13px] ${TXT_2}`}>{busca.trim() ? `Nenhuma conversa encontrada para “${busca.trim()}”` : "Nenhuma outra conversa ainda."}</p>
            : (
              <ul aria-label="Conversas">
                {achados.map((d) => {
                  const ok = marcado(d);
                  const apagado = cheio && !ok;
                  return (
                    <li key={d.id}>
                      <button type="button" role="checkbox" aria-checked={ok} onClick={() => alternar(d)} disabled={mandando} data-apagado={apagado ? "sim" : undefined}
                        className={`flex w-full min-h-[52px] items-center gap-3 rounded-2xl px-2.5 py-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/60 disabled:opacity-60 ${ok ? "bg-cyan-500/10" : "hover:bg-cyan-500/10"} ${apagado ? "opacity-45" : ""}`}>
                        {d.tipo === "agente"
                          ? <AgentAvatar src={d.avatar} nome={d.titulo} size={38} agentId={d.chave} decorativa vivo={false} />
                          : d.tipo === "grupo" ? <AvatarGrupo membros={d.membros} agentes={d.agentesNoGrupo} tam={38} /> : <AvatarPessoa src={d.avatar} nome={d.titulo} chave={d.chave} tam={38} />}
                        <span className={`min-w-0 flex-1 truncate text-[14px] font-semibold ${TXT}`}>{d.titulo}</span>
                        <span aria-hidden className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${ok ? "border-cyan-500 bg-cyan-500 text-white dark:border-cyan-300 dark:bg-cyan-300 dark:text-slate-900" : "border-slate-300 dark:border-white/30"}`}>
                          {ok && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
        </div>
        <p data-contagem="" className={`mt-1 text-[12px] ${TXT_MUDO}`}>{escolhidos.length} de {MAX_DESTINOS} escolhidas</p>
        {aviso && <p role="status" data-limite="" className="mt-1.5 rounded-xl bg-amber-100 px-3 py-1.5 text-[12px] font-semibold text-amber-900 ring-1 ring-amber-300/70 dark:bg-amber-950 dark:text-amber-100 dark:ring-amber-400/40">{aviso}</p>}
        {!comTexto && (
          <input id="mensagens-encaminhar-nota" name="encaminhar-nota" autoComplete="off" value={nota} onChange={(e) => setNota(e.target.value)} maxLength={500}
            placeholder="Adicionar uma nota (opcional)" aria-label="Nota (opcional)"
            className={`mt-2 h-11 rounded-2xl px-3.5 text-[14px] outline-none ${VIDRO_INPUT} ${TXT}`} />
        )}
        {erro && <p role="alert" className="mt-2 text-[13px] font-semibold text-rose-600 dark:text-rose-300">{erro}</p>}
        <button type="button" onClick={() => void enviar()} disabled={!podeEnviar} data-enviar-escolhidas=""
          className="mt-2.5 flex min-h-[46px] items-center justify-center rounded-2xl bg-cyan-700 text-[15px] font-bold text-white transition-colors hover:bg-cyan-800 disabled:bg-slate-300 disabled:text-slate-600 dark:bg-cyan-400 dark:text-slate-900 dark:hover:bg-cyan-300 dark:disabled:bg-cyan-400/40 dark:disabled:text-slate-900/70">
          {mandando ? "Enviando…" : escolhidos.length ? `Enviar (${escolhidos.length})` : "Enviar"}
        </button>
      </div>
    </div>,
    document.body,
  );
}
