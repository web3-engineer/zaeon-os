"use client";
/**
 * ListaColetivos — a seção "Estudos coletivos" na lista da Sala de Estudos: as minhas salas e "Novo estudo coletivo"
 * (pede o tema; a IA monta os temas na hora). Só aparece com a flag ESTUDO_COLETIVO ligada (GET /api/coletivo/flag).
 * Abrir = a página da sala em tela cheia (/coletivo/:id).
 */
import { useCallback, useEffect, useState } from "react";
import { Users } from "lucide-react";
import { pedirTexto } from "@/lib/ui/avisos";

export type ResumoColetivo = { id: string; titulo: string; topico: string; souDono: boolean; pessoas: number };
type Resumo = ResumoColetivo;

/** #934: as minhas salas coletivas (null = carregando; [] com a flag desligada) — "Em grupo" da Sala de Estudos.
 *  `chave`: mudar = ler de novo (a sidebar relê quando a seção abre) */
export function useSalasColetivas(on: boolean | null, chave = 0): ResumoColetivo[] | null {
  const [salas, setSalas] = useState<ResumoColetivo[] | null>(null);
  useEffect(() => {
    if (on === null) return;
    if (!on) { setSalas([]); return; }
    let vivo = true;
    fetch("/api/coletivo", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null)
      .then((d) => { if (vivo) setSalas(Array.isArray(d?.salas) ? d.salas : []); });
    return () => { vivo = false; };
  }, [on, chave]);
  return salas;
}

export function useColetivoFlag(): boolean | null {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    let vivo = true;
    fetch("/api/coletivo/flag", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d) => { if (vivo) setOn(d?.ligado === true); }).catch(() => { if (vivo) setOn(false); });
    return () => { vivo = false; };
  }, []);
  return on;
}

/** criar um estudo coletivo (pede o tema e vai para a sala). #930: a lista grande da Sala usa no botão "Estudo em grupo" */
export function useNovoColetivo() {
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const nova = async () => {
    if (ocupado) return;
    const tema = await pedirTexto({ titulo: "Tema do estudo coletivo", dica: "Ex.: Cálculo 1 — limites e derivadas", botao: "Criar" });
    if (!tema) return;
    setOcupado(true); setAviso("Montando os temas com a IA…");
    const r = await fetch("/api/coletivo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ titulo: tema, topico: tema }) }).catch(() => null);
    const d = r ? await r.json().catch(() => null) : null;
    setOcupado(false);
    if (r?.ok && typeof d?.id === "string") { window.location.href = `/coletivo/${d.id}`; return; }
    setAviso(typeof d?.error === "string" ? d.error : "Não consegui criar agora. Tente de novo.");
  };
  return { nova, ocupado, aviso };
}

/** `semNovo` (#930): o "Novo" fica no botão "Estudo em grupo", ao lado do "Novo estudo"; aqui só as salas (some se não há nenhuma) */
export default function ListaColetivos({ naSidebar = false, semNovo = false, cores }: { naSidebar?: boolean; semNovo?: boolean; cores: { tinta: string; suave: string; destaque: string; erro: string } }) {
  const on = useColetivoFlag();
  const [salas, setSalas] = useState<Resumo[] | null>(null);
  const { nova, ocupado, aviso } = useNovoColetivo();

  const carregar = useCallback(async () => {
    const r = await fetch("/api/coletivo", { cache: "no-store" }).catch(() => null);
    const d = r?.ok ? await r.json().catch(() => null) : null;
    setSalas(Array.isArray(d?.salas) ? d.salas : []);
  }, []);
  useEffect(() => { if (on) void carregar(); }, [on, carregar]);

  if (!on) return null;
  if (semNovo && !salas?.length) return null;
  return (
    <section aria-label="Estudos coletivos" className={naSidebar ? "mt-2" : "mt-4"} style={{ color: cores.tinta }}>
      <p className="px-2 pb-1 pt-1 text-[12px]" style={{ color: cores.suave }}>{semNovo ? "Estudos em grupo" : "Estudos coletivos"}</p>
      {!semNovo && (
        <button type="button" onClick={() => void nova()} disabled={ocupado} className="z-foco mb-1 flex items-center gap-1.5 rounded-[3px] px-2 py-1.5 text-[13px] font-semibold disabled:opacity-40" style={{ color: cores.destaque }}>
          <Users className="h-3.5 w-3.5" aria-hidden /> Novo estudo coletivo
        </button>
      )}
      {aviso && <p role="status" className="mb-1 px-2 text-[12.5px]" style={{ color: ocupado ? cores.suave : cores.erro }}>{aviso}</p>}
      {salas?.map((s) => (
        <a key={s.id} href={`/coletivo/${s.id}`} className="z-foco flex w-full items-baseline gap-2 rounded-[10px] px-2 py-1.5 text-left text-[13px]">
          <span className="min-w-0 flex-1 truncate">{s.titulo}</span>
          <span className="shrink-0 text-[12px]" style={{ color: cores.suave }}>{s.pessoas} {s.pessoas === 1 ? "pessoa" : "pessoas"}</span>
        </a>
      ))}
    </section>
  );
}
