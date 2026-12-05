"use client";
/**
 * /coletivo/:id?convite=<token> — a sala de estudo coletivo em tela cheia.
 * 1. Sem sessão → /login e volta pra cá. 2. Com convite → POST /entrar e TIRA o token da barra de endereço.
 * 3. Lê a sala (GET /api/coletivo/:id) e relê a cada 15 s com a aba visível (onde a turma está, o teste coletivo).
 * Sem acesso / convite inválido / flag desligada → uma mensagem, nunca tela quebrada.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import type { SalaDTO } from "@/lib/coletivo/server";
import { apiReal } from "@/components/coletivo/api";
import SalaColetiva from "@/components/coletivo/SalaColetiva";
import { useSalaAoVivo } from "@/components/coletivo/useSalaAoVivo";
import { P } from "@/components/coletivo/estilo";

const Conversa = dynamic(() => import("@/components/mensagens/Conversa"), { ssr: false });
type Estado = "carregando" | "pronto" | "convite_invalido" | "sem_acesso";
const RELER_MS = 15_000;

export default function PaginaColetivo() {
  const { id } = useParams<{ id: string }>();
  const sp = useSearchParams();
  const router = useRouter();
  const { status, data: sessao } = useSession();
  const [estado, setEstado] = useState<Estado>("carregando");
  const [sala, setSala] = useState<SalaDTO | null>(null);
  const convite = sp.get("convite");
  const api = useMemo(() => apiReal(id), [id]);
  // presença, balões e áudio (antes dos retornos: hook sempre chamado; sem sala ainda, ele espera)
  const vivo = useSalaAoVivo({ salaId: id, canalId: sala?.canalId ?? "", euId: sala?.euId ?? "", euNome: sessao?.user?.name || "Você" });

  const ler = useCallback(async () => {
    const r = await fetch(`/api/coletivo/${id}`, { cache: "no-store" }).catch(() => null);
    if (!r?.ok) { if (r?.status === 404 || r?.status === 401) setEstado("sem_acesso"); return; }
    setSala(await r.json());
    setEstado("pronto");
  }, [id]);

  useEffect(() => {
    if (status === "loading") return;
    if (status === "unauthenticated") {
      const volta = `/coletivo/${id}${convite ? `?convite=${encodeURIComponent(convite)}` : ""}`;
      router.replace(`/login?callbackUrl=${encodeURIComponent(volta)}`);
      return;
    }
    let vivo = true;
    (async () => {
      if (convite) {
        const r = await fetch(`/api/coletivo/${id}/entrar`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: convite }) }).catch(() => null);
        if (!vivo) return;
        router.replace(`/coletivo/${id}`);
        if (!r?.ok) { setEstado("convite_invalido"); return; }
      }
      await ler();
    })();
    return () => { vivo = false; };
  }, [status, id, convite, router, ler]);

  useEffect(() => {
    if (estado !== "pronto") return;
    const t = setInterval(() => { if (document.visibilityState === "visible") void ler(); }, RELER_MS);
    return () => clearInterval(t);
  }, [estado, ler]);

  if (estado === "convite_invalido") return <Aviso titulo="Convite inválido" texto="Este link venceu ou foi trocado. Peça um novo a quem criou a sala." />;
  if (estado === "sem_acesso") return <Aviso titulo="Sem acesso" texto="Esta sala não existe, o estudo coletivo não está ligado, ou você ainda não foi convidado." />;
  if (estado === "carregando" || !sala) return <Aviso titulo="Abrindo a sala…" texto="" />;
  return (
    <div className="flex h-[100dvh] flex-col" style={{ background: P.papel }}>
      <div className="flex flex-none items-center gap-2 border-b px-3 py-1.5 text-[13px]" style={{ borderColor: P.linha, color: P.suave }}>
        <Link href="/research-lab" className="underline underline-offset-2">← Voltar ao laboratório</Link>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto lg:overflow-hidden">
        <SalaColetiva
          sala={sala} api={api} vivo={vivo} onMudou={() => void ler()}
          conversaTurma={
            <Conversa
              item={{ id: sala.canalId, tipo: "grupo", chave: sala.canalId, titulo: `Turma · ${sala.titulo}`, avatar: null, ultima: null, naoLidas: 0 }}
              onLida={() => undefined} onMudou={() => void ler()}
            />
          }
        />
      </div>
    </div>
  );
}

function Aviso({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center gap-3 px-6 text-center" style={{ background: P.papel, color: P.tinta }}>
      <h1 className="text-2xl font-semibold">{titulo}</h1>
      {texto && <p className="max-w-[520px] text-base" style={{ color: P.suave }}>{texto}</p>}
      {titulo !== "Abrindo a sala…" && <Link href="/research-lab" className="underline" style={{ color: P.caneta }}>Voltar ao laboratório</Link>}
    </main>
  );
}
