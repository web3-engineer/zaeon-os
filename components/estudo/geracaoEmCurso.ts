"use client";
/**
 * A GERAÇÃO EM CURSO — mora fora dos componentes, para que SAIR DA TELA NÃO PARE NADA.
 * O pedido de gerar (POST /api/estudo/gerar) e o acompanhamento das lições (GET /api/estudo/[id]) pertencem a este
 * módulo, não ao cartão: fechar o cartão, trocar de sala ou abrir outro estudo não cancela nem perde o resultado.
 * (Fechar a aba também não para: o servidor termina de montar o estudo e as lições são escritas em segundo plano;
 * o estudo aparece na lista na próxima visita.)
 *
 *   montando   — o servidor monta o roteiro (o estudo ainda não existe)
 *   escrevendo — o estudo existe e as lições estão sendo escritas; já dá para abrir
 *   completo   — todas as lições prontas
 *   erro       — o servidor recusou (a mensagem dele) ou a rede caiu
 */
import { useSyncExternalStore } from "react";

export type GeracaoEmCurso = {
  tema: string; inicio: number; fase: "montando" | "escrevendo" | "completo" | "erro";
  id?: string; titulo?: string; erro?: string;
  /** lições: quantas são, quantas já foram escritas e os títulos (para a chuva e a lista) */
  total: number; feitas: number; licoes: string[];
};

const INTERVALO_MS = 5000;
const DESISTE_MS = 40 * 60_000;
let atual: GeracaoEmCurso | null = null;
let relogio: ReturnType<typeof setTimeout> | null = null;
const ouvintes = new Set<() => void>();

function mudar(novo: GeracaoEmCurso | null) { atual = novo; for (const o of ouvintes) o(); }
const assinar = (o: () => void) => { ouvintes.add(o); return () => { ouvintes.delete(o); }; };

export function useGeracaoEmCurso(): GeracaoEmCurso | null {
  return useSyncExternalStore(assinar, () => atual, () => null);
}
export const geracaoAtual = (): GeracaoEmCurso | null => atual;

/** Esquece a geração (a pessoa abriu o estudo ou dispensou o aviso). O servidor segue o trabalho dele. */
export function dispensarGeracao(): void {
  if (relogio) clearTimeout(relogio);
  relogio = null;
  mudar(null);
}

type No = { tipo?: string; titulo?: string; filhos?: No[] };
const titulosDasLicoes = (arvore: unknown): string[] => {
  const out: string[] = [];
  const andar = (ns: unknown) => { if (Array.isArray(ns)) for (const n of ns as No[]) { if (n?.tipo === "licao" && typeof n.titulo === "string") out.push(n.titulo); andar(n?.filhos); } };
  andar(arvore);
  return out.slice(0, 80);
};

function acompanhar(id: string): void {
  const volta = async () => {
    relogio = null;
    if (atual?.id !== id || atual.fase !== "escrevendo") return;
    if (Date.now() - atual.inicio > DESISTE_MS) return;
    if (typeof document === "undefined" || !document.hidden) {
      try {
        const r = await fetch(`/api/estudo/${id}`);
        const d = r.ok ? await r.json().catch(() => null) : null;
        if (atual?.id !== id) return;
        const g = d?.estudo?.geracao as { estado?: string; total?: number; feitas?: number; falhas?: number } | null | undefined;
        const licoes = d?.estudo ? titulosDasLicoes(d.estudo.arvore) : atual.licoes;
        if (d?.estudo && (!g || g.estado !== "gerando")) return mudar({ ...atual, fase: "completo", licoes, total: Number(g?.total) || licoes.length, feitas: Number(g?.feitas) || licoes.length });
        if (g) mudar({ ...atual, licoes, total: Number(g.total) || 0, feitas: (Number(g.feitas) || 0) + (Number(g.falhas) || 0) });
      } catch { /* a rede piscou: tenta na próxima volta */ }
    }
    if (atual?.id === id && atual.fase === "escrevendo") relogio = setTimeout(() => void volta(), INTERVALO_MS);
  };
  relogio = setTimeout(() => void volta(), INTERVALO_MS);
}

/** Começa a gerar. Com uma geração ainda montando, não começa outra (devolve false). */
export function iniciarGeracao(tema: string): boolean {
  const limpo = tema.trim();
  if (limpo.length < 3 || atual?.fase === "montando") return false;
  if (relogio) clearTimeout(relogio);
  const minha: GeracaoEmCurso = { tema: limpo, inicio: Date.now(), fase: "montando", total: 0, feitas: 0, licoes: [] };
  mudar(minha);
  void (async () => {
    try {
      // só o tema: o servidor descobre o tipo do estudo com o modelo
      const r = await fetch("/api/estudo/gerar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tema: limpo }) });
      const d = (await r.json().catch(() => null)) as { id?: string; titulo?: string; error?: string } | null;
      if (atual !== minha) return; // dispensada no meio: o estudo, se nasceu, aparece na lista
      if (r.ok && typeof d?.id === "string") {
        mudar({ ...minha, fase: "escrevendo", id: d.id, titulo: d.titulo || limpo });
        acompanhar(d.id);
      } else mudar({ ...minha, fase: "erro", erro: d?.error || "Não deu para gerar o estudo agora. Tente de novo." });
    } catch {
      if (atual === minha) mudar({ ...minha, fase: "erro", erro: "Sem conexão. Tente de novo." });
    }
  })();
  return true;
}
