"use client";
/**
 * useEstudo — o estudo aberto na sala, LIGADO aos dados (/api/estudo/[id]).
 *   · lê ao abrir, a cada 5 s enquanto a aba está visível e na volta do foco (o estudo é compartilhado);
 *   · salvarArvore(f) é otimista: aplica `f` na hora, grava com o `rev`; 409 → troca pela árvore atual do servidor
 *     e reaplica a MESMA `f` uma vez; um 2º 409 → relê e avisa ("Outra pessoa mudou a árvore; recarreguei.");
 *   · mover/renomear/apagar arquivo: na hora na tela, pela rota de arquivos; falhou → relê.
 *   · renomearEstudo (PUT { titulo }, dono ou editor): na hora na tela; falhou → relê. apagarEstudo (DELETE, só o dono).
 * Uma leitura que começou antes de uma mudança local não sobrescreve a mudança (o servidor ainda não a tem).
 * Peça 2 (ESTUDO_CURSO): a leitura traz `academico`, `curso` e, em cada lição, a revisão derivada (com os problemas
 *   quando é "ajustar"); revisar (POST .../revisao, uma lição por vez) e publicar/retirar (.../publicar) releem depois.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Papel } from "@/lib/cartolina/access";
import { validarArvore } from "@/lib/estudo/arvore";
import { anotar as anotarEvento, juntar, limparResultado, type EventoLicao, type ResultadoLicao } from "@/lib/estudo/resultado";
import { lugarNaLicao, type Arquivo, type NoEstudo, type Problema, type StatusEstudo, type TipoArquivo } from "@/lib/estudo/tipos";

export const AVISO_CONFLITO = "Outra pessoa mudou a árvore; recarreguei.";
const INTERVALO = 5000;

export type ArquivoSala = Arquivo & { autorNome?: string };
/** fatia 2: o progresso da IA escrevendo as lições do estudo gerado (lib/estudo/gerador/criar: Geracao) */
/** as respostas e o tempo vão para a conta em lotes */
const GRAVA_RESULTADO_MS = 2500;
export type GeracaoSala = { estado: "gerando" | "pronto" | "erro"; total: number; feitas: number; falhas: number; falharam: string[]; ordem: string[] };
export type EstudoSala = { id: string; titulo: string; rev: number; status: StatusEstudo; arvore: NoEstudo[]; coletivo?: boolean; geracao?: GeracaoSala | null };

/** o que o servidor mandou da geração, ou null (estudo comum) */
export function geracaoSegura(x: unknown): GeracaoSala | null {
  if (!x || typeof x !== "object") return null;
  const g = x as Record<string, unknown>;
  if (g.estado !== "gerando" && g.estado !== "pronto" && g.estado !== "erro") return null;
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
  return { estado: g.estado, total: n(g.total), feitas: n(g.feitas), falhas: n(g.falhas), falharam: Array.isArray(g.falharam) ? g.falharam.filter((i): i is string => typeof i === "string") : [], ordem: Array.isArray(g.ordem) ? g.ordem.filter((i): i is string => typeof i === "string") : [] };
}
/** o curso publicado a partir do estudo (null = nunca publicado) */
export type CursoSala = { slug: string; versao: number; status: string };
/** a resposta de POST /api/estudo/[id]/revisao */
export type RespostaRevisao = { licoes: { noId: string; revisao: "pendente" | "agentes" | "ajustar"; falhou?: true }[]; limite?: true };
export type RespostaPublicar = { ok: true; slug: string; versao: number } | { ok: false; code: string; nome?: string };
export type DadosPublicar = { titulo: string; resumo: string; precoUsd: number };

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
  /** o nome do estudo (a prévia não tem) */
  renomearEstudo?: (titulo: string) => Promise<boolean>;
  /** apaga o estudo (só o dono; a prévia não tem) */
  apagarEstudo?: () => Promise<boolean>;
  recarregar: () => Promise<void>;
  /** peça 2 (a prévia não tem): produção acadêmica? (pegajoso no servidor) e o curso publicado */
  academico?: boolean;
  curso?: CursoSala | null;
  /** o que o servidor ligou para este estudo (flags de runtime; zero NEXT_PUBLIC): hoje, o Conselho */
  recursos?: { conselho?: boolean };
  /** revisa com os agentes (só o dono); null = não deu (rede, limite de pedidos, sem permissão) */
  revisar?: (academico: boolean, noId?: string) => Promise<RespostaRevisao | null>;
  publicar?: (e: DadosPublicar) => Promise<RespostaPublicar>;
  retirar?: () => Promise<boolean>;
  /** #926: as lições que EU já fiz neste estudo (o meu progresso, na conta) */
  feitas?: string[];
  /** #926: "Concluí este passo ✓" (feito=true) ou desmarcar */
  marcarLicao?: (licaoId: string, feito: boolean) => Promise<boolean>;
  /** o MEU resultado em cada lição: até onde fui, o tempo, as respostas (lib/estudo/resultado) */
  resultados?: Readonly<Record<string, ResultadoLicao>>;
  /** aconteceu algo na lição (abriu um card, respondeu, passou o tempo); vai para a conta aos poucos */
  anotar?: (licaoId: string, e: EventoLicao) => void;
  /** o "+" da sala: cria um artefato (bloco de notas, lista, diagrama, código…) na lição; devolve o id, ou null */
  criarArquivo?: (n: NovoArquivoSala) => Promise<string | null>;
  /** o editor da sala: grava o conteúdo de um arquivo de texto/diagrama/código */
  salvarConteudo?: (arquivoId: string, conteudo: string) => Promise<boolean>;
};

/** o que o "+" manda criar (POST /api/estudo/[id]/arquivos) */
export type NovoArquivoSala = { noId: string; nome: string; tipo: "texto" | "diagrama" | "codigo"; conteudo: string; lang?: string };

const TIPOS: TipoArquivo[] = ["texto", "diagrama", "aula", "codigo", "imagem", "documento"];
const arvoreSegura = (x: unknown): NoEstudo[] => { try { return validarArvore(x); } catch { return []; } };

/** os problemas que o servidor mandou (só { arquivoId?, texto }, até 8) */
function problemasSeguros(x: unknown): Problema[] {
  return (Array.isArray(x) ? x : []).flatMap((p) => {
    if (!p || typeof p !== "object" || typeof (p as Problema).texto !== "string") return [];
    const o = p as Problema;
    return [{ ...(typeof o.arquivoId === "string" ? { arquivoId: o.arquivoId } : {}), texto: o.texto }];
  }).slice(0, 8);
}

/**
 * a árvore validada + o "ajustar" (com os problemas) que a leitura do servidor traz em cada lição. validarArvore não
 * aceita "ajustar" de propósito (a árvore gravada pelo cliente não carrega veredito); aqui só se lê.
 */
function arvoreDaLeitura(x: unknown): NoEstudo[] {
  const ajustes = new Map<string, Problema[]>();
  const colher = (ns: unknown) => (Array.isArray(ns) ? ns : []).forEach((n) => {
    if (!n || typeof n !== "object") return;
    const o = n as Record<string, unknown>;
    if (o.tipo === "licao" && o.revisao === "ajustar" && typeof o.id === "string") ajustes.set(o.id, problemasSeguros(o.problemas));
    colher(o.filhos);
  });
  colher(x);
  const marcar = (ns: NoEstudo[]): NoEstudo[] => ns.map((n) => {
    const filhos = marcar(n.filhos), ps = n.tipo === "licao" ? ajustes.get(n.id) : undefined;
    return ps ? { ...n, filhos, revisao: "ajustar", problemas: ps } : { ...n, filhos };
  });
  return ajustes.size ? marcar(arvoreSegura(x)) : arvoreSegura(x);
}
const cursoSeguro = (c: any): CursoSala | null =>
  c && typeof c === "object" && typeof c.slug === "string" ? { slug: c.slug, versao: Number(c.versao) || 0, status: String(c.status ?? "") } : null;

/** a linha do servidor (EstudoArquivo + autorNome) → o arquivo da sala */
export function arquivoDoServidor(r: Record<string, any>): ArquivoSala {
  const ref = r.ref && typeof r.ref === "object" ? {
    ...(typeof r.ref.studio === "string" ? { studio: r.ref.studio } : {}),
    ...(typeof r.ref.kind === "string" && r.ref.kind ? { kind: r.ref.kind } : {}),
    ...(typeof r.ref.research === "string" ? { research: r.ref.research } : {}),
    ...lugarNaLicao(r.ref),
  } : undefined;
  return {
    id: String(r.id), noId: String(r.noId ?? ""), nome: String(r.nome ?? ""),
    tipo: TIPOS.includes(r.tipo) ? r.tipo : "texto",
    conteudo: typeof r.conteudo === "string" ? r.conteudo : "",
    ...(typeof r.lang === "string" && r.lang ? { lang: r.lang } : {}),
    origem: r.origem === "voce" ? "voce" : r.origem === "conselho" ? "conselho" : r.origem === "ia" ? "ia" : "chat",
    criadoEm: Date.parse(r.createdAt) || 0,
    ...(typeof r.autorId === "string" ? { autorId: r.autorId } : {}),
    ...(typeof r.autorNome === "string" && r.autorNome ? { autorNome: r.autorNome } : {}),
    ...(ref && Object.keys(ref).length ? { ref } : {}),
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
  const [academico, setAcademico] = useState(false);
  const [conselho, setConselho] = useState(false);
  const [curso, setCurso] = useState<CursoSala | null>(null);
  const [feitas, setFeitasState] = useState<string[]>([]);
  const feitasRef = useRef<string[]>([]);
  const [resultados, setResultadosState] = useState<Record<string, ResultadoLicao>>({});
  const resultadosRef = useRef<Record<string, ResultadoLicao>>({});
  const setResultados = useCallback((v: Record<string, ResultadoLicao>) => { resultadosRef.current = v; if (vivo.current) setResultadosState(v); }, []);
  /** as lições com resultado ainda não gravado, por estudo */
  const aGravar = useRef(new Map<string, Record<string, ResultadoLicao>>()), timerResultado = useRef<ReturnType<typeof setTimeout>>();
  const setFeitas = useCallback((v: string[]) => { feitasRef.current = v; if (vivo.current) setFeitasState(v); }, []);

  const estudoRef = useRef<EstudoSala | null>(null);
  const arquivosRef = useRef<ArquivoSala[]>([]);
  /** sobe a cada mudança local: leitura que começou antes dela é descartada */
  const versao = useRef(0);
  /** gravações da árvore em voo: a leitura periódica espera */
  const gravando = useRef(0);
  const fila = useRef<Promise<unknown>>(Promise.resolve());
  /** marcação de lição em voo: a leitura periódica não desfaz o ✓ que acabou de aparecer */
  /** (por estudo: uma marcação pendente no estudo anterior não segura o progresso do estudo novo) */
  const marcando = useRef(new Map<string, number>());
  /** as marcações vão ao servidor uma de cada vez, na ordem dos cliques (o servidor nunca grava fora de ordem) */
  const filaMarcas = useRef<Promise<unknown>>(Promise.resolve());
  const vivo = useRef(true);
  /** o estudo em que o hook está AGORA: resposta (ou gravação) que começou noutro estudo não toca em nada */
  const atual = useRef(estudoId);
  const doAtual = (id: string) => vivo.current && atual.current === id;
  const url = (id: string) => `/api/estudo/${encodeURIComponent(id)}`;

  const setEstudo = useCallback((e: EstudoSala | null) => { estudoRef.current = e; if (vivo.current) setEstudoState(e); }, []);
  const setArquivos = useCallback((a: ArquivoSala[]) => { arquivosRef.current = a; if (vivo.current) setArquivosState(a); }, []);

  /** lê do servidor; `forcar` = aplica mesmo com mudança local no meio (depois de um conflito/falha) */
  const ler = useCallback(async (forcar = false) => {
    const id = estudoId, v = versao.current;
    try {
      const r = await fetch(url(id), { cache: "no-store" });
      if (!doAtual(id)) return;
      if (!r.ok) {
        if (r.status === 404 || r.status === 403) { setErro("nao_existe"); setEstudo(null); setArquivos([]); setPapel(null); }
        else if (!estudoRef.current) setErro("falha");
        return;
      }
      const d = await corpo(r);
      if (!doAtual(id) || !d?.estudo) return;
      if (!forcar && (versao.current !== v || gravando.current > 0)) return;
      setEstudo({ id: String(d.estudo.id), titulo: String(d.estudo.titulo ?? ""), rev: Number(d.estudo.rev) || 0, status: d.estudo.status ?? "rascunho", arvore: arvoreDaLeitura(d.estudo.arvore), ...(d.estudo.coletivo === true ? { coletivo: true } : {}), geracao: geracaoSegura(d.estudo.geracao) });
      setArquivos(Array.isArray(d.arquivos) ? d.arquivos.map(arquivoDoServidor) : []);
      setPapel(d.papel === "dono" || d.papel === "editor" || d.papel === "leitor" ? d.papel : null);
      setEu(typeof d.eu === "string" ? d.eu : null);
      setAcademico(d.academico === true);
      setConselho(d.recursos?.conselho === true);
      setCurso(cursoSeguro(d.curso));
      const meus = d.resultados && typeof d.resultados === "object" ? Object.fromEntries(Object.entries(d.resultados).flatMap(([l, x]) => { const ok = limparResultado(x); return ok ? [[l, ok]] : []; })) : {};
      // o que ainda não foi gravado vale mais que o que o servidor mandou
      for (const [l, x] of Object.entries(aGravar.current.get(id) ?? {})) meus[l] = juntar(meus[l], x);
      setResultados(meus);
      if (!marcando.current.get(id)) setFeitas(Array.isArray(d.feitas) ? d.feitas.filter((x: unknown): x is string => typeof x === "string") : []);
      setErro(null);
    } catch {
      if (doAtual(id) && !estudoRef.current) setErro("falha");
    } finally {
      if (doAtual(id)) setCarregando(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estudoId, setEstudo, setArquivos]);

  useEffect(() => {
    // outro estudo: nada do anterior sobra (árvore, rev, fila de gravações, leituras no ar)
    vivo.current = true;
    if (atual.current !== estudoId) {
      atual.current = estudoId;
      versao.current++;
      gravando.current = 0;
      fila.current = Promise.resolve();
      setEstudo(null); setArquivos([]); setPapel(null); setEu(null); setErro(null); setAviso(null); setAcademico(false); setCurso(null); setFeitas([]);
    }
    setCarregando(true);
    void ler(true);
    const t = intervalo > 0 ? setInterval(() => { if (document.visibilityState === "visible") void ler(); }, intervalo) : null;
    const foco = () => { void ler(); };
    window.addEventListener("focus", foco);
    return () => { vivo.current = false; if (t) clearInterval(t); window.removeEventListener("focus", foco); };
  }, [estudoId, ler, intervalo, setEstudo, setArquivos, setFeitas]);

  /** relê já (sem passar por cima de uma mudança local que ainda está gravando) */
  const recarregar = useCallback(() => ler(), [ler]);

  const aplicar = useCallback(async (f: (a: NoEstudo[]) => NoEstudo[]): Promise<boolean> => {
    const id = atual.current, e = estudoRef.current;
    if (!e || !doAtual(id)) return false;
    const put = (arvore: NoEstudo[], rev: number) => fetch(url(id), { method: "PUT", headers: JSON_H, body: JSON.stringify({ arvore, rev }) });
    let nova: NoEstudo[];
    try { nova = f(e.arvore); } catch { return false; } // mudança que não cabe (ErroArvore): nada muda
    versao.current++;
    gravando.current++;
    setEstudo({ ...e, arvore: nova });
    try {
      const r1 = await put(nova, e.rev);
      if (!doAtual(id)) return false;
      if (r1.ok) { const d = await corpo(r1); if (doAtual(id)) setEstudo({ ...estudoRef.current!, rev: Number(d.rev) || e.rev + 1 }); return doAtual(id); }
      const d1 = r1.status === 409 ? await corpo(r1) : null;
      if (!doAtual(id)) return false;
      if (!d1?.atual) { await ler(true); return false; }
      // conflito: a árvore de quem gravou antes, com a MESMA mudança por cima (uma vez)
      const base = arvoreSegura(d1.atual.arvore), revAtual = Number(d1.atual.rev) || 0;
      let segunda: NoEstudo[];
      try { segunda = f(base); } catch { setEstudo({ ...estudoRef.current!, arvore: base, rev: revAtual }); setAviso(AVISO_CONFLITO); return false; }
      versao.current++;
      setEstudo({ ...estudoRef.current!, arvore: segunda, rev: revAtual });
      const r2 = await put(segunda, revAtual);
      if (!doAtual(id)) return false;
      if (r2.ok) { const d = await corpo(r2); if (doAtual(id)) setEstudo({ ...estudoRef.current!, rev: Number(d.rev) || revAtual + 1 }); return doAtual(id); }
      await ler(true);
      if (r2.status === 409 && doAtual(id)) setAviso(AVISO_CONFLITO);
      return false;
    } catch {
      if (doAtual(id)) await ler(true);
      return false;
    } finally {
      if (atual.current === id) gravando.current = Math.max(0, gravando.current - 1);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ler, setEstudo]);

  // uma gravação por vez: a 2ª parte do rev que a 1ª acabou de ganhar
  const salvarArvore = useCallback((f: (a: NoEstudo[]) => NoEstudo[]) => {
    const p = fila.current.then(() => aplicar(f));
    fila.current = p.catch(() => false);
    return p;
  }, [aplicar]);

  const mudarArquivo = useCallback(async (arquivoId: string, local: (a: ArquivoSala) => ArquivoSala | null, req: (rota: string) => Promise<Response>, depois?: (d: any) => void) => {
    const id = atual.current;
    versao.current++;
    setArquivos(arquivosRef.current.flatMap((a) => (a.id === arquivoId ? (local(a) ?? []) : [a])));
    try {
      const r = await req(`${url(id)}/arquivos`);
      if (!doAtual(id)) return false;
      if (!r.ok) { await ler(true); return false; }
      const d = await corpo(r);
      if (doAtual(id)) depois?.(d);
      return true;
    } catch { if (doAtual(id)) await ler(true); return false; }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ler, setArquivos]);

  const moverArquivo = useCallback((id: string, noId: string) =>
    mudarArquivo(id, (a) => ({ ...a, noId }), (rota) => fetch(rota, { method: "PATCH", headers: JSON_H, body: JSON.stringify({ arquivoId: id, noId }) })), [mudarArquivo]);

  const renomearArquivo = useCallback((id: string, nome: string) =>
    mudarArquivo(id, (a) => ({ ...a, nome }), (rota) => fetch(rota, { method: "PATCH", headers: JSON_H, body: JSON.stringify({ arquivoId: id, nome }) }),
      (d) => { if (typeof d?.nome === "string") setArquivos(arquivosRef.current.map((a) => (a.id === id ? { ...a, nome: d.nome } : a))); }), [mudarArquivo, setArquivos]);

  const apagarArquivo = useCallback((id: string) =>
    mudarArquivo(id, () => null, (rota) => fetch(`${rota}?arquivoId=${encodeURIComponent(id)}`, { method: "DELETE" })), [mudarArquivo]);

  const salvarConteudo = useCallback((id: string, conteudo: string) =>
    mudarArquivo(id, (a) => ({ ...a, conteudo }), (rota) => fetch(rota, { method: "PATCH", headers: JSON_H, body: JSON.stringify({ arquivoId: id, conteudo }) })), [mudarArquivo]);

  const criarArquivo = useCallback(async (n: NovoArquivoSala): Promise<string | null> => {
    const id = atual.current;
    try {
      const r = await fetch(`${url(id)}/arquivos`, { method: "POST", headers: JSON_H, body: JSON.stringify(n) });
      if (!doAtual(id) || !r.ok) return null;
      const d = await corpo(r);
      await ler(true); // o arquivo novo (com o nome que o servidor deu) entra na árvore
      return doAtual(id) && typeof d?.id === "string" ? d.id : null;
    } catch { return null; }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ler]);

  const renomearEstudo = useCallback(async (titulo: string) => {
    const id = atual.current, e = estudoRef.current, limpo = titulo.trim();
    if (!e || !limpo || !doAtual(id)) return false;
    versao.current++;
    setEstudo({ ...e, titulo: limpo });
    try {
      const r = await fetch(url(id), { method: "PUT", headers: JSON_H, body: JSON.stringify({ titulo: limpo }) });
      if (!doAtual(id)) return false;
      if (!r.ok) { await ler(true); return false; }
      const d = await corpo(r);
      if (doAtual(id) && typeof d?.titulo === "string" && estudoRef.current) setEstudo({ ...estudoRef.current, titulo: d.titulo });
      return true;
    } catch { if (doAtual(id)) await ler(true); return false; }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ler, setEstudo]);

  const apagarEstudo = useCallback(async () => {
    const id = atual.current;
    const r = await fetch(url(id), { method: "DELETE" }).catch(() => null);
    return !!r?.ok;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // peça 2: revisar uma lição (ou o que couber) e publicar/retirar; depois relê (a árvore traz o veredito, o corpo o curso)
  const revisar = useCallback(async (acad: boolean, noId?: string): Promise<RespostaRevisao | null> => {
    const id = atual.current;
    try {
      const r = await fetch(`${url(id)}/revisao`, { method: "POST", headers: JSON_H, body: JSON.stringify(noId ? { academico: acad, noId } : { academico: acad }) });
      const d = await corpo(r);
      if (doAtual(id)) await ler(); // sem forçar: não passa por cima de uma gravação da árvore no meio
      if (!r.ok || !Array.isArray(d?.licoes)) return null;
      return d.limite === true ? { licoes: d.licoes, limite: true } : { licoes: d.licoes };
    } catch { return null; }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ler]);

  const publicar = useCallback(async (e: DadosPublicar): Promise<RespostaPublicar> => {
    const id = atual.current;
    try {
      const r = await fetch(`${url(id)}/publicar`, { method: "POST", headers: JSON_H, body: JSON.stringify(e) });
      const d = await corpo(r);
      if (doAtual(id)) await ler();
      if (r.ok && typeof d?.slug === "string") return { ok: true, slug: d.slug, versao: Number(d.versao) || 1 };
      if (r.status === 409 && d?.code === "arquivo" && typeof d.nome === "string") return { ok: false, code: "arquivo", nome: d.nome };
      if (r.status === 409 && typeof d?.code === "string") return { ok: false, code: d.code };
      if (r.status === 500 && d?.code === "falha_copia") return { ok: false, code: "falha_copia" };
      return { ok: false, code: r.status === 400 ? "invalido" : "falha" };
    } catch { return { ok: false, code: "falha" }; }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ler]);

  const retirar = useCallback(async (): Promise<boolean> => {
    const id = atual.current;
    const r = await fetch(`${url(id)}/publicar`, { method: "DELETE" }).catch(() => null);
    if (doAtual(id)) await ler();
    return !!r?.ok;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ler]);

  /** #926: marca na hora (o ✓ aparece já) e grava na conta, uma marcação de cada vez.
   *  Falhou = desfaz SÓ esta lição (sobre o estado de agora, sem apagar uma marca mais nova) e avisa.
   *  A lista do servidor só substitui a local quando não sobra outra marcação deste estudo na fila. */
  const marcarLicao = useCallback(async (licaoId: string, feito: boolean): Promise<boolean> => {
    const id = atual.current;
    const com = (fs: string[], marca: boolean) => (marca ? [...new Set([...fs, licaoId])] : fs.filter((x) => x !== licaoId));
    setFeitas(com(feitasRef.current, feito));
    const pend = marcando.current;
    pend.set(id, (pend.get(id) ?? 0) + 1);
    const falhou = () => {
      if (doAtual(id)) { setFeitas(com(feitasRef.current, !feito)); setAviso("Não consegui guardar o seu progresso agora. Tente de novo."); }
      return false;
    };
    const tarefa = filaMarcas.current.then(async () => {
      try {
        const r = await fetch(`${url(id)}/progresso`, { method: "POST", headers: JSON_H, body: JSON.stringify({ licaoId, feito }) });
        const d = r.ok ? await corpo(r) : null;
        if (!Array.isArray(d?.feitas)) return falhou();
        if (doAtual(id) && pend.get(id) === 1) setFeitas(d.feitas.filter((x: unknown): x is string => typeof x === "string"));
        return true;
      } catch { return falhou(); }
      finally { const n = (pend.get(id) ?? 1) - 1; if (n > 0) pend.set(id, n); else pend.delete(id); }
    });
    filaMarcas.current = tarefa.catch(() => {});
    return tarefa;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setFeitas]);

  /** grava os resultados pendentes, na mesma fila das marcas (as duas escritas mexem no mesmo lugar da conta) */
  const gravarResultados = useCallback((saindo = false) => {
    clearTimeout(timerResultado.current); timerResultado.current = undefined;
    const tudo = [...aGravar.current]; aGravar.current = new Map();
    let primeira = true;
    for (const [id, ls] of tudo) for (const [licaoId, resultado] of Object.entries(ls)) {
      const mandar = async () => {
        const r = await fetch(`${url(id)}/progresso`, { method: "POST", headers: JSON_H, body: JSON.stringify({ licaoId, resultado }), ...(saindo ? { keepalive: true } : {}) }).catch(() => null);
        // sem rede: volta para a fila e vai junto do próximo (lição que sumiu, 400/404, não volta)
        if (!r || r.status >= 500) { const p = aGravar.current.get(id) ?? {}; aGravar.current.set(id, { ...p, [licaoId]: juntar(resultado, p[licaoId] ?? resultado) }); }
      };
      // saindo da página: a 1ª sai já (depois não daria tempo); com outra escrita em curso, espera a vez para não apagar a dela
      const ja = saindo && primeira && !marcando.current.size;
      primeira = false;
      filaMarcas.current = (ja ? mandar() : filaMarcas.current.then(mandar)).catch(() => {});
    }
  }, []);
  const anotar = useCallback((licaoId: string, e: EventoLicao) => {
    const id = atual.current, novo = anotarEvento(resultadosRef.current[licaoId], e);
    setResultados({ ...resultadosRef.current, [licaoId]: novo });
    aGravar.current.set(id, { ...aGravar.current.get(id), [licaoId]: novo });
    timerResultado.current ??= setTimeout(() => gravarResultados(), GRAVA_RESULTADO_MS);
  }, [setResultados, gravarResultados]);
  useEffect(() => {
    const sair = () => { if (document.visibilityState === "hidden") gravarResultados(true); };
    document.addEventListener("visibilitychange", sair);
    return () => { document.removeEventListener("visibilitychange", sair); gravarResultados(true); };
  }, [gravarResultados]);

  return {
    estudo, arquivos, papel, eu, carregando, erro, aviso, limparAviso: useCallback(() => setAviso(null), []),
    salvarArvore, moverArquivo, renomearArquivo, apagarArquivo, renomearEstudo, apagarEstudo, recarregar, criarArquivo, salvarConteudo,
    academico, curso, revisar, publicar, retirar, feitas, marcarLicao, resultados, anotar,
    recursos: useMemo(() => (conselho ? { conselho: true } : {}), [conselho]),
  };
}
