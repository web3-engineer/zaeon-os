"use client";
/**
 * Os ajustes do turno, fechados numa linha: esforço da resposta, não receber perguntas de volta, e "o que você faria?"
 * (o plano, sem rodar nada). Os ajustes ficam guardados neste aparelho.
 */
import { ataEmMarkdown } from "@/lib/docs/ataDaConversa";
import { useEffect, useState } from "react";
import { conversaEmMarkdown, nomeDoArquivo, type MsgExport } from "@/lib/docs/exportarMd";
import { markdownParaLatex } from "@/lib/docs/mdParaLatex";
import { baixarBlob, pedirPdfDoLatex } from "@/lib/docs/pedirPdfDoLatex";
import { conversaEmHtml } from "@/lib/docs/exportarHtml";
import { estimar } from "@/lib/llm/custo";
import { CHAVE_AJUSTES, gravarAjustes } from "@/lib/aparelho/historicoDeAjustes";
import { TrazerDeOutroAgente } from "./TrazerDeOutroAgente";
import { MAX_DA_CONVERSA } from "@/lib/chat/instrucoesDaConversa";
import { MAX_PASSOS, lerPlanoEditado, pedidoComPlano, planoEmTexto, planoMudou } from "@/lib/chat/planoEditado";
import { AfiarPedido } from "@/components/chat/AfiarPedido";
import { MAX_INSTRUCOES, MAX_META, NOME_ALCANCE, NOME_AULA, NOME_ESFORCO, NOME_REGISTRO, PARA_QUE_AULA, PACOTES_DE_REGRAS, PARA_QUE_REGISTRO, TODOS_OS_PACOTES, PREFERENCIAS_PADRAO, ehPadrao, lerPreferencias, orcamentoEmFrase, type Alcance, type Aula, type Esforco, type Preferencias, type Registro } from "@/lib/agent/preferenciasDoTurno";

const CHAVE = CHAVE_AJUSTES;
export function usePreferenciasDoTurno(): [Preferencias, (p: Preferencias) => void] {
  const [p, setP] = useState<Preferencias>(PREFERENCIAS_PADRAO);
  useEffect(() => { try { setP(lerPreferencias(JSON.parse(localStorage.getItem(CHAVE) ?? "null"))); } catch { /* fica o padrão */ } }, []);
  return [p, (n) => { setP(n); try { gravarAjustes(localStorage, n); } catch { /* sem armazenamento: vale só nesta visita */ } }];
}

type Plano = { passos: string[]; revisoes: number };
export function AjustesDoTurno({ valor, aoMudar, pedido, sala, contexto = 0, aoTrocarPedido, daConversa, aoMudarDaConversa, children }: { /** as instruções que valem só para a conversa aberta; sem `aoMudarDaConversa` o campo não aparece */ daConversa?: string; aoMudarDaConversa?: (texto: string) => void; /** troca o texto da caixa de mensagem (para "Afiar o pedido"); sem ele a ferramenta não aparece */ aoTrocarPedido?: (novo: string) => void; valor: Preferencias; aoMudar: (p: Preferencias) => void; pedido: string; sala: string; /** letras que vão junto com o pedido (a conversa até aqui), para a estimativa de gasto */ contexto?: number; children?: React.ReactNode }) {
  const [plano, setPlano] = useState<Plano | null>(null);
  const [estado, setEstado] = useState<"" | "vendo" | string>("");
  // o plano que a pessoa reescreve antes de mandar (lib/chat/planoEditado); null = ainda o que o agente propôs
  const [editado, setEditado] = useState<string | null>(null), [posto, setPosto] = useState(false);
  const ver = async () => {
    setEstado("vendo"); setPlano(null); setEditado(null); setPosto(false);
    try {
      const r = await fetch("/api/ai/chat/previa", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt: pedido, surface: sala }) });
      const j = await r.json().catch(() => null);
      if (!r.ok || !Array.isArray(j?.passos)) { setEstado(typeof j?.error === "string" ? j.error : "Não consegui montar o plano agora."); return; }
      setPlano({ passos: j.passos.map(String), revisoes: Number(j.revisoes) || 0 }); setEstado("");
    } catch { setEstado("Não consegui montar o plano agora."); }
  };
  const anel = "focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
  return (
    <details className="mb-1.5 px-1 text-xs text-slate-500 dark:text-white/50">
      <summary className={`cursor-pointer select-none w-fit rounded ${anel}`}>Ajustes{ehPadrao(valor) ? "" : `: ${[valor.esforco !== "normal" ? NOME_ESFORCO[valor.esforco].toLowerCase() : "", valor.semPerguntas ? "sem perguntas" : "", valor.semInternet ? "sem internet" : "", valor.soConsulta ? "só consulta" : "", valor.registro && valor.registro !== "livre" ? NOME_REGISTRO[valor.registro].toLowerCase() + (valor.registro === "ensina" && valor.aula && valor.aula !== "livre" ? ` (${NOME_AULA[valor.aula].toLowerCase()})` : "") : "", valor.alcance && valor.alcance !== "livre" ? NOME_ALCANCE[valor.alcance].toLowerCase() : "", valor.regras?.length ? (valor.regras.length === 1 ? "1 regra ligada" : `${valor.regras.length} regras ligadas`) : "", valor.instrucoes?.trim() ? "com instruções suas" : ""].filter(Boolean).join(", ")}`}{daConversa?.trim() ? <span data-marca-da-conversa>{" · com instruções desta conversa"}</span> : null}</summary>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
        <label className="flex items-center gap-1.5">Esforço
          <select value={valor.esforco} onChange={(e) => aoMudar({ ...valor, esforco: e.target.value as Esforco })} className={`rounded border border-slate-300 bg-transparent px-1.5 py-0.5 dark:border-white/15 ${anel}`}>
            {(Object.keys(NOME_ESFORCO) as Esforco[]).map((e) => <option key={e} value={e}>{NOME_ESFORCO[e]}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-1.5" title={PARA_QUE_REGISTRO[valor.registro ?? "livre"]}>O que a resposta faz
          <select data-registro value={valor.registro ?? "livre"} onChange={(e) => { const r = e.target.value as Registro, { registro: _fora, aula: _aula, ...resto } = valor; void _fora; void _aula; aoMudar(r === "livre" ? resto : { ...resto, registro: r }); }} className={`rounded border border-slate-300 bg-transparent px-1.5 py-0.5 dark:border-white/15 ${anel}`}>
            {(Object.keys(NOME_REGISTRO) as Registro[]).map((r) => <option key={r} value={r}>{NOME_REGISTRO[r]}</option>)}
          </select>
        </label>
        {valor.registro === "ensina" ? (
          <label className="flex items-center gap-1.5" title={PARA_QUE_AULA[valor.aula ?? "livre"]}>Estilo da aula
            <select data-aula value={valor.aula ?? "livre"} onChange={(e) => { const a = e.target.value as Aula, { aula: _fora, ...resto } = valor; void _fora; aoMudar(a === "livre" ? resto : { ...resto, aula: a }); }} className={`rounded border border-slate-300 bg-transparent px-1.5 py-0.5 dark:border-white/15 ${anel}`}>
              {(Object.keys(NOME_AULA) as Aula[]).map((a) => <option key={a} value={a}>{NOME_AULA[a]}</option>)}
            </select>
          </label>
        ) : null}
        {valor.registro === "ensina" && valor.aula && valor.aula !== "livre" ? <p data-aula-explica className="basis-full">{PARA_QUE_AULA[valor.aula]}</p> : null}
        {valor.registro && valor.registro !== "livre" ? <p data-registro-explica className="basis-full">{PARA_QUE_REGISTRO[valor.registro]}</p> : null}
        <label className="flex items-center gap-1.5" title={orcamentoEmFrase(valor.alcance)}>Tamanho da pesquisa
          <select data-alcance value={valor.alcance ?? "livre"} onChange={(e) => { const a = e.target.value as Alcance, { alcance: _fora, ...resto } = valor; void _fora; aoMudar(a === "livre" ? resto : { ...resto, alcance: a }); }} className={`rounded border border-slate-300 bg-transparent px-1.5 py-0.5 dark:border-white/15 ${anel}`}>
            {(Object.keys(NOME_ALCANCE) as Alcance[]).map((a) => <option key={a} value={a}>{NOME_ALCANCE[a]}</option>)}
          </select>
        </label>
        {valor.alcance && valor.alcance !== "livre" ? <p data-alcance-explica className="basis-full">{orcamentoEmFrase(valor.alcance)} É um pedido ao agente, não um teto: se as buscas não renderem, ele avisa no fim o que ficou abaixo.</p> : null}
        <label className="flex items-center gap-1.5"><input type="checkbox" checked={valor.semPerguntas} onChange={(e) => aoMudar({ ...valor, semPerguntas: e.target.checked })} />Não me faça perguntas de volta</label>
        <label className="flex items-center gap-1.5" title="As respostas usam só a conversa, os anexos, a sua base e a memória, até você desligar. Não vale para documentos e imagens gerados."><input type="checkbox" data-sem-internet checked={!!valor.semInternet} onChange={(e) => { const { semInternet: _fora, ...resto } = valor; void _fora; aoMudar(e.target.checked ? { ...resto, semInternet: true } : resto); }} />Não buscar na internet</label>
        <label className="flex items-center gap-1.5" title="A Aura lê, busca e explica, mas não cria nem altera nada (documento, imagem, arquivo na sua base) até você desligar."><input type="checkbox" data-so-consulta checked={!!valor.soConsulta} onChange={(e) => { const { soConsulta: _fora, ...resto } = valor; void _fora; aoMudar(e.target.checked ? { ...resto, soConsulta: true } : resto); }} />Só consultar, sem criar nem alterar</label>
        <button type="button" disabled={pedido.trim().length < 3 || estado === "vendo"} onClick={() => void ver()} className={`rounded border border-slate-300 px-2 py-0.5 disabled:opacity-50 dark:border-white/15 ${anel}`}>{estado === "vendo" ? "Montando o plano…" : "O que você faria?"}</button>
        {children}
        {aoTrocarPedido ? <AfiarPedido pedido={pedido} aoTrocar={aoTrocarPedido} /> : null}
        <details className="basis-full" data-pacotes-de-regras>
          <summary className={`w-fit cursor-pointer select-none rounded ${anel}`}>Regras sempre ligadas</summary>
          <p className="mt-1.5">O que você ligar aqui vale em toda resposta, neste aparelho, até você desligar.</p>
          <ul className="mt-1 flex flex-col gap-1">
            {TODOS_OS_PACOTES.map((k) => { const ligado = !!valor.regras?.includes(k); return (
              <li key={k}><label className="flex items-start gap-1.5" title={PACOTES_DE_REGRAS[k].regra}><input type="checkbox" className="mt-0.5" checked={ligado} onChange={() => { const novas = TODOS_OS_PACOTES.filter((x) => (x === k ? !ligado : !!valor.regras?.includes(x))), { regras: _fora, ...resto } = valor; void _fora; aoMudar(novas.length ? { ...resto, regras: novas } : resto); }} /><span>{PACOTES_DE_REGRAS[k].nome}</span></label></li>
            ); })}
          </ul>
        </details>
        <details className="basis-full">
          <summary className={`w-fit cursor-pointer select-none rounded ${anel}`}>Suas instruções para as respostas</summary>
          <label className="mt-1.5 block">Como você quer que eu responda (vale para as próximas mensagens, neste aparelho):
            <textarea value={valor.instrucoes ?? ""} maxLength={MAX_INSTRUCOES} rows={3} onChange={(e) => aoMudar({ ...valor, instrucoes: e.target.value })} placeholder="Por exemplo: respostas curtas, com um exemplo no fim." className={`mt-1 block w-full max-w-xl rounded border border-slate-300 bg-transparent p-1.5 text-slate-800 dark:border-white/15 dark:text-white/90 ${anel}`} />
          </label>
          <p className="mt-1">{(valor.instrucoes ?? "").length} de {MAX_INSTRUCOES} letras. Elas mudam o estilo da resposta, não as regras de fontes e de segurança.</p>
        </details>
        {aoMudarDaConversa ? (
          <details className="basis-full" data-instrucoes-da-conversa>
            <summary className={`w-fit cursor-pointer select-none rounded ${anel}`}>Instruções só desta conversa</summary>
            <label className="mt-1.5 block">Valem só para a conversa aberta e vão na frente das suas instruções gerais:
              <textarea data-campo-da-conversa value={daConversa ?? ""} maxLength={MAX_DA_CONVERSA} rows={2} onChange={(e) => aoMudarDaConversa(e.target.value)} placeholder="Por exemplo: nesta conversa, responda em inglês." className={`mt-1 block w-full max-w-xl rounded border border-slate-300 bg-transparent p-1.5 text-slate-800 dark:border-white/15 dark:text-white/90 ${anel}`} />
            </label>
            <p className="mt-1">{(daConversa ?? "").length} de {MAX_DA_CONVERSA} letras. Ficam guardadas neste aparelho, junto da conversa.</p>
          </details>
        ) : null}
        <TrazerDeOutroAgente valor={valor} aoMudar={aoMudar} />
        <details className="basis-full">
          <summary className={`w-fit cursor-pointer select-none rounded ${anel}`}>O que a resposta precisa ter</summary>
          <label className="mt-1.5 block">Diga o que precisa estar na resposta para você considerar pronta. Antes de entregar, eu confiro contra isso e aviso o que ficou faltando:
            <textarea value={valor.meta ?? ""} maxLength={MAX_META} rows={2} onChange={(e) => aoMudar({ ...valor, meta: e.target.value })} placeholder="Por exemplo: três fontes com ano e um exemplo numérico." className={`mt-1 block w-full max-w-xl rounded border border-slate-300 bg-transparent p-1.5 text-slate-800 dark:border-white/15 dark:text-white/90 ${anel}`} />
          </label>
          <p className="mt-1">{(valor.meta ?? "").length} de {MAX_META} letras.</p>
        </details>
      </div>
      {estado && estado !== "vendo" ? <p role="alert" className="mt-2">{estado}</p> : null}
      {plano ? (
        <div className="mt-2" aria-live="polite">
          <p>Nada foi feito ainda. Para este pedido eu faria:</p>
          <ol className="mt-1 list-decimal space-y-0.5 pl-5">{plano.passos.map((p, i) => <li key={i}>{p}</li>)}</ol>
          <p className="mt-1">{plano.revisoes ? `Depois, até ${plano.revisoes} ${plano.revisoes === 1 ? "revisão" : "revisões"} da resposta.` : "Sem revisão depois."}</p>
          <p className="mt-1" data-estimativa>{estimar(plano.passos.length > 3 ? "pesquisa" : "resposta", pedido.length + contexto).frase.replace(/\.$/, "")}, por alto.</p>
          {aoTrocarPedido ? (() => { const texto = editado ?? planoEmTexto(plano.passos), passos = lerPlanoEditado(texto); return (
            <details className="mt-1.5" data-mudar-plano>
              <summary className={`w-fit cursor-pointer select-none rounded ${anel}`}>Mudar este plano antes de mandar</summary>
              <label className="mt-1.5 block">Um passo por linha. Tire, troque a ordem ou escreva outro (até {MAX_PASSOS}):
                <textarea data-plano-editado value={texto} rows={Math.min(8, Math.max(3, texto.split("\n").length))} onChange={(e) => { setEditado(e.target.value); setPosto(false); }} className={`mt-1 block w-full max-w-xl rounded border border-slate-300 bg-transparent p-1.5 text-slate-800 dark:border-white/15 dark:text-white/90 ${anel}`} />
              </label>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <button type="button" data-por-plano disabled={!passos.length || !pedido.trim()} onClick={() => { aoTrocarPedido(pedidoComPlano(pedido, passos)); setPosto(true); }} className={`rounded border border-slate-300 px-2 py-0.5 disabled:opacity-50 dark:border-white/15 ${anel}`}>Pôr este plano no pedido</button>
                {editado !== null && planoMudou(plano.passos, editado) ? <button type="button" data-desfazer-plano onClick={() => { setEditado(null); setPosto(false); }} className={`rounded border border-slate-300 px-2 py-0.5 dark:border-white/15 ${anel}`}>Voltar ao plano proposto</button> : null}
              </div>
              <p className="mt-1" role="status">{posto ? "O plano está na caixa de mensagem, embaixo do pedido. Revise e envie." : "O plano vai escrito no pedido, como orientação: eu sigo a ordem e aviso no fim o passo que não pôde ser feito."}</p>
            </details>
          ); })() : null}
        </div>
      ) : null}
    </details>
  );
}

/** Baixar a conversa: em Markdown, ou em LaTeX (um .tex pronto para compilar fora daqui). */
export function BaixarConversa({ titulo, mensagens }: { titulo: string; mensagens: readonly MsgExport[] }) {
  const tem = mensagens.some((m) => m.text.trim());
  const baixar = (tipo: "md" | "tex" | "html" | "resumo") => {
    if (tipo === "resumo") { const u = URL.createObjectURL(new Blob([ataEmMarkdown(titulo, mensagens, { feitoEm: Date.now() })], { type: "text/markdown" })); const l = document.createElement("a"); l.href = u; l.download = nomeDoArquivo(`resumo ${titulo}`, "md"); l.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); return; }
    const ext = tipo;
    const md = conversaEmMarkdown(titulo, mensagens, { feitoEm: Date.now() });
    const url = URL.createObjectURL(new Blob([ext === "md" ? md : ext === "html" ? conversaEmHtml(titulo, mensagens, { feitoEm: Date.now() }) : markdownParaLatex(md)], { type: ext === "md" ? "text/markdown" : ext === "html" ? "text/html" : "application/x-tex" }));
    const a = document.createElement("a"); a.href = url; a.download = nomeDoArquivo(titulo, ext); a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const cls = "rounded border border-slate-300 px-2 py-0.5 disabled:opacity-50 dark:border-white/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
  // o PDF sai do mesmo .tex do botão ao lado, compilado no servidor (POST /api/docs/latex/pdf)
  const [pdf, setPdf] = useState<"parado" | "gerando" | string>("parado");
  const baixarPdf = async () => {
    setPdf("gerando");
    const r = await pedirPdfDoLatex({ tex: markdownParaLatex(conversaEmMarkdown(titulo, mensagens, { feitoEm: Date.now() })), nome: titulo });
    if (r.ok) { baixarBlob(r.blob, nomeDoArquivo(titulo, "pdf")); setPdf("parado"); } else setPdf([r.recado, ...r.motivos.slice(0, 2)].join(" "));
  };
  return (<>
    <button type="button" data-baixar-conversa disabled={!tem} onClick={() => baixar("md")} className={cls}>Baixar a conversa</button>
    <button type="button" disabled={!tem} onClick={() => baixar("tex")} className={cls}>Baixar em LaTeX</button>
    <button type="button" data-baixar-pdf disabled={!tem || pdf === "gerando"} onClick={baixarPdf} className={cls} title="A conversa diagramada em LaTeX e compilada em PDF">{pdf === "gerando" ? "Gerando o PDF…" : "Baixar em PDF"}</button>
    {pdf !== "parado" && pdf !== "gerando" ? <span role="alert" className="text-red-700 dark:text-red-300">{pdf}</span> : null}
    <button type="button" data-baixar-resumo disabled={!tem} onClick={() => baixar("resumo")} className={cls} title="O que foi perguntado, o começo de cada resposta, as fontes e o que ficou para depois, num arquivo que você pode editar">Baixar o resumo</button>
    <button type="button" disabled={!tem} onClick={() => baixar("html")} className={cls} title="Um arquivo só, que abre em qualquer navegador, para mandar a alguém">Baixar como página</button>
  </>);
}
