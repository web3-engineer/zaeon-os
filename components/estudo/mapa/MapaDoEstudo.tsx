"use client";
/**
 * MapaDoEstudo — a vista "Mapa vivo" da sala: o estudo desenhado no estilo que a pessoa escolheu no Painel de visão
 * (preso à borda de cima da moldura), a legenda dos estados e, ao clicar num nó, a FICHA dele ao lado.
 * MapaDoEstudoAberto = o mesmo, lendo o estudo do servidor (/api/estudo/[id]) e montando o mapa da árvore + progresso.
 * Desenho: docs/superpowers/specs/2026-12-09-estudo-generativo-coletivo-design.md (seções 3 e 4).
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import { mapaComPartes, mapaComTarefas, mapaDaArvore, type PartesDoMapa } from "@/lib/estudo/mapa/mapa";
import type { EstadoNo, MapaEstudo, TarefaMapa } from "@/lib/estudo/mapa/tipos";
import type { NoEstudo } from "@/lib/estudo/tipos";
import { C, CSS, LETRA } from "../estilo";
import { corDoEstado, corPorId, NOME_ESTADO } from "./cores";
import { ESTILOS } from "./estilos";
import SeletorEstilo from "./SeletorEstilo";
import { useEstiloMapa } from "./useEstiloMapa";

type Props = {
  mapa: MapaEstudo;
  userId: string | null;
  nomeDoAutor?: (id?: string) => string | undefined;
  corDoAutor?: (id?: string) => string;
};

const TIPO: Record<string, string> = { fase: "Fase", licao: "Lição", pasta: "Pasta", estudo: "Estudo", arquivo: "Arquivo", peca: "Peça", estrutura: "Estrutura", tarefa: "Tarefa do projeto" };
const ESTADOS: EstadoNo[] = ["feito", "agora", "falta", "falhou"];

export default function MapaDoEstudo({ mapa, userId, nomeDoAutor, corDoAutor = corPorId }: Props) {
  const [estilo, setEstilo] = useEstiloMapa(userId);
  const [sel, setSel] = useState<string | null>(null);
  const no = sel ? mapa.nos.find((n) => n.id === sel) ?? null : null;
  const { Desenho } = ESTILOS[estilo];
  return (
    <div className="flex h-full min-h-0 flex-col" style={{ fontFamily: LETRA, color: C.tinta }}>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 pb-1 pt-3">
        <h2 className="min-w-0 truncate text-[15px] font-semibold">{mapa.titulo}</h2>
        <ul className="flex flex-wrap gap-x-3 gap-y-1 text-[11.5px]" style={{ color: C.suave }} aria-label="Legenda">
          {ESTADOS.map((e) => (
            <li key={e} className="flex items-center gap-1.5"><i className="inline-block h-2 w-2 rounded-full" style={{ background: corDoEstado(e) }} />{NOME_ESTADO[e]}</li>
          ))}
        </ul>
      </div>
      {/* a moldura do mapa, com o Painel de visão encaixado na borda de cima */}
      <div className="relative mx-3 mb-3 mt-[76px] flex min-h-0 flex-1 rounded-[12px] border z-papel" style={{ borderColor: C.fio }}>
        <div className="absolute left-1/2 top-0 z-10 max-w-[calc(100%-16px)] -translate-x-1/2 -translate-y-1/2">
          <SeletorEstilo valor={estilo} onChange={setEstilo} />
        </div>
        <div className="min-h-0 min-w-0 flex-1 overflow-auto px-2 pb-2 pt-[74px]">
          <Desenho mapa={mapa} corDoAutor={corDoAutor} selecionado={sel} onNo={(id) => setSel((s) => (s === id ? null : id))} />
        </div>
        {no && (
          <aside aria-label="Ficha do nó" className="absolute inset-x-0 bottom-0 z-20 max-h-[55%] overflow-auto rounded-b-[12px] border-t p-4 text-[13px] sm:static sm:z-auto sm:max-h-none sm:w-60 sm:shrink-0 sm:rounded-none sm:border-l sm:border-t-0 sm:pt-[74px]" style={{ borderColor: C.linha, background: "rgba(10,37,64,.94)" }}>
            <div className="flex items-start justify-between gap-2">
              <span className="text-[10px] uppercase tracking-[.16em]" style={{ color: C.apagado }}>{TIPO[no.tipo] ?? no.tipo}</span>
              <button type="button" aria-label="Fechar a ficha" onClick={() => setSel(null)} className="z-foco -mr-1 -mt-1 rounded-[3px] p-1" style={{ color: C.apagado }}><X className="h-3.5 w-3.5" /></button>
            </div>
            <h3 className="mt-1 break-words text-[15px] font-semibold">{no.nome}</h3>
            <p className="mt-3 flex items-center gap-2"><i className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: corDoEstado(no.estado) }} />{NOME_ESTADO[no.estado]}</p>
            {no.autorId && (
              <p className="mt-2 flex items-center gap-2" style={{ color: C.suave }}>
                <i className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: corDoAutor(no.autorId) }} />
                {nomeDoAutor?.(no.autorId) ?? "Alguém do grupo"}
              </p>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}

type Resposta = { eu?: string; feitas?: string[]; estudo?: { titulo: string; arvore: NoEstudo[]; mapa?: PartesDoMapa; geracao?: { estado?: string } }; arquivos?: { noId: string; autorId?: string; autorNome?: string; criadoEm?: number | string }[];
  /** fatia 3: as tarefas do projeto do grupo (só com o gerador ligado) */
  tarefas?: TarefaMapa[] };

/** quanto o pedido pode demorar antes de virar "Tentar de novo" */
export const PRAZO_MAPA_MS = 15_000;
/** de quanto em quanto tempo o mapa aberto relê o estudo (só com a aba visível) */
export const RELER_MAPA_MS = 30_000;

/** quem escreveu por último em cada nó (e o nome de cada pessoa, quando a rota manda) */
function autoresDe(arquivos: NonNullable<Resposta["arquivos"]>): { porNo: Record<string, string>; nomes: Record<string, string> } {
  const porNo: Record<string, string> = Object.create(null), quando: Record<string, number> = Object.create(null), nomes: Record<string, string> = Object.create(null);
  for (const a of arquivos) {
    if (!a?.noId || !a.autorId) continue;
    const t = typeof a.criadoEm === "number" ? a.criadoEm : Date.parse(String(a.criadoEm ?? "")) || 0;
    if (!(a.noId in quando) || t >= quando[a.noId]) { quando[a.noId] = t; porNo[a.noId] = a.autorId; }
    if (a.autorNome) nomes[a.autorId] = a.autorNome;
  }
  return { porNo, nomes };
}

/** lê o mapa do estudo (a rota leve: sem o conteúdo dos arquivos), com prazo; null = não deu */
async function lerMapaDoEstudo(estudoId: string): Promise<Resposta | null> {
  const ctrl = new AbortController();
  const prazo = setTimeout(() => ctrl.abort(), PRAZO_MAPA_MS);
  try {
    const res = await fetch(`/api/estudo/${encodeURIComponent(estudoId)}/mapa`, { cache: "no-store", signal: ctrl.signal });
    const d = res.ok ? ((await res.json()) as Resposta | null) : null;
    return d?.estudo && Array.isArray(d.estudo.arvore) ? d : null;
  } catch { return null; } finally { clearTimeout(prazo); }
}

export function MapaDoEstudoAberto({ estudoId }: { estudoId: string }) {
  const [r, setR] = useState<Resposta | null>(null);
  const [erro, setErro] = useState(false);
  const ler = useCallback(async (quieto = false) => {
    if (!quieto) setErro(false);
    const d = await lerMapaDoEstudo(estudoId);
    if (d) { setR(d); setErro(false); } else if (!quieto) setErro(true); // releitura que falha mantém o mapa que já está na tela
  }, [estudoId]);
  useEffect(() => { setR(null); void ler(); }, [ler]);
  // o grupo mexe enquanto o mapa está aberto: relê ao voltar pra aba e a cada RELER_MAPA_MS com a aba visível
  useEffect(() => {
    const visivel = () => typeof document === "undefined" || document.visibilityState !== "hidden";
    const aoVoltar = () => { if (visivel()) void ler(true); };
    const t = setInterval(() => { if (visivel()) void ler(true); }, RELER_MAPA_MS);
    document.addEventListener("visibilitychange", aoVoltar);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", aoVoltar); };
  }, [ler]);
  const montado = useMemo(() => {
    if (!r?.estudo) return null;
    const { porNo, nomes } = autoresDe(Array.isArray(r.arquivos) ? r.arquivos : []);
    const base = mapaDaArvore(r.estudo, Array.isArray(r.feitas) ? r.feitas : [], porNo);
    // fatia 2 (estudo gerado): as partes do projeto sob as fases e, enquanto a IA escreve, as lições ainda vazias girando
    const comPartes = r.estudo.mapa && Array.isArray(r.estudo.mapa.partes) ? mapaComPartes(base, r.estudo.arvore, r.estudo.mapa) : base;
    const comConteudo = new Set((Array.isArray(r.arquivos) ? r.arquivos : []).map((a) => a?.noId));
    // fatia 3: as tarefas do projeto penduradas nas partes (ou na fase Final), na cor de quem pegou
    const tarefas = Array.isArray(r.tarefas) ? r.tarefas : [];
    for (const t of tarefas) if (t.donoId && t.donoNome) nomes[t.donoId] = t.donoNome;
    const comTarefas = mapaComTarefas(comPartes, r.estudo.arvore, tarefas);
    const mapa = r.estudo.geracao?.estado === "gerando"
      ? { ...comTarefas, nos: comTarefas.nos.map((n) => (n.tipo === "licao" && !comConteudo.has(n.id) ? { ...n, gerando: true } : n)) }
      : comTarefas;
    return { mapa, nomes, eu: r.eu ?? null };
  }, [r]);
  if (erro && !montado) {
    return (
      <div className="grid h-full place-items-center text-[13px]" style={{ fontFamily: LETRA, color: C.suave }}>
        <div className="text-center">
          <p>Não deu para montar o mapa.</p>
          <button type="button" onClick={() => void ler()} className="z-foco mt-2 rounded-[4px] border px-3 py-1" style={{ borderColor: C.fio, color: C.traco }}>Tentar de novo</button>
        </div>
      </div>
    );
  }
  if (!montado) return <div className="grid h-full place-items-center text-[13px]" style={{ fontFamily: LETRA, color: C.apagado }}>Montando o mapa…</div>;
  const { mapa, nomes, eu } = montado;
  return <MapaDoEstudo mapa={mapa} userId={eu} nomeDoAutor={(id) => (id && id === eu ? "Você" : id ? nomes[id] : undefined)} />;
}
