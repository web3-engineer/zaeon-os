"use client";
/** Os comandos de barra da pessoa, fechados numa linha dos Ajustes: ver, criar, trocar e apagar. "/nome texto" no campo de mensagem usa o comando. */
import { useEffect, useState } from "react";
import { MAX_PEDIDO, apagarComando, guardarComando, lerComandos, nomeValido, type Comando } from "@/lib/chat/comandos";
import type { Armazem } from "@/lib/chat/threads";

export function ComandosDaPessoa({ armazem }: { armazem: Armazem }) {
  const [lista, setLista] = useState<Comando[]>([]);
  const [nome, setNome] = useState(""), [pedido, setPedido] = useState(""), [recado, setRecado] = useState("");
  useEffect(() => setLista(lerComandos(armazem)), [armazem]);
  const anel = "focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60";
  const campo = `rounded border border-slate-300 bg-transparent px-1.5 py-0.5 text-slate-800 dark:border-white/15 dark:text-white/90 ${anel}`;
  const bt = `rounded border border-slate-300 px-2 py-0.5 disabled:opacity-50 dark:border-white/15 ${anel}`;
  const guardar = () => {
    const r = guardarComando(armazem, { nome, pedido });
    if (!Array.isArray(r)) { setRecado(r.erro); return; }
    setLista(r); setRecado(`Guardado: /${nomeValido(nome)}`); setNome(""); setPedido("");
  };
  return (
    <details className="basis-full">
      <summary className={`w-fit cursor-pointer select-none rounded ${anel}`}>Comandos de barra ({lista.length})</summary>
      <p className="mt-1.5">Escreva <kbd>/nome</kbd> e o texto no campo de mensagem. Onde o pedido tiver {"{texto}"}, entra o que você escreveu depois do nome.</p>
      <ul className="mt-1.5 space-y-1">
        {lista.map((c) => (
          <li key={c.nome} className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <code className="font-semibold text-slate-700 dark:text-white/80">/{c.nome}</code>
            <span className="min-w-0 max-w-[30rem] truncate" title={c.pedido}>{c.pedido}</span>
            <button type="button" className={bt} onClick={() => { setNome(c.nome); setPedido(c.pedido); setRecado(""); }}>Trocar</button>
            <button type="button" className={bt} aria-label={`Apagar o comando ${c.nome}`} onClick={() => { setLista(apagarComando(armazem, c.nome)); setRecado(""); }}>Apagar</button>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-0.5">Nome<input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={24} placeholder="traducao" className={`${campo} w-32`} /></label>
        <label className="flex min-w-0 flex-1 flex-col gap-0.5">O que ele pede<input value={pedido} onChange={(e) => setPedido(e.target.value)} maxLength={MAX_PEDIDO} placeholder="Traduza para o inglês: {texto}" className={`${campo} w-full min-w-[14rem]`} /></label>
        <button type="button" className={bt} disabled={!nome.trim() || !pedido.trim()} onClick={guardar}>Guardar comando</button>
      </div>
      {recado ? <p role="status" className="mt-1.5">{recado}</p> : null}
    </details>
  );
}
