"use client";
/**
 * Seus dados neste aparelho: baixar num arquivo e trazer de outro aparelho. Tudo acontece no navegador; nada é enviado.
 * Fechado por padrão. A lógica e as regras do que entra e do que fica de fora estão em lib/aparelho/mala.
 */
import { useRef, useState } from "react";
import { desfazerAMala, fazerAMala, lerAMala, nomeDaMala } from "@/lib/aparelho/mala";

const BOTAO = "rounded-full border border-slate-300 px-3 py-1.5 text-sm text-slate-800 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-500 disabled:opacity-50 dark:border-white/20 dark:text-white/90 dark:hover:bg-white/10";
type Lido = { itens: [string, string][]; recusados: number; feitoEm: string };

export default function DadosDoAparelho() {
  const [recado, setRecado] = useState<{ texto: string; erro?: boolean } | null>(null);
  const [lido, setLido] = useState<Lido | null>(null);
  const [substituir, setSubstituir] = useState(false);
  const arquivo = useRef<HTMLInputElement>(null);

  const baixar = () => {
    try {
      const { mala, levados, deixados } = fazerAMala(window.localStorage);
      if (!levados) { setRecado({ texto: "Ainda não há nada da Zaeon guardado neste aparelho." }); return; }
      const url = URL.createObjectURL(new Blob([JSON.stringify(mala, null, 1)], { type: "application/json" }));
      const a = document.createElement("a"); a.href = url; a.download = nomeDaMala(); a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
      setRecado({ texto: `Arquivo baixado com ${levados} ${levados === 1 ? "item" : "itens"}.${deixados ? ` ${deixados} ${deixados === 1 ? "ficou" : "ficaram"} de fora de propósito (acesso, carteira ou coisa do momento).` : ""}` });
    } catch { setRecado({ texto: "Não consegui ler os dados deste aparelho. O navegador pode estar bloqueando o armazenamento.", erro: true }); }
  };
  const escolher = async (f: File | undefined) => {
    setLido(null); if (!f) return;
    const texto = await new Promise<string>((ok) => { const r = new FileReader(); r.onload = () => ok(typeof r.result === "string" ? r.result : ""); r.onerror = () => ok(""); r.readAsText(f); });
    const l = lerAMala(texto);
    if (!l.ok) { setRecado({ texto: l.erro, erro: true }); return; }
    if (!l.itens.length) { setRecado({ texto: "O arquivo não traz nada que possa entrar neste aparelho.", erro: true }); return; }
    setLido(l); setRecado(null);
  };
  const trazer = () => {
    if (!lido) return;
    try {
      const r = desfazerAMala(window.localStorage, lido.itens, substituir);
      setRecado({ texto: `Pronto: ${r.postos} ${r.postos === 1 ? "item entrou" : "itens entraram"}${r.mantidos ? `, ${r.mantidos} já ${r.mantidos === 1 ? "existia e ficou" : "existiam e ficaram"} como estava${r.mantidos === 1 ? "" : "m"}` : ""}${r.falharam ? `, ${r.falharam} não ${r.falharam === 1 ? "coube" : "couberam"}` : ""}. Recarregue a página para ver.`, erro: r.postos === 0 && r.falharam > 0 });
      setLido(null); if (arquivo.current) arquivo.current.value = "";
    } catch { setRecado({ texto: "Não consegui gravar neste aparelho.", erro: true }); }
  };

  return (
    <details data-dados-do-aparelho className="rounded-xl border border-slate-200 p-4 dark:border-white/10">
      <summary className="cursor-pointer select-none font-semibold text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-500 dark:text-white">Levar seus dados deste aparelho para outro</summary>
      <p className="mt-3">Ajustes do chat, aparência das salas, rascunhos, favoritos e o diário dos estudos ficam guardados só neste navegador. Aqui você baixa tudo isso num arquivo e traz para outro aparelho. Nada é enviado para a Zaeon: o arquivo sai do seu navegador direto para o seu computador.</p>
      <p className="mt-2">O que está na sua conta (conversas, estudos, memória) não precisa disso: já aparece em qualquer aparelho em que você entrar. Seu acesso e sua carteira nunca entram no arquivo.</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="button" className={BOTAO} onClick={baixar}>Baixar os dados deste aparelho</button>
        <label className={`${BOTAO} cursor-pointer`}>Trazer de um arquivo
          <input ref={arquivo} type="file" accept="application/json,.json" className="sr-only" onChange={(e) => void escolher(e.target.files?.[0])} />
        </label>
      </div>
      {lido ? (
        <div data-conferir-mala className="mt-3 rounded-lg border border-slate-200 p-3 dark:border-white/10">
          <p>O arquivo traz {lido.itens.length} {lido.itens.length === 1 ? "item" : "itens"}{lido.feitoEm ? `, feito em ${lido.feitoEm.slice(0, 10)}` : ""}.{lido.recusados ? ` ${lido.recusados} ${lido.recusados === 1 ? "foi recusado" : "foram recusados"} por não ser dado da Zaeon ou por parecer credencial.` : ""} Use só um arquivo que você mesmo baixou.</p>
          <label className="mt-2 flex items-start gap-2"><input type="checkbox" className="mt-1" checked={substituir} onChange={(e) => setSubstituir(e.target.checked)} /><span>Substituir o que já existe neste aparelho. Sem marcar, só entra o que ainda não existe aqui.</span></label>
          <div className="mt-2 flex flex-wrap gap-3">
            <button type="button" className={BOTAO} onClick={trazer}>{substituir ? "Trazer e substituir" : "Trazer o que falta"}</button>
            <button type="button" className={BOTAO} onClick={() => { setLido(null); if (arquivo.current) arquivo.current.value = ""; }}>Cancelar</button>
          </div>
        </div>
      ) : null}
      {recado ? <p role={recado.erro ? "alert" : "status"} className={`mt-3 ${recado.erro ? "text-red-700 dark:text-red-300" : ""}`}>{recado.texto}</p> : null}
    </details>
  );
}
