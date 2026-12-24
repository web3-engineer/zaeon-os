"use client";
/**
 * A PRÉVIA da sala (/zz-estudo): o estudo de mentira (lib/estudo/exemplo) com a mesma sala, sem banco nem login.
 * useEstudoLocal faz o papel do useEstudo (tudo em memória, a pessoa é dona); ConversaPrevia é o chat de mentira
 * (respostaDeMentira) que "gera" um arquivo na lição escolhida.
 */
import { anotar, type EventoLicao, type ResultadoLicao } from "@/lib/estudo/resultado";
import { useCallback, useEffect, useRef, useState } from "react";
import { Send } from "lucide-react";
import { ESTUDO_EXEMPLO, respostaDeMentira } from "@/lib/estudo/exemplo";
import { caminhoDo, type Arquivo, type Estudo, type NoEstudo } from "@/lib/estudo/tipos";
import type { ArquivoSala, CursoSala, FonteEstudo, NovoArquivoSala, RespostaRevisao } from "./useEstudo";
import { C, ICONE, MONO, tom } from "./estilo";
import { exemploDaConversa } from "@/lib/estudo/progressoAluno";
import { EVT_PEDIR_AURA, pegarPedidoDaSala } from "@/lib/estudo/artefatos";

/**
 * O estado "ajustar" da prévia, posto POR CIMA do estudo de mentira (o ESTUDO_EXEMPLO fica só com o que a árvore
 * guardada aceita: validarArvore tira "ajustar" e os problemas, que no servidor vêm das revisões).
 */
const AJUSTES_DA_PREVIA: Record<string, Pick<NoEstudo, "revisao" | "problemas">> = {
  l11: {
    revisao: "ajustar",
    problemas: [
      { arquivoId: "a1", texto: "O resumo diz que o esfenoide é par, mas ele é ímpar. Corrija a lista dos ossos ímpares." },
      { arquivoId: "a2", texto: "O diagrama das suturas não mostra a sutura escamosa entre o parietal e o temporal." },
    ],
  },
};

/** aplica os ajustes de mentira (só no estudo da prévia, pelo id do nó) */
export function comAjustesDaPrevia(arvore: NoEstudo[]): NoEstudo[] {
  return arvore.map((n) => ({ ...n, ...(AJUSTES_DA_PREVIA[n.id] ?? {}), filhos: comAjustesDaPrevia(n.filhos) }));
}

export function useEstudoLocal(inicial: Estudo): FonteEstudo & { adicionarArquivo: (a: Arquivo) => void } {
  const [arvoreInicial] = useState(() => (inicial.id === ESTUDO_EXEMPLO.id ? comAjustesDaPrevia(inicial.arvore) : inicial.arvore));
  const [arvore, setArvoreState] = useState<NoEstudo[]>(arvoreInicial);
  const arvoreRef = useRef(arvoreInicial);
  const setArvore = useCallback((a: NoEstudo[] | ((x: NoEstudo[]) => NoEstudo[])) => {
    const n = typeof a === "function" ? a(arvoreRef.current) : a;
    arvoreRef.current = n; setArvoreState(n);
  }, []);
  const [arquivos, setArquivos] = useState<ArquivoSala[]>(inicial.arquivos);
  const [academico, setAcademico] = useState(false);
  const [curso, setCurso] = useState<CursoSala | null>(null);
  const [feitas, setFeitas] = useState<string[]>([]);
  const [resultados, setResultados] = useState<Record<string, ResultadoLicao>>({});
  return {
    academico, curso,
    // a revisão e a publicação de mentira: 1 s de espera, tudo em memória (nenhuma rota de verdade)
    revisar: useCallback(async (acad: boolean, noId?: string): Promise<RespostaRevisao | null> => {
      await new Promise((r) => setTimeout(r, 1000));
      if (acad) setAcademico(true);
      const feitos: RespostaRevisao["licoes"] = [];
      const marcar = (ns: NoEstudo[]): NoEstudo[] => ns.map((n) => {
        const filhos = marcar(n.filhos);
        if (n.tipo !== "licao" || n.revisao === "agentes" || n.revisao === "professor" || (noId && n.id !== noId)) return { ...n, filhos };
        feitos.push({ noId: n.id, revisao: "agentes" });
        return { id: n.id, tipo: n.tipo, titulo: n.titulo, revisao: "agentes", filhos }; // os problemas ficam pra trás
      });
      const nova = marcar(arvoreRef.current);
      arvoreRef.current = nova;
      setArvore(nova);
      return { licoes: feitos };
    }, []),
    publicar: useCallback(async () => {
      await new Promise((r) => setTimeout(r, 1000));
      setCurso({ slug: "anatomia-humana", versao: 1, status: "publicado" });
      return { ok: true as const, slug: "anatomia-humana", versao: 1 };
    }, []),
    retirar: useCallback(async () => { await new Promise((r) => setTimeout(r, 1000)); setCurso(null); return true; }, []),
    // #926: o progresso da prévia fica só na memória
    feitas,
    resultados,
    anotar: useCallback((licaoId: string, e: EventoLicao) => setResultados((r) => ({ ...r, [licaoId]: anotar(r[licaoId], e) })), []),
    marcarLicao: useCallback(async (licaoId: string, feito: boolean) => { setFeitas((f) => (feito ? [...new Set([...f, licaoId])] : f.filter((x) => x !== licaoId))); return true; }, []),
    estudo: { id: inicial.id, titulo: inicial.titulo, rev: inicial.rev, status: inicial.status, arvore },
    arquivos, papel: "dono", eu: null, carregando: false, erro: null, aviso: null, limparAviso: () => {},
    salvarArvore: useCallback(async (f) => { setArvore((a) => { try { return f(a); } catch { return a; } }); return true; }, []),
    moverArquivo: useCallback(async (id, noId) => { setArquivos((as) => as.map((a) => (a.id === id ? { ...a, noId } : a))); return true; }, []),
    renomearArquivo: useCallback(async (id, nome) => { setArquivos((as) => as.map((a) => (a.id === id ? { ...a, nome } : a))); return true; }, []),
    apagarArquivo: useCallback(async (id) => { setArquivos((as) => as.filter((a) => a.id !== id)); return true; }, []),
    // o "+" e o editor, na memória
    criarArquivo: useCallback(async (n: NovoArquivoSala) => {
      const id = `voce-${Date.now()}`;
      setArquivos((as) => [...as, { id, noId: n.noId, nome: n.nome, tipo: n.tipo, conteudo: n.conteudo, ...(n.lang ? { lang: n.lang } : {}), origem: "voce", criadoEm: Date.now() }]);
      return id;
    }, []),
    salvarConteudo: useCallback(async (id: string, conteudo: string) => { setArquivos((as) => as.map((a) => (a.id === id ? { ...a, conteudo } : a))); return true; }, []),
    recarregar: async () => {},
    adicionarArquivo: useCallback((a: Arquivo) => setArquivos((as) => [...as, a]), []),
  };
}

export function ConversaPrevia({ licao, arvore, arquivos, onArquivo, abrir }: {
  licao: string | null; arvore: NoEstudo[]; arquivos: ArquivoSala[];
  /** a conversa "gerou" um arquivo: a sala guarda, abre e carimba "salvo" */
  onArquivo: (a: Arquivo) => void;
  /** clicar no cartão do arquivo na conversa */
  abrir: (id: string) => void;
}) {
  const [msgs, setMsgs] = useState<{ de: "voce" | "aura"; texto: string; arquivo?: string }[]>([
    { de: "aura", texto: "Estamos na lição Crânio. O que você quer saber?" },
  ]);
  const [texto, setTexto] = useState("");
  const [pensando, setPensando] = useState(false);
  const fimChat = useRef<HTMLDivElement>(null);
  const caminhoLicao = licao ? caminhoDo(arvore, licao) : [];
  useEffect(() => { fimChat.current?.scrollIntoView?.({ block: "end" }); }, [msgs, pensando]);

  const enviar = (dado?: string) => {
    const pedido = (dado ?? texto).trim();
    if (!pedido || pensando || !licao) return;
    if (dado === undefined) setTexto("");
    setMsgs((m) => [...m, { de: "voce", texto: pedido }]);
    setPensando(true);
    setTimeout(() => {
      const r = respostaDeMentira(pedido, licao, Date.now());
      onArquivo(r.arquivo);
      setMsgs((m) => [...m, { de: "aura", texto: r.texto, arquivo: r.arquivo.id }]);
      setPensando(false);
    }, 900);
  };

  // o "Outra coisa" do "+" da sala chega aqui também
  const enviarRef = useRef(enviar);
  enviarRef.current = enviar;
  useEffect(() => {
    if (pensando) return;
    const tomar = () => { const t = pegarPedidoDaSala(); if (t) enviarRef.current(t); };
    tomar();
    window.addEventListener(EVT_PEDIR_AURA, tomar);
    return () => window.removeEventListener(EVT_PEDIR_AURA, tomar);
  }, [pensando]);

  return (
    <>
      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4" aria-live="polite">
        {msgs.map((m, i) => (
          <div key={i} className={m.de === "voce" ? "ml-8" : "mr-4"}>
            <div className="rounded-[4px] px-3 py-2 text-[13.5px] leading-relaxed" style={{ background: m.de === "voce" ? tom(C.traco, 10) : "transparent", border: m.de === "aura" ? `1px solid ${C.linha}` : undefined }}>
              {m.texto}
              {m.arquivo && (() => {
                const a = arquivos.find((x) => x.id === m.arquivo); if (!a) return null; const Ic = ICONE[a.tipo];
                return (
                  <button type="button" onClick={() => abrir(a.id)} className="z-foco mt-2 flex w-full items-center gap-2 rounded-[3px] border px-2 py-1.5 text-left text-[12.5px]" style={{ borderColor: C.fio }}>
                    <Ic className="h-3.5 w-3.5" style={{ color: C.ambarTexto }} /><span style={{ fontFamily: MONO }}>{a.nome}</span>
                    <span className="ml-auto" style={{ color: C.apagado }}>{caminhoDo(arvore, a.noId).at(-1)?.titulo}</span>
                  </button>
                );
              })()}
            </div>
          </div>
        ))}
        {pensando && <div className="mr-4 flex gap-1 px-3 py-2" aria-label="A Aura está escrevendo">{[0, 1, 2].map((i) => <i key={i} className="z-ponto h-1.5 w-1.5 rounded-full" style={{ background: C.traco, animationDelay: `${i * 0.15}s` }} />)}</div>}
        <div ref={fimChat} />
      </div>
      <form onSubmit={(e) => { e.preventDefault(); enviar(); }} className="border-t p-3" style={{ borderColor: C.linha }}>
        <div className="flex items-end gap-2 rounded-[4px] border px-2.5 py-2" style={{ borderColor: C.fio }}>
          <textarea
            value={texto} onChange={(e) => setTexto(e.target.value)} rows={2} aria-label="Mensagem"
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); enviar(); } }}
            placeholder={exemploDaConversa(caminhoLicao.at(-1)?.titulo)}
            className="min-w-0 flex-1 resize-none bg-transparent text-[13.5px] outline-none placeholder:opacity-50"
          />
          <button type="submit" disabled={!texto.trim() || pensando} aria-label="Enviar" className="z-foco grid h-8 w-8 place-items-center rounded-[3px] disabled:opacity-40" style={{ background: C.ambar, color: C.sobre }}><Send className="h-4 w-4" /></button>
        </div>
      </form>
    </>
  );
}
