"use client";
/**
 * VersoesCortadas — o que a conversa tinha antes de uma pergunta ser editada (lib/chat/versoesCortadas). Fechado numa
 * linha acima da caixa de mensagem; aberto, cada versão mostra as mensagens que foram cortadas, só para ler, com um botão
 * que traz a pergunta antiga de volta à caixa. Sem versão guardada, não ocupa a tela.
 */
import { perguntaDaVersao, type VersaoCortada } from "@/lib/chat/versoesCortadas";

const anel = "focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const botao = `rounded border border-slate-300 px-2 py-0.5 disabled:opacity-50 dark:border-white/15 ${anel}`;
const quando = (em: number) => { try { return new Date(em).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }); } catch { return ""; } };

export function VersoesCortadas({ versoes, ocupado, aoUsarPergunta, aoEsquecer }: { versoes: readonly VersaoCortada[]; ocupado?: boolean; aoUsarPergunta: (texto: string) => void; aoEsquecer: () => void }) {
  if (!versoes.length) return null;
  return (
    <details data-versoes-cortadas className="mb-1.5 px-1 text-xs text-slate-500 dark:text-white/50">
      <summary className={`w-fit cursor-pointer select-none rounded ${anel}`}>{versoes.length === 1 ? "1 versão anterior desta conversa" : `${versoes.length} versões anteriores desta conversa`}</summary>
      <p className="mt-1 max-w-xl">O que a conversa tinha antes de você editar uma pergunta. Fica só neste aparelho e é só para ler: eu não releio isto ao responder.</p>
      <ul className="mt-1 space-y-1">
        {versoes.map((v, i) => { const pergunta = perguntaDaVersao(v); return (
          <li key={`${v.em}-${i}`}>
            <details data-versao>
              <summary className={`cursor-pointer select-none rounded ${anel}`}><span className="tabular-nums">{quando(v.em)}</span>{pergunta ? <> — {pergunta.length > 70 ? `${pergunta.slice(0, 70)}…` : pergunta}</> : null}</summary>
              <ol className="mt-1 max-h-60 space-y-1 overflow-y-auto border-l border-slate-300 pl-2 dark:border-white/15">
                {v.mensagens.map((m, j) => <li key={j} data-de={m.de} className="whitespace-pre-wrap break-words"><span className="font-semibold text-slate-600 dark:text-white/70">{m.de === "pessoa" ? "Você" : "Resposta"}:</span> {m.texto}</li>)}
              </ol>
              {pergunta ? <button type="button" data-usar-pergunta disabled={ocupado} onClick={() => aoUsarPergunta(pergunta)} className={`mt-1 ${botao}`}>Pôr esta pergunta na caixa de mensagem</button> : null}
            </details>
          </li>
        ); })}
      </ul>
      <button type="button" data-esquecer-versoes onClick={aoEsquecer} className={`mt-1.5 ${botao}`}>Apagar as versões anteriores</button>
    </details>
  );
}
