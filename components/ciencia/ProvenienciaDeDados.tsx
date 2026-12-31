"use client";
/** Proveniência de dados: os arquivos escolhidos ganham impressão digital (SHA-256) e viram um manifesto para baixar;
 *  colando um manifesto antigo, a tela diz o que mudou desde então (lib/scholar/proveniencia). Os arquivos são lidos
 *  no aparelho e não são enviados. Fechado por padrão. */
import { useMemo, useState } from "react";
import { nomeDoArquivo } from "@/lib/docs/exportarMd";
import { MAX_ARQUIVOS, MAX_BYTES, comparacaoEmTexto, comparar, lerManifesto, manifestoEmJson, montarManifesto, sha256Hex, type Registro } from "@/lib/scholar/proveniencia";

const campo = "rounded border border-slate-300 bg-transparent px-2 py-1 text-slate-900 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const rot = "flex flex-col gap-1 text-[13px] text-slate-600 dark:text-white/60";
const bt = "rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-slate-900 disabled:opacity-40 dark:border-white/15 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
const tamanho = (b: number | null) => (b === null ? "" : b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(1).replace(".", ",")} KB` : `${(b / 1048576).toFixed(1).replace(".", ",")} MB`);
const Lista = ({ titulo, itens, marca }: { titulo: string; itens: string[]; marca: string }) => (itens.length ? <section className="mt-2" data-lista={marca}><h4 className="font-semibold text-slate-900 dark:text-white">{titulo}</h4><ul className="mt-1 max-h-48 list-disc overflow-auto pl-5 font-mono text-[13px]">{itens.map((i) => <li key={i}>{i}</li>)}</ul></section> : null);
export default function ProvenienciaDeDados() {
  const [regs, setRegs] = useState<Registro[]>([]), [pulados, setPulados] = useState<string[]>([]), [lendo, setLendo] = useState(false), [nota, setNota] = useState(""), [antigo, setAntigo] = useState(""), [recado, setRecado] = useState("");
  const escolher = async (lista: FileList | null) => {
    const fs = Array.from(lista ?? []).slice(0, MAX_ARQUIVOS), novos: Registro[] = [], fora: string[] = []; setLendo(true); setRecado("");
    for (const f of fs) {
      const caminho = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
      if (f.size > MAX_BYTES) { fora.push(`${caminho} (maior que ${tamanho(MAX_BYTES)})`); continue; }
      try { novos.push({ caminho, bytes: f.size, sha256: await sha256Hex(await f.arrayBuffer()) }); } catch { fora.push(`${caminho} (não consegui ler)`); }
    }
    setRegs(novos); setPulados(fora); setLendo(false);
  };
  const m = useMemo(() => montarManifesto(regs, { nota }), [regs, nota]), lido = useMemo(() => (antigo.trim() ? lerManifesto(antigo) : null), [antigo]);
  const comp = useMemo(() => (lido && "manifesto" in lido && m.arquivos.length ? comparar(lido.manifesto, m.arquivos) : null), [lido, m]);
  const baixar = () => { const u = URL.createObjectURL(new Blob([manifestoEmJson(montarManifesto(regs, { nota, agora: new Date() }))], { type: "application/json;charset=utf-8" })), a = document.createElement("a"); a.href = u; a.download = nomeDoArquivo(nota || "manifesto-dos-dados", "json"); a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); setRecado("Manifesto baixado."); };
  return (
    <details data-proveniencia-de-dados>
      <summary className="w-fit cursor-pointer select-none rounded text-xl font-bold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Proveniência de dados</summary>
      <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-white/60">Para provar que um experimento foi refeito com os mesmos dados. Escolha os arquivos e guarde o manifesto; depois, escolha os arquivos de novo e cole o manifesto antigo para ver o que mudou. Os arquivos são lidos aqui no aparelho e não são enviados.</p>
      <label className={`${rot} mt-3 w-fit`}>Arquivos de dados
        <input type="file" multiple onChange={(e) => void escolher(e.target.files)} className="text-sm text-slate-900 dark:text-white" />
      </label>
      {lendo ? <p role="status" className="mt-2 text-sm text-slate-600 dark:text-white/60">Calculando as impressões digitais…</p> : null}
      {pulados.length ? <ul data-pulados className="mt-2 list-disc pl-5 text-[13px] text-amber-700 dark:text-amber-300">{pulados.map((p) => <li key={p}>Ficou de fora: {p}.</li>)}</ul> : null}
      {m.arquivos.length ? (
        <div className="mt-3 max-w-3xl text-sm text-slate-700 dark:text-white/75">
          <p role="status" className="font-semibold text-slate-900 dark:text-white">{m.arquivos.length} {m.arquivos.length === 1 ? "arquivo com impressão digital" : "arquivos com impressão digital"}.</p>
          <ul data-arquivos className="mt-1 max-h-60 overflow-auto font-mono text-[12px]">{m.arquivos.map((a) => <li key={a.caminho} className="break-all"><span className="text-slate-900 dark:text-white">{a.caminho}</span> {tamanho(a.bytes)} {a.sha256}</li>)}</ul>
          <label className={`${rot} mt-2`}>Nota do manifesto (opcional)<input value={nota} onChange={(e) => setNota(e.target.value)} maxLength={200} className={`${campo} w-full max-w-md`} /></label>
          <button type="button" className={`${bt} mt-2`} onClick={baixar}>Baixar o manifesto (JSON)</button>
        </div>
      ) : null}
      <details className="mt-3" data-conferir-manifesto>
        <summary className="w-fit cursor-pointer select-none rounded text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60">Conferir contra um manifesto antigo</summary>
        <label className={`${rot} mt-2`}>Manifesto antigo: o JSON baixado aqui ou a saída do comando sha256sum
          <textarea value={antigo} onChange={(e) => setAntigo(e.target.value)} rows={5} spellCheck={false} className={`${campo} w-full max-w-2xl font-mono`} />
        </label>
        {lido && "erro" in lido ? <p role="alert" className="mt-2 text-sm text-amber-700 dark:text-amber-300">{lido.erro}</p> : null}
        {lido && "manifesto" in lido && !m.arquivos.length ? <p className="mt-2 text-sm text-slate-600 dark:text-white/60">Li {lido.manifesto.arquivos.length} {lido.manifesto.arquivos.length === 1 ? "arquivo" : "arquivos"} no manifesto. Agora escolha os arquivos de dados acima para comparar.</p> : null}
        {comp ? (
          <div className="mt-2 max-w-3xl text-sm text-slate-700 dark:text-white/75" data-comparacao={comp.igual ? "igual" : "diferente"}>
            <p role="status" className="font-semibold text-slate-900 dark:text-white">{comparacaoEmTexto(comp)}</p>
            <Lista titulo="Mudaram" marca="mudaram" itens={comp.mudaram.map((x) => x.caminho)} /><Lista titulo="Sumiram" marca="faltam" itens={comp.faltam} /><Lista titulo="Novos" marca="novos" itens={comp.novos} /><Lista titulo="Só mudaram de nome" marca="movidos" itens={comp.movidos.map((x) => `${x.de} agora é ${x.para}`)} />
            <p className="mt-2 text-[13px] text-slate-600 dark:text-white/60">A comparação é pelo nome e pelos bytes de cada arquivo. Ela não diz de onde o dado veio nem refaz o experimento.</p>
          </div>
        ) : null}
      </details>
      <p aria-live="polite" className="mt-1 text-[13px] text-slate-600 dark:text-white/60">{recado}</p>
    </details>
  );
}
