"use client";
/** Comparar duas respostas às cegas (lib/agent/comparacaoCega). Nenhum modelo é chamado: as respostas são coladas. Fechado por padrão. */
import { useState } from "react";
import { CRITERIOS, NOME_DO_CRITERIO, ataDaComparacao, fraseDaRodada, fraseDoPlacar, limpo, placarDaRodada, pronta, sortear, vazamentos, type Ordem, type Rodada, type Voto, type Votos } from "@/lib/agent/comparacaoCega";

const campo = "rounded border border-slate-300 bg-transparent px-2 py-1 text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const bt = "rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-slate-900 disabled:opacity-50 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const rot = "flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60";
type Fase = "colar" | "votar" | "revelada";
export default function ComparacaoCega({ semente }: { /** só para teste: fixa o sorteio */ semente?: number }) {
  const [nomeA, setNomeA] = useState(""), [nomeB, setNomeB] = useState(""), [pergunta, setPergunta] = useState(""), [respA, setRespA] = useState(""), [respB, setRespB] = useState("");
  const [fase, setFase] = useState<Fase>("colar"), [ordem, setOrdem] = useState<Ordem>("ab"), [votos, setVotos] = useState<Votos>({}), [rodadas, setRodadas] = useState<Rodada[]>([]), [recado, setRecado] = useState("");
  const avisos = respA.trim() && respB.trim() ? vazamentos(nomeA, nomeB, respA, respB) : [], iguais = avisos.some((a) => a.startsWith("As duas respostas são iguais"));
  const comecar = () => { setOrdem(sortear(semente ?? Math.floor(Math.random() * 2 ** 31))); setVotos({}); setFase("votar"); setRecado(""); };
  const atual: Rodada = { pergunta: limpo(pergunta, 2000), ordem, votos };
  const revelar = () => { setRodadas((v) => [...v, atual].slice(-200)); setFase("revelada"); };
  const outra = () => { setPergunta(""); setRespA(""); setRespB(""); setVotos({}); setFase("colar"); };
  const copiar = async () => { try { await navigator.clipboard.writeText(ataDaComparacao(rodadas, nomeA, nomeB)); setRecado("Ata copiada."); } catch { setRecado("Não consegui copiar agora."); } };
  const r1 = ordem === "ab" ? respA : respB, r2 = ordem === "ab" ? respB : respA;
  return (
    <details data-comparacao-cega>
      <summary className="w-fit cursor-pointer select-none rounded text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Comparar duas respostas às cegas</summary>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Cole a mesma pergunta respondida por dois modelos. As respostas aparecem em ordem sorteada e sem nome; você vota por critério e só então vê quem escreveu qual.</p>
      {fase === "colar" ? (
        <div className="mt-3 grid max-w-4xl gap-3">
          <label className={rot}>Pergunta ou lição<input value={pergunta} onChange={(e) => setPergunta(e.target.value)} className={campo} /></label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={rot}>Nome do primeiro modelo<input value={nomeA} onChange={(e) => setNomeA(e.target.value)} maxLength={60} className={campo} /></label>
            <label className={rot}>Nome do segundo modelo<input value={nomeB} onChange={(e) => setNomeB(e.target.value)} maxLength={60} className={campo} /></label>
            <label className={rot}>Resposta do primeiro modelo<textarea value={respA} onChange={(e) => setRespA(e.target.value)} rows={6} className={campo} /></label>
            <label className={rot}>Resposta do segundo modelo<textarea value={respB} onChange={(e) => setRespB(e.target.value)} rows={6} className={campo} /></label>
          </div>
          {avisos.length ? <ul data-avisos className="list-disc space-y-1 pl-5 text-sm text-amber-700 dark:text-amber-300">{avisos.map((a) => <li key={a}>{a}</li>)}</ul> : null}
          <div><button type="button" className={bt} disabled={!respA.trim() || !respB.trim() || iguais} onClick={comecar}>Começar a revisão às cegas</button></div>
          <p className="text-[13px] text-slate-600 dark:text-white/60">Quem cola sabe qual é qual. Para a revisão ser cega de verdade, uma pessoa cola e outra vota.</p>
        </div>
      ) : (
        <div className="mt-3 max-w-4xl text-sm text-slate-700 dark:text-white/75">
          {pergunta.trim() ? <p className="font-semibold text-slate-900 dark:text-white">{pergunta.trim()}</p> : null}
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            {[r1, r2].map((t, i) => <section key={i} data-resposta={i + 1} className="rounded border border-slate-300 p-3 dark:border-white/15"><h3 className="text-[13px] font-semibold text-slate-900 dark:text-white">Resposta {i + 1}{fase === "revelada" ? `: ${((i === 0) === (ordem === "ab") ? nomeA : nomeB).trim() || ((i === 0) === (ordem === "ab") ? "primeiro modelo" : "segundo modelo")}` : ""}</h3><p className="mt-1 whitespace-pre-wrap">{t}</p></section>)}
          </div>
          <div className="mt-3 space-y-2">
            {CRITERIOS.map((c) => (
              <fieldset key={c} data-criterio={c} disabled={fase === "revelada"} className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <legend className="float-left w-48 text-slate-900 dark:text-white">{NOME_DO_CRITERIO[c]}</legend>
                {([1, 2, "empate"] as Voto[]).map((v) => <label key={String(v)} className="flex items-center gap-1.5"><input type="radio" name={`cego-${c}`} checked={votos[c] === v} onChange={() => setVotos((x) => ({ ...x, [c]: v }))} />{v === "empate" ? "Empate" : `Resposta ${v}`}</label>)}
              </fieldset>
            ))}
          </div>
          {fase === "votar" ? (
            <div className="mt-3 flex flex-wrap gap-2"><button type="button" className={bt} disabled={!pronta(votos)} onClick={revelar}>Revelar quem escreveu</button><button type="button" className={bt} onClick={() => setFase("colar")}>Voltar sem votar</button></div>
          ) : (
            <div className="mt-3">
              <p role="status" className="font-semibold text-slate-900 dark:text-white">{fraseDaRodada(placarDaRodada(atual), nomeA, nomeB)}</p>
              <p data-placar className="mt-1">{fraseDoPlacar(rodadas, nomeA, nomeB)}</p>
              <div className="mt-2 flex flex-wrap gap-2"><button type="button" className={bt} onClick={outra}>Comparar outra pergunta</button><button type="button" className={bt} onClick={() => void copiar()}>Copiar a ata</button></div>
            </div>
          )}
        </div>
      )}
      <p aria-live="polite" className="mt-1 text-[13px] text-slate-600 dark:text-white/60">{recado}</p>
    </details>
  );
}
