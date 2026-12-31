"use client";
/**
 * ListaColetivos — as salas coletivas que a pessoa JÁ tem (não se cria mais sala coletiva: o estudo nasce em "Novo estudo").
 * Só aparece com a flag ESTUDO_COLETIVO ligada (GET /api/coletivo/flag).
 * Abrir = a página da sala em tela cheia (/coletivo/:id).
 */
import { useCallback, useEffect, useState } from "react";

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

/** só as salas que já existem (some se não há nenhuma). Criar sala coletiva saiu (dez/2026): o estudo nasce em "Novo estudo"
 *  e as pessoas entram por dentro dele — duas portas de criar davam versões em conflito do mesmo estudo */
export default function ListaColetivos({ naSidebar = false, cores }: { naSidebar?: boolean; cores: { tinta: string; suave: string; destaque: string; erro: string } }) {
  const on = useColetivoFlag();
  const [salas, setSalas] = useState<Resumo[] | null>(null);

  const carregar = useCallback(async () => {
    const r = await fetch("/api/coletivo", { cache: "no-store" }).catch(() => null);
    const d = r?.ok ? await r.json().catch(() => null) : null;
    setSalas(Array.isArray(d?.salas) ? d.salas : []);
  }, []);
  useEffect(() => { if (on) void carregar(); }, [on, carregar]);

  if (!on || !salas?.length) return null;
  return (
    <section aria-label="Estudos coletivos" className={naSidebar ? "mt-2" : "mt-4"} style={{ color: cores.tinta }}>
      <p className="px-2 pb-1 pt-1 text-[12px]" style={{ color: cores.suave }}>Estudos em grupo</p>
      {salas?.map((s) => (
        <a key={s.id} href={`/coletivo/${s.id}`} className="z-foco flex w-full items-baseline gap-2 rounded-[10px] px-2 py-1.5 text-left text-[13px]">
          <span className="min-w-0 flex-1 truncate">{s.titulo}</span>
          <span className="shrink-0 text-[12px]" style={{ color: cores.suave }}>{s.pessoas} {s.pessoas === 1 ? "pessoa" : "pessoas"}</span>
        </a>
      ))}
    </section>
  );
}
