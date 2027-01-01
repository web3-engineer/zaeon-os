"use client";
/** Bloco de código que também tem uma leitura visual: Terraform vira o diagrama dos recursos, CSV vira o painel de dados.
 *  O código original fica logo abaixo, fechado. Quando não dá para ler (texto incompleto no meio da resposta), devolve null
 *  e o chat mostra o bloco de código comum. */
import BlocoCodigo from "@/components/chat/BlocoCodigo";
import DiagramaMermaid from "@/components/chat/DiagramaMermaid";
import PainelDeDados from "@/components/docs/PainelDeDados";
import { terraformEmMermaid } from "@/lib/docs/infraDiagrama";
import { lerDeck, type Deck } from "@/lib/docs/deckDoChat";
import { useState } from "react";

export type Visao = { tipo: "infra"; mermaid: string; resumo: string } | { tipo: "dados" } | { tipo: "deck"; deck: Deck };
const TERRAFORM = new Set(["terraform", "hcl", "tf"]);
/** PURO: que leitura visual este bloco tem, se tiver */
export function visaoDoBloco(lang: string | undefined, conteudo: string): Visao | null {
  const l = (lang ?? "").toLowerCase();
  if (TERRAFORM.has(l)) { const r = terraformEmMermaid(conteudo); return "erro" in r || r.recursos < 2 ? null : { tipo: "infra", mermaid: r.mermaid, resumo: `${r.recursos} recursos, ${r.ligacoes} ligações. A seta sai de quem usa.` }; }
  if (l === "csv") { const linhas = conteudo.trim().split("\n").filter((x) => x.trim()); const sep = /[,;\t]/; return linhas.length >= 3 && sep.test(linhas[0]) && linhas.slice(1).some((x) => /\d/.test(x)) ? { tipo: "dados" } : null; }
  if (l === "json" || l === "slides") { const deck = lerDeck(conteudo); return deck ? { tipo: "deck", deck } : null; }
  return null;
}
/** o deck da conversa: os títulos na ordem e o botão que baixa o PPTX (escrito no próprio navegador, lib/estudo/slides) */
function DeckDaConversa({ deck }: { deck: Deck }) {
  const [estado, setEstado] = useState<"" | "montando" | "erro">("");
  async function baixar() {
    setEstado("montando");
    try {
      const { pptxBlob, nomeDosSlides } = await import("@/lib/estudo/slides");
      const url = URL.createObjectURL(await pptxBlob(deck.slides, Date.now(), { titulo: deck.titulo })), a = document.createElement("a");
      a.href = url; a.download = nomeDosSlides(deck.titulo); document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5_000); setEstado("");
    } catch { setEstado("erro"); }
  }
  return (
    <div data-deck className="rounded-xl border border-slate-200 p-3 dark:border-white/10">
      <p className="text-[13px] font-semibold text-slate-800 dark:text-white/90">{deck.titulo}</p>
      <ol className="mt-1 list-decimal pl-5 text-[13px] text-slate-700 dark:text-white/75">{deck.slides.map((s, i) => <li key={i}>{s.titulo}</li>)}</ol>
      {deck.cortados > 0 && <p className="mt-1 text-[12px] text-slate-600 dark:text-white/60">{deck.cortados} {deck.cortados === 1 ? "item ficou" : "itens ficaram"} de fora para caber no slide.</p>}
      <button type="button" onClick={baixar} disabled={estado === "montando"} className="mt-2 rounded-lg border border-cyan-500/40 px-3 py-1.5 text-[13px] text-cyan-700 hover:bg-cyan-500/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 disabled:opacity-60 dark:text-cyan-300">{estado === "montando" ? "Montando os slides" : "Baixar os slides (PPTX)"}</button>
      {estado === "erro" && <p role="alert" className="mt-1 text-[12px] text-rose-600 dark:text-rose-300">Não consegui montar o arquivo. Tente de novo.</p>}
    </div>
  );
}
export default function BlocoComVisao({ lang, codigo, visao }: { lang?: string; codigo: string; visao: Visao }) {
  return (
    <div className="my-2" data-visao={visao.tipo}>
      {visao.tipo === "deck" ? <DeckDaConversa deck={visao.deck} /> : visao.tipo === "infra" ? (<><DiagramaMermaid codigo={visao.mermaid} /><p className="mt-1 text-[12px] text-slate-600 dark:text-white/60">{visao.resumo}</p></>) : <PainelDeDados nome="dados da conversa" csv={codigo} />}
      <details className="mt-1">
        <summary className="w-fit cursor-pointer select-none rounded text-[12px] text-slate-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 dark:text-white/60">{visao.tipo === "deck" ? "Ver o deck em texto" : visao.tipo === "infra" ? "Ver o código Terraform" : "Ver os dados em texto"}</summary>
        <BlocoCodigo codigo={codigo} lang={lang} />
      </details>
    </div>
  );
}
