"use client";
/**
 * ConversaDaLicao — a coluna da conversa na sala do estudo. Cada pessoa tem as SUAS conversas no estudo; aqui ficam
 * as minhas desta lição (GET /api/ai/conversas?estudoId=&noId=) e "Nova conversa nesta lição", que liga a conversa
 * nova à lição ANTES da 1ª mensagem (PUT /api/estudo/[id] { conversa }). O chat é o de sempre (useAuraChat) e as
 * respostas saem no StructuredAnswerView. O que a conversa gera o servidor salva sozinho na lição (o turno e os
 * artefatos do Studio gravados na conversa). Lição que não existe mais → "Escolha onde salvar", e nada é enviado
 * até escolher. As minhas conversas do estudo cuja lição foi apagada (ou que nunca tiveram lição) ficam no grupo
 * "Sem lugar" (GET /api/ai/conversas?estudoId= traz o noId de cada uma): abrir uma trava o envio até escolher a lição.
 * A conversa começada fora da sala (o "cria um estudo" do chat principal, "Virar estudo", outro aparelho) não está no
 * navegador: o chat hidrata do servidor (GET /api/ai/transcript, surface estudos) e o turno seguinte leva o histórico.
 * Leitor não conversa.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Plus, Send } from "lucide-react";
import ChatMarkdown from "@/components/study/ChatMarkdown";
import StructuredAnswerView from "@/components/study/StructuredAnswerView";
import { podeEscrever, type Papel } from "@/lib/cartolina/access";
import { gravarArtefato, gravarTurno } from "@/lib/chat/conversasServidor";
import { novoId, tituloAPartirDe, TITULO_PADRAO, type Thread } from "@/lib/chat/threads";
import { mensagensDoTranscript, useAuraChat, type MsgAura } from "@/lib/chat/useAuraChat";
import { hydrateTranscript } from "@/lib/agent/transcriptClient";
import { idsDosNos } from "@/lib/estudo/arvore";
import { caminhoDo, type NoEstudo } from "@/lib/estudo/tipos";
import { gerarArtefato } from "@/lib/studio/studioClient";
import { blocoEmMarkdown } from "./blocoLegivel";
import { C, MONO } from "./estilo";
import { exemploDaConversa } from "@/lib/estudo/progressoAluno";
import { EVT_PEDIR_AURA, EVT_RASCUNHO_AURA, pegarPedidoDaSala, pegarRascunhoDaSala } from "@/lib/estudo/artefatos";

type Conversa = { id: string; titulo: string; tocadaEm: number };
type ConversaDoEstudo = Conversa & { noId?: string };
type Props = {
  estudoId: string;
  /** a lição (ou pasta) escolhida na árvore: é onde a conversa salva */
  noId: string | null;
  papel: Papel | null;
  arvore: NoEstudo[];
  /** "Escolha onde salvar": a sala passa a mostrar a lição escolhida */
  onEscolherLicao?: (noId: string) => void;
  /** um turno ou artefato acabou de ser gravado: a sala relê o estudo pra mostrar o arquivo novo */
  aoSalvar?: () => void;
  /** a conversa aberta mudou (null = nenhuma) — a aba Blueprint da Sala de Estudos mostra o blueprint dela */
  onConversaAtiva?: (scopeId: string | null) => void;
};

const licoesDe = (a: NoEstudo[]): NoEstudo[] => a.flatMap((n) => (n.tipo === "licao" ? [n] : []).concat(licoesDe(n.filhos)));
const JSON_H = { "Content-Type": "application/json" };

export default function ConversaDaLicao({ estudoId, noId, papel, arvore, onEscolherLicao, aoSalvar, onConversaAtiva }: Props) {
  const escreve = podeEscrever(papel);
  const idsArvore = useMemo(() => idsDosNos(arvore), [arvore]);
  const chaveIds = useMemo(() => [...idsArvore].sort().join(","), [idsArvore]);
  const orfao = !noId || !idsArvore.has(noId);
  const caminho = noId ? caminhoDo(arvore, noId) : [];
  // #926: estudo sem nenhuma lição — não há onde salvar: a sala manda criar a 1ª (nada de "não existe mais")
  const semLicoes = useMemo(() => licoesDe(arvore).length === 0, [arvore]);
  // a lição (não a pasta) desta conversa: o exemplo da caixa fala dela
  const exemplo = exemploDaConversa([...caminho].reverse().find((n) => n.tipo === "licao")?.titulo);
  const [conversas, setConversas] = useState<Conversa[] | null>(null);
  const [novas, setNovas] = useState<(Conversa & { noId: string })[]>([]);
  const [ativa, setAtiva] = useState<string | null>(null);
  const [pendente, setPendente] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [criando, setCriando] = useState(false);
  /** TODAS as minhas conversas deste estudo, com a lição de cada uma (pra achar as que ficaram sem lugar) */
  const [doEstudo, setDoEstudo] = useState<ConversaDoEstudo[]>([]);
  /** a conversa que acabou de ser levada pra outra lição continua aberta lá */
  const manter = useRef<string | null>(null);

  // as MINHAS conversas desta lição
  useEffect(() => {
    if (!escreve || !noId) { setConversas([]); setAtiva(null); return; }
    let vivo = true;
    setConversas(null);
    // trocou de lição: a conversa da lição de antes sai da tela (senão um envio no meio da troca salvaria lá)
    if (!manter.current) setAtiva(null);
    const qs = new URLSearchParams({ surface: "estudos", estudoId, noId });
    fetch(`/api/ai/conversas?${qs}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { conversas: [] }))
      .catch(() => ({ conversas: [] }))
      .then((d: { conversas?: Conversa[] }) => {
        if (!vivo) return;
        const lista = Array.isArray(d.conversas) ? d.conversas : [];
        setConversas(lista);
        const querida = manter.current;
        manter.current = null;
        setAtiva(querida ?? lista[0]?.id ?? null);
      });
    return () => { vivo = false; };
  }, [estudoId, noId, escreve]);

  // as minhas conversas do estudo inteiro (relê quando a árvore muda: uma lição apagada deixa conversas sem lugar)
  useEffect(() => {
    if (!escreve) { setDoEstudo([]); return; }
    let vivo = true;
    fetch(`/api/ai/conversas?${new URLSearchParams({ surface: "estudos", estudoId })}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { conversas: [] }))
      .catch(() => ({ conversas: [] }))
      .then((d: { conversas?: ConversaDoEstudo[] }) => { if (vivo) setDoEstudo(Array.isArray(d.conversas) ? d.conversas : []); });
    return () => { vivo = false; };
  }, [estudoId, escreve, chaveIds]);

  const todas = useMemo(() => {
    const doServidor = conversas ?? [];
    const locais = novas.filter((c) => c.noId === noId && !doServidor.some((s) => s.id === c.id));
    return [...locais, ...doServidor];
  }, [conversas, novas, noId]);
  /** sem lugar = sem lição, ou com a lição fora da árvore (e não é uma conversa da lição na tela, nem uma recém-religada) */
  const semLugar = useMemo(() => doEstudo.filter((c) =>
    (!c.noId || !idsArvore.has(c.noId)) && !todas.some((t) => t.id === c.id) && !novas.some((n) => n.id === c.id && idsArvore.has(n.noId)),
  ), [doEstudo, idsArvore, todas, novas]);
  const ativaSemLugar = !!ativa && semLugar.some((c) => c.id === ativa);
  const travado = orfao || ativaSemLugar;
  const conversaAtiva = todas.find((c) => c.id === ativa) ?? semLugar.find((c) => c.id === ativa)
    ?? (ativa ? { id: ativa, titulo: TITULO_PADRAO, tocadaEm: Date.now() } : null);
  const avisarAtiva = useRef(onConversaAtiva);
  avisarAtiva.current = onConversaAtiva;
  useEffect(() => { avisarAtiva.current?.(ativa); }, [ativa]);

  const ligar = useCallback(async (scopeId: string, alvo: string) => {
    const r = await fetch(`/api/estudo/${encodeURIComponent(estudoId)}`, { method: "PUT", headers: JSON_H, body: JSON.stringify({ conversa: { scopeId, noId: alvo } }) }).catch(() => null);
    return !!r?.ok;
  }, [estudoId]);

  /** cria a conversa e liga à lição; só depois ela recebe mensagens */
  const novaConversa = useCallback(async (): Promise<string | null> => {
    if (!noId || orfao || criando) return null;
    setCriando(true);
    setErro(null);
    const id = novoId();
    const ok = await ligar(id, noId);
    setCriando(false);
    if (!ok) { setErro("Não consegui abrir uma conversa nesta lição. Tente de novo."); return null; }
    setNovas((ns) => [{ id, titulo: TITULO_PADRAO, tocadaEm: Date.now(), noId }, ...ns]);
    setAtiva(id);
    return id;
  }, [noId, orfao, criando, ligar]);

  const escolher = async (alvo: string) => {
    if (!alvo) return;
    if (ativa) {
      if (!(await ligar(ativa, alvo))) { setErro("Não consegui mudar onde a conversa salva."); return; }
      // só quando a sala vai trocar de lição: religada à lição que já está na tela, nada recarrega pra consumir isso
      // e a marca ficaria presa, segurando a conversa aberta na PRÓXIMA troca (salvando na lição de antes)
      if (alvo !== noId) manter.current = ativa;
      const c = conversaAtiva;
      if (c) setNovas((ns) => [{ ...c, noId: alvo }, ...ns.filter((x) => x.id !== c.id)]);
      setDoEstudo((ds) => ds.map((x) => (x.id === ativa ? { ...x, noId: alvo } : x)));
    }
    onEscolherLicao?.(alvo);
  };

  const enviarSemConversa = async (texto: string) => {
    const id = await novaConversa();
    if (id) setPendente(texto);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-b px-4 pb-3 pt-1" style={{ borderColor: C.linha }}>
        {!escreve ? (
          <p className="text-[12px] leading-snug" style={{ color: C.suave }}>
            {orfao ? "Sem lição escolhida" : <>Lição <span style={{ color: C.ambarTexto }}>{caminho.map((n) => n.titulo).join(" › ")}</span></>}
          </p>
        ) : semLicoes ? (
          <p className="text-[12px] leading-snug" style={{ color: C.suave }}>Este estudo ainda não tem lição. Crie a 1ª para conversar: o que a conversa gerar fica guardado nela.</p>
        ) : travado ? (
          <label className="block text-[12px]" style={{ color: C.ambarTexto }}>
            <span>Escolha onde salvar</span>
            <select
              aria-label="Escolha onde salvar" value="" onChange={(e) => void escolher(e.target.value)}
              className="mt-1 w-full rounded-[3px] border bg-transparent px-2 py-1 text-[13px]" style={{ borderColor: C.ambar, color: C.tinta }}
            >
              <option value="" style={{ color: "#000" }}>Escolha uma lição</option>
              {licoesDe(arvore).map((l) => <option key={l.id} value={l.id} style={{ color: "#000" }}>{caminhoDo(arvore, l.id).map((n) => n.titulo).join(" › ")}</option>)}
            </select>
            <span className="mt-1 block" style={{ color: C.suave }}>
              {!noId ? "Escolha em qual lição salvar. Até você escolher, nada é salvo." : orfao ? "A lição desta conversa não existe mais. Até você escolher, nada é salvo." : "Esta conversa está sem lição. Até você escolher, nada é salvo."}
            </span>
          </label>
        ) : (
          <p className="text-[12px] leading-snug" style={{ color: C.suave }}>
            <span>Salvando em</span> <span style={{ color: C.ambarTexto }}>{caminho.map((n) => n.titulo).join(" › ")}</span>
          </p>
        )}
        {escreve && !semLicoes && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {todas.slice(0, 6).map((c) => (
              <button
                key={c.id} type="button" onClick={() => setAtiva(c.id)} aria-pressed={c.id === ativa}
                className="z-foco max-w-[150px] truncate rounded-[3px] border px-2 py-0.5 text-[12px]"
                style={{ borderColor: c.id === ativa ? C.ambar : C.linha, color: c.id === ativa ? C.ambarTexto : C.suave }}
              >
                {c.titulo}
              </button>
            ))}
            {!orfao && (
              <button type="button" onClick={() => void novaConversa()} disabled={criando} className="z-foco flex items-center gap-1 rounded-[3px] px-1.5 py-0.5 text-[12px] disabled:opacity-40" style={{ color: C.traco }}>
                <Plus className="h-3.5 w-3.5" aria-hidden /> Nova conversa nesta lição
              </button>
            )}
          </div>
        )}
        {escreve && semLugar.length > 0 && (
          <div role="group" aria-label="Sem lugar" className="mt-2">
            <p className="text-[12px]" style={{ color: C.apagado }}>Sem lugar</p>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              {semLugar.slice(0, 6).map((c) => (
                <button
                  key={c.id} type="button" onClick={() => setAtiva(c.id)} aria-pressed={c.id === ativa}
                  className="z-foco flex max-w-[220px] items-center gap-1.5 rounded-[3px] border border-dashed px-2 py-0.5 text-[12px]"
                  style={{ borderColor: c.id === ativa ? C.ambar : C.linha, color: c.id === ativa ? C.ambarTexto : C.suave }}
                >
                  <span className="truncate">{c.titulo}</span>
                  <span className="shrink-0 text-[12px]" style={{ color: C.ambarTexto }}>Escolha onde salvar</span>
                </button>
              ))}
            </div>
          </div>
        )}
        {erro && <p role="alert" className="mt-1.5 text-[12px]" style={{ color: C.coral }}>{erro}</p>}
      </div>

      {!escreve ? (
        <div className="grid flex-1 place-items-center p-6 text-center">
          <p className="max-w-[30ch] text-[13px] leading-relaxed" style={{ color: C.suave }}>Você tem só leitura neste estudo. As conversas ficam com quem edita.</p>
        </div>
      ) : conversaAtiva ? (
        <Chat
          key={conversaAtiva.id} conversa={conversaAtiva} travado={travado} primeira={pendente} onPrimeira={() => setPendente(null)}
          aoSalvar={aoSalvar} exemplo={exemplo}
        />
      ) : (
        <>
          <div className="grid flex-1 place-items-center p-6 text-center">
            <p className="max-w-[32ch] text-[13px] leading-relaxed" style={{ color: C.suave }}>
              {semLicoes ? "Crie a 1ª lição na árvore e volte aqui." : conversas === null ? "Abrindo as conversas…" : "Peça algo: o que a conversa gerar fica guardado nesta lição."}
            </p>
          </div>
          <Caixa travado={orfao || criando || conversas === null} enviando={criando} exemplo={exemplo} onEnviar={(t) => void enviarSemConversa(t)} />
        </>
      )}
    </div>
  );
}

function Chat({ conversa, travado, primeira, onPrimeira, aoSalvar, exemplo }: {
  conversa: Conversa; travado: boolean; primeira: string | null; onPrimeira: () => void; aoSalvar?: () => void; exemplo: string;
}) {
  const scopeId = conversa.id;
  const [gerando, setGerando] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ texto: string; cor: string } | null>(null);
  /** o que o Studio devolveu SEM número (guia, cartões, imagem sem id…): aparece aqui, mas não fica na lição */
  const [soltos, setSoltos] = useState<{ id: string; titulo: string; markdown: string; dataUrl?: string }[]>([]);
  const criadaEm = useRef(Date.now());
  const msgsRef = useRef<MsgAura[]>([]);
  const aoSalvarRef = useRef(aoSalvar);
  aoSalvarRef.current = aoSalvar;

  const thread = useCallback((): Thread => {
    const pergunta = msgsRef.current.find((m) => m.role === "user")?.text;
    const titulo = conversa.titulo && conversa.titulo !== TITULO_PADRAO ? conversa.titulo : pergunta ? tituloAPartirDe(pergunta) : TITULO_PADRAO;
    return { id: scopeId, titulo, criadaEm: criadaEm.current, tocadaEm: Date.now() };
  }, [scopeId, conversa.titulo]);

  const onAcao = useCallback(async (a: { kind: string; topic: string }) => {
    setGerando(a.kind);
    setAviso(null);
    // sem spaceId: a sala do estudo não tem um StudySpace (o desktop usa o estudo em foco ou cria um); o texto do
    // Studio sai do assunto pedido
    const r = await gerarArtefato(a.kind, { topic: a.topic, sala: "estudos" }).catch(() => ({ tipo: "erro" as const }));
    setGerando(null);
    if (r.tipo === "pronto" && r.bloco.artifactId) {
      // gravado na conversa, o servidor anexa o artefato na lição dela
      gravarArtefato("estudos", thread(), { studioKind: r.bloco.studioKind, artifactId: r.bloco.artifactId, title: r.bloco.title || a.topic });
      setAviso({ texto: "Pronto: guardado na lição.", cor: C.verde });
      setTimeout(() => aoSalvarRef.current?.(), 1500);
    } else if (r.tipo === "pronto") {
      const titulo = r.bloco.title || a.topic;
      setSoltos((ss) => [...ss, { id: `${Date.now()}-${ss.length}`, titulo, markdown: blocoEmMarkdown({ ...r.bloco, title: titulo }), ...(r.bloco.dataUrl ? { dataUrl: r.bloco.dataUrl } : {}) }]);
      setAviso({ texto: "Isso ainda não fica guardado na lição.", cor: C.ambar });
    } else if (r.tipo === "erro") setAviso({ texto: "Não consegui gerar isso agora.", cor: C.coral });
  }, [thread]);

  // a conversa começada fora da sala (chat principal, Virar estudo, outro aparelho) vem do servidor; a lista desta
  // sala é a das conversas "estudos", e é lá que o L1 delas mora
  const hidratar = useCallback(() => hydrateTranscript("estudos", scopeId).then(mensagensDoTranscript), [scopeId]);
  const { mensagens, enviar, enviando } = useAuraChat({ scopeId, surface: "estudos", onAcao: (a) => void onAcao(a), hidratar });
  msgsRef.current = mensagens;

  // a 1ª mensagem de uma conversa recém-ligada à lição
  const enviou = useRef(false);
  useEffect(() => {
    if (!primeira || enviou.current) return;
    enviou.current = true;
    onPrimeira();
    void enviar(primeira);
  }, [primeira, enviar, onPrimeira]);

  // turno que terminou AQUI (não o que voltou do navegador) vai pro servidor: a conversa aparece na lista e o
  // salvar automático do servidor já guardou na lição o que ela gerou
  const emCurso = useRef<Set<string>>(new Set());
  const gravados = useRef<Set<string>>(new Set());
  useEffect(() => {
    mensagens.forEach((m, i) => {
      if (m.role !== "assistant") return;
      if (m.chegando) { emCurso.current.add(m.id); return; }
      if (!emCurso.current.has(m.id) || gravados.current.has(m.id) || m.erro || m.pendente || !m.text) return;
      gravados.current.add(m.id);
      const pergunta = [...mensagens.slice(0, i)].reverse().find((x) => x.role === "user")?.text ?? "";
      gravarTurno("estudos", thread(), pergunta, m.text);
      aoSalvarRef.current?.();
    });
  }, [mensagens, thread]);

  const fim = useRef<HTMLDivElement>(null);
  useEffect(() => { fim.current?.scrollIntoView?.({ block: "end" }); }, [mensagens, gerando, soltos]);

  return (
    <>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4" aria-live="polite">
        {mensagens.length === 0 && <p className="text-[13px] leading-relaxed" style={{ color: C.suave }}>Peça algo: o que a conversa gerar fica guardado nesta lição.</p>}
        {mensagens.map((m) => (
          <div key={m.id} className={m.role === "user" ? "ml-8" : "mr-2"}>
            {m.role === "user" ? (
              <div className="rounded-[4px] px-3 py-2 text-[13.5px] leading-relaxed" style={{ background: "rgba(127,224,255,.1)" }}>{m.text}</div>
            ) : m.chegando && !m.text ? (
              <div className="flex items-center gap-2 px-3 py-2" aria-label="A Aura está escrevendo">
                {[0, 1, 2].map((i) => <i key={i} className="z-ponto h-1.5 w-1.5 rounded-full" style={{ background: C.traco, animationDelay: `${i * 0.15}s` }} />)}
                {m.fase && <span className="text-[12px]" style={{ color: C.apagado }}>{m.fase}</span>}
              </div>
            ) : (
              <div className="rounded-[4px] px-3 py-2 text-[13.5px] leading-relaxed" style={{ border: `1px solid ${C.linha}`, color: m.erro ? C.coral : undefined }}>
                {m.answer ? <StructuredAnswerView answer={m.answer} /> : <ChatMarkdown text={m.text} />}
              </div>
            )}
          </div>
        ))}
        {gerando && <p className="text-[12.5px]" style={{ color: C.traco, fontFamily: MONO }}>Gerando {gerando}…</p>}
        {soltos.map((x) => (
          <div key={x.id} className="mr-2 rounded-[4px] px-3 py-2 text-[13.5px] leading-relaxed" style={{ border: `1px dashed ${C.fio}` }}>
            {x.dataUrl && <img src={x.dataUrl} alt={x.titulo} className="mb-2 w-full rounded-[3px]" />}
            {x.markdown && (!x.dataUrl || x.markdown !== `## ${x.titulo}`) && <ChatMarkdown text={x.markdown} />}
          </div>
        ))}
        {aviso && <p className="text-[12.5px]" style={{ color: aviso.cor }}>{aviso.texto}</p>}
        <div ref={fim} />
      </div>
      <Caixa travado={travado} enviando={enviando} exemplo={exemplo} onEnviar={(t) => void enviar(t)} />
    </>
  );
}

function Caixa({ travado, enviando, exemplo, onEnviar }: { travado: boolean; enviando: boolean; exemplo: string; onEnviar: (t: string) => void }) {
  const [texto, setTexto] = useState("");
  const pode = !travado && !enviando && !!texto.trim();
  const mandar = () => { if (!pode) return; const t = texto.trim(); setTexto(""); onEnviar(t); };
  // o "Outra coisa" do "+" da sala: o pedido guardado sai assim que esta caixa pode mandar
  const enviarRef = useRef(onEnviar);
  enviarRef.current = onEnviar;
  useEffect(() => {
    if (travado || enviando) return;
    const tomar = () => { const t = pegarPedidoDaSala(); if (t) enviarRef.current(t); };
    tomar();
    window.addEventListener(EVT_PEDIR_AURA, tomar);
    return () => window.removeEventListener(EVT_PEDIR_AURA, tomar);
  }, [travado, enviando]);
  // dez/2026: a dúvida de dentro do texto chega como a pergunta começada ("Sobre “X”: "); a pessoa termina de escrever
  const caixaRef = useRef<HTMLTextAreaElement | null>(null);
  useEffect(() => {
    const tomar = () => {
      const t = pegarRascunhoDaSala(); if (!t) return;
      setTexto(t);
      setTimeout(() => { const el = caixaRef.current; if (el) { el.focus(); el.setSelectionRange(t.length, t.length); } }, 0);
    };
    tomar();
    window.addEventListener(EVT_RASCUNHO_AURA, tomar);
    return () => window.removeEventListener(EVT_RASCUNHO_AURA, tomar);
  }, []);
  return (
    <form onSubmit={(e) => { e.preventDefault(); mandar(); }} className="shrink-0 border-t p-3" style={{ borderColor: C.linha }}>
      <div className="flex items-end gap-2 rounded-[4px] border px-2.5 py-2" style={{ borderColor: C.fio, opacity: travado ? 0.55 : 1 }}>
        <textarea
          ref={caixaRef} value={texto} onChange={(e) => setTexto(e.target.value)} rows={2} aria-label="Mensagem" disabled={travado}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); mandar(); } }}
          placeholder={travado ? "Escolha onde salvar primeiro" : exemplo}
          className="min-w-0 flex-1 resize-none bg-transparent text-[13.5px] outline-none placeholder:opacity-50"
        />
        <button type="submit" disabled={!pode} aria-label="Enviar" className="z-foco grid h-8 w-8 place-items-center rounded-[3px] disabled:opacity-40" style={{ background: C.ambar, color: C.sobre }}><Send className="h-4 w-4" /></button>
      </div>
    </form>
  );
}
