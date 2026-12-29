"use client";
import { useEffect, useRef } from "react";
import { avisarAtividade, type AtividadeDiretora } from "@/lib/research/zaeonEventos";

type Mensagem = { role: string; text?: string; fase?: string };
export function classificarAtividade(fase?: string, texto?: string): AtividadeDiretora {
  const t = texto?.trim() ?? "";
  if (t) return t.endsWith("?") ? "perguntando" : "escrevendo";
  const f = (fase ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (/internet|\bweb\b|google|busc|pesquis|fontes|openalex|pubmed|crossref|arxiv/.test(f)) return "pesquisando";
  if (/redig|escrev|rascunh|draft/.test(f)) return "escrevendo";
  return "pensando";
}

export function useAtividadeDiretora(origem: string, enviando: boolean, mensagens: readonly Mensagem[]) {
  const ativo = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (enviando) {
      window.clearTimeout(timer.current);
      ativo.current = true;
      const ultima = [...mensagens].reverse().find(m => m.role === "assistant");
      avisarAtividade(origem, classificarAtividade(ultima?.fase, ultima?.text));
    } else if (ativo.current) {
      ativo.current = false;
      const ultima = [...mensagens].reverse().find(m => m.role === "assistant");
      if (ultima?.text?.trim().endsWith("?")) {
        avisarAtividade(origem, "perguntando");
        timer.current = window.setTimeout(() => avisarAtividade(origem, null), 2600);
      } else avisarAtividade(origem, null);
    }
  }, [origem, enviando, mensagens]);
  useEffect(() => () => {
    window.clearTimeout(timer.current);
    avisarAtividade(origem, null);
    ativo.current = false;
  }, [origem]);
}
