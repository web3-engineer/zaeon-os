"use client";
/**
 * useEstudo — o estudo aberto na sala, LIGADO aos dados (/api/estudo/[id]).
 *   · lê ao abrir, a cada 5 s enquanto a aba está visível e na volta do foco (o estudo é compartilhado);
 *   · salvarArvore(f) é otimista: aplica `f` na hora, grava com o `rev`; 409 → troca pela árvore atual do servidor
 *     e reaplica a MESMA `f` uma vez; um 2º 409 → relê e avisa ("Outra pessoa mudou a árvore; recarreguei.");
 *   · mover/renomear/apagar arquivo: na hora na tela, pela rota de arquivos; falhou → relê.
 * Uma leitura que começou antes de uma mudança local não sobrescreve a mudança (o servidor ainda não a tem).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { Papel } from "@/lib/cartolina/access";
import { validarArvore } from "@/lib/estudo/arvore";
import type { Arquivo, NoEstudo, StatusEstudo, TipoArquivo } from "@/lib/estudo/tipos";

export const AVISO_CONFLITO = "Outra pessoa mudou a árvore; recarreguei.";
const INTERVALO = 5000;

export type ArquivoSala = Arquivo & { autorNome?: string };
export type EstudoSala = { id: string; titulo: string; rev: number; status: StatusEstudo; arvore: NoEstudo[] };
/** o que a sala precisa de um estudo — o de verdade (useEstudo) ou o de mentira da prévia */
export type FonteEstudo = {
  estudo: EstudoSala | null;
  arquivos: ArquivoSala[];
  papel: Papel | null;
  /** o meu id (o autor dos meus arquivos); null = não sei (prévia) */
  eu: string | null;
  carregando: boolean;
  erro: "nao_existe" | "falha" | null;
  aviso: string | null;
  limparAviso: () => void;
  salvarArvore: (f: (a: NoEstudo[]) => NoEstudo[]) => Promise<boolean>;
  moverArquivo: (arquivoId: string, noId: string) => Promise<boolean>;
  renomearArquivo: (arquivoId: string, nome: string) => Promise<boolean>;
  apagarArquivo: (arquivoId: string) => Promise<boolean>;
  recarregar: () => Promise<void>;
};

const TIPOS: TipoArquivo[] = ["texto", "diagrama", "aula", "codigo", "imagem", "documento"];
const arvoreSegura = (x: unknown): NoEstudo[] => { try { return validarArvore(x); } catch { return []; } };

/** a linha do servidor (EstudoArquivo + autorNome) → o arquivo da sala */
export function arquivoDoServidor(r: Record<string, any>): ArquivoSala {
  const ref = r.ref && typeof r.ref === "object" ? {
    ...(typeof r.ref.studio === "string" ? { studio: r.ref.studio } : {}),
    ...(typeof r.ref.research === "string" ? { research: r.ref.research } : {}),
  } : undefined;
  return {
    id: String(r.id), noId: String(r.noId ?? ""), nome: String(r.nome ?? ""),
    tipo: TIPOS.includes(r.tipo) ? r.tipo : "texto",
    conteudo: typeof r.conteudo === "string" ? r.conteudo : "",
    ...(typeof r.lang === "string" && r.lang ? { lang: r.lang } : {}),
    origem: r.origem === "voce" ? "voce" : "chat",
    criadoEm: Date.parse(r.createdAt) || 0,
    ...(typeof r.autorId === "string" ? { autorId: r.autorId } : {}),
    ...(typeof r.autorNome === "string" && r.autorNome ? { autorNome: r.autorNome } : {}),
    ...(ref && (ref.studio || ref.research) ? { ref } : {}),
    ...(typeof r.conversaId === "string" ? { conversaId: r.conversaId } : {}),
  };
}

const JSON_H = { "Content-Type": "application/json" };
async function corpo(r: Response): Promise<any> { return r.json().catch(() => ({})); }

export function useEstudo(estudoId: string, o: { intervalo?: number } = {}): FonteEstudo {
  const intervalo = o.intervalo ?? INTERVALO;
  const [estudo, setEstudoState] = useState<EstudoSala | null>(null);
  const [arquivos, setArquivosState] = useState<ArquivoSala[]>([]);
  const [papel, setPapel] = useState<Papel | null>(null);
  const [eu, setEu] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<FonteEstudo["erro"]>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const estudoRef = useRef<EstudoSala | null>(null);
  const arquivosRef = useRef<ArquivoSala[]>([]);
  /** sobe a cada mudança local: leitura que começou antes dela é descartada */
  const versao = useRef(0);
  /** gravações da árvore em voo: a leitura periódica espera */
  const gravando = useRef(0);
  const fila = useRef<Promise<unknown>>(Promise.resolve());
  const vivo = useRef(true);

  const setEstudo = useCallback((e: EstudoSala | null) => { estudoRef.current = e; if (vivo.current) setEstudoState(e); }, []);
  const setArquivos = useCallback((a: ArquivoSala[]) => { arquivosRef.current = a; if (vivo.current) setArquivosState(a); }, []);

  /** lê do servidor; `forcar` = aplica mesmo com mudança local no meio (depois de um conflito/falha) */
  const ler = useCallback(async (forcar = false) => {
    const v = versao.current;
    try {
      const r = await fetch(`/api/estudo/${encodeURIComponent(estudoId)}`, { cache: "no-store" });
      if (!vivo.current) return;
      if (!r.ok) {
        if (r.status === 404 || r.status === 403) { setErro("nao_existe"); setEstudo(null); setArquivos([]); setPapel(null); }
        else if (!estudoRef.current) setErro("falha");
        return;
      }
      const d = await corpo(r);
      if (!vivo.current || !d?.estudo) return;
      if (!forcar && (versao.current !== v || gravando.current > 0)) return;
      setEstudo({ id: String(d.estudo.id), titulo: String(d.estudo.titulo ?? ""), rev: Number(d.estudo.rev) || 0, status: d.estudo.status ?? "rascunho", arvore: arvoreSegura(d.estudo.arvore) });
      setArquivos(Array.isArray(d.arquivos) ? d.arquivos.map(arquivoDoServidor) : []);
      setPapel(d.papel === "dono" || d.papel === "editor" || d.papel === "leitor" ? d.papel : null);
      setEu(typeof d.eu === "string" ? d.eu : null);
      setErro(null);
    } catch {
      if (vivo.current && !estudoRef.current) setErro("falha");
    } finally {
      if (vivo.current) setCarregando(false);
    }
  }, [estudoId, setEstudo, setArquivos]);

  useEffect(() => {
    vivo.current = true;
    setCarregando(true);
    void ler(true);
    const t = intervalo > 0 ? setInterval(() => { if (document.visibilityState === "visible") void ler(); }, intervalo) : null;
    const foco = () => { void ler(); };
    window.addEventListener("focus", foco);
    return () => { vivo.current = false; if (t) clearInterval(t); window.removeEventListener("focus", foco); };
  }, [ler, intervalo]);

  /** relê já (sem passar por cima de uma mudança local que ainda está gravando) */
  const recarregar = useCallback(() => ler(), [ler]);

  const put = (arvore: NoEstudo[], rev: number) =>
    fetch(`/api/estudo/${encodeURIComponent(estudoId)}`, { method: "PUT", headers: JSON_H, body: JSON.stringify({ arvore, rev }) });

  const aplicar = useCallback(async (f: (a: NoEstudo[]) => NoEstudo[]): Promise<boolean> => {
    const e = estudoRef.current;
    if (!e) return false;
    let nova: NoEstudo[];
    try { nova = f(e.arvore); } catch { return false; } // mudança que não cabe (ErroArvore): nada muda
    versao.current++;
    gravando.current++;
    setEstudo({ ...e, arvore: nova });
    try {
      const r1 = await put(nova, e.rev);
      if (r1.ok) { const d = await corpo(r1); setEstudo({ ...estudoRef.current!, rev: Number(d.rev) || e.rev + 1 }); return true; }
      const d1 = r1.status === 409 ? await corpo(r1) : null;
      if (!d1?.atual) { await ler(true); return false; }
      // conflito: a árvore de quem gravou antes, com a MESMA mudança por cima (uma vez)
      const base = arvoreSegura(d1.atual.arvore), revAtual = Number(d1.atual.rev) || 0;
      let segunda: NoEstudo[];
      try { segunda = f(base); } catch { setEstudo({ ...estudoRef.current!, arvore: base, rev: revAtual }); setAviso(AVISO_CONFLITO); return false; }
      versao.current++;
      setEstudo({ ...estudoRef.current!, arvore: segunda, rev: revAtual });
      const r2 = await put(segunda, revAtual);
      if (r2.ok) { const d = await corpo(r2); setEstudo({ ...estudoRef.current!, rev: Number(d.rev) || revAtual + 1 }); return true; }
      await ler(true);
      if (r2.status === 409) setAviso(AVISO_CONFLITO);
      return false;
    } catch {
      await ler(true);
      return false;
    } finally {
      gravando.current--;
    }
  }, [estudoId, ler, setEstudo]);

  // uma gravação por vez: a 2ª parte do rev que a 1ª acabou de ganhar
  const salvarArvore = useCallback((f: (a: NoEstudo[]) => NoEstudo[]) => {
    const p = fila.current.then(() => aplicar(f));
    fila.current = p.catch(() => false);
    return p;
  }, [aplicar]);

  const rotaArquivos = `/api/estudo/${encodeURIComponent(estudoId)}/arquivos`;
  const mudarArquivo = useCallback(async (id: string, local: (a: ArquivoSala) => ArquivoSala | null, req: () => Promise<Response>, depois?: (d: any) => void) => {
    versao.current++;
    setArquivos(arquivosRef.current.flatMap((a) => (a.id === id ? (local(a) ?? []) : [a])));
    try {
      const r = await req();
      if (!r.ok) { await ler(true); return false; }
      depois?.(await corpo(r));
      return true;
    } catch { await ler(true); return false; }
  }, [ler, setArquivos]);

  const moverArquivo = useCallback((id: string, noId: string) =>
    mudarArquivo(id, (a) => ({ ...a, noId }), () => fetch(rotaArquivos, { method: "PATCH", headers: JSON_H, body: JSON.stringify({ arquivoId: id, noId }) })), [mudarArquivo, rotaArquivos]);

  const renomearArquivo = useCallback((id: string, nome: string) =>
    mudarArquivo(id, (a) => ({ ...a, nome }), () => fetch(rotaArquivos, { method: "PATCH", headers: JSON_H, body: JSON.stringify({ arquivoId: id, nome }) }),
      (d) => { if (typeof d?.nome === "string") setArquivos(arquivosRef.current.map((a) => (a.id === id ? { ...a, nome: d.nome } : a))); }), [mudarArquivo, rotaArquivos, setArquivos]);

  const apagarArquivo = useCallback((id: string) =>
    mudarArquivo(id, () => null, () => fetch(`${rotaArquivos}?arquivoId=${encodeURIComponent(id)}`, { method: "DELETE" })), [mudarArquivo, rotaArquivos]);

  return {
    estudo, arquivos, papel, eu, carregando, erro, aviso, limparAviso: useCallback(() => setAviso(null), []),
    salvarArvore, moverArquivo, renomearArquivo, apagarArquivo, recarregar,
  };
}
