"use client";
/** Bloco de código que também tem uma leitura visual: Terraform vira o diagrama dos recursos, CSV vira o painel de dados.
 *  O código original fica logo abaixo, fechado. Quando não dá para ler (texto incompleto no meio da resposta), devolve null
 *  e o chat mostra o bloco de código comum. */
import BlocoCodigo from "@/components/chat/BlocoCodigo";
import DiagramaMermaid from "@/components/chat/DiagramaMermaid";
import PainelDeDados from "@/components/docs/PainelDeDados";
import { terraformEmMermaid } from "@/lib/docs/infraDiagrama";

export type Visao = { tipo: "infra"; mermaid: string; resumo: string } | { tipo: "dados" };
const TERRAFORM = new Set(["terraform", "hcl", "tf"]);
/** PURO: que leitura visual este bloco tem, se tiver */
export function visaoDoBloco(lang: string | undefined, conteudo: string): Visao | null {
  const l = (lang ?? "").toLowerCase();
  if (TERRAFORM.has(l)) { const r = terraformEmMermaid(conteudo); return "erro" in r || r.recursos < 2 ? null : { tipo: "infra", mermaid: r.mermaid, resumo: `${r.recursos} recursos, ${r.ligacoes} ligações. A seta sai de quem usa.` }; }
  if (l === "csv") { const linhas = conteudo.trim().split("\n").filter((x) => x.trim()); const sep = /[,;\t]/; return linhas.length >= 3 && sep.test(linhas[0]) && linhas.slice(1).some((x) => /\d/.test(x)) ? { tipo: "dados" } : null; }
  return null;
}
export default function BlocoComVisao({ lang, codigo, visao }: { lang?: string; codigo: string; visao: Visao }) {
  return (
    <div className="my-2" data-visao={visao.tipo}>
      {visao.tipo === "infra" ? (<><DiagramaMermaid codigo={visao.mermaid} /><p className="mt-1 text-[12px] text-slate-600 dark:text-white/60">{visao.resumo}</p></>) : <PainelDeDados nome="dados da conversa" csv={codigo} />}
      <details className="mt-1">
        <summary className="w-fit cursor-pointer select-none rounded text-[12px] text-slate-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 dark:text-white/60">{visao.tipo === "infra" ? "Ver o código Terraform" : "Ver os dados em texto"}</summary>
        <BlocoCodigo codigo={codigo} lang={lang} />
      </details>
    </div>
  );
}
