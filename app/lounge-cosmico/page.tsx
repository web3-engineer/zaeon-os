"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import dynamic from "next/dynamic";
import NomeUsuarioForm from "@/components/lounge/NomeUsuarioForm";
import EscolherPersonagem from "@/components/lounge/EscolherPersonagem";
import type { Personagem } from "@/lib/cyber/personagem";
import { corDaArmadura } from "@/lib/cyber/cores";
import { ROTA_NAVE_ATUAL, abreNaveUnity } from "@/lib/cyber/naveUnity";

const CosmicLounge = dynamic(() => import("@/components/cyber/CosmicLounge"), { ssr: false, loading: () => (
  // #870: enquanto o código do cyberespaço baixa, a tela preta diz o que está acontecendo
  <div className="flex h-full w-full items-center justify-center bg-[#03030a]"><p role="status" className="text-[13px] font-medium text-white/80">Abrindo o cyberespaço…</p></div>
) });
const NaveUnity = dynamic(() => import("@/components/cyber/NaveUnity"), { ssr: false });

/**
 * Cyberespaço (Lounge Cósmico) — a "Zaeon" como espaço RPG (componente three.js `CosmicLounge`; protótipo em docs/prototypes).
 * Hub central: estar aqui é o caminho para o laboratório (Sala de Estudos / research-lab).
 * Rota imersiva: o Navbar global some aqui (lib/ui/loungeHub.ehRotaImersiva).
 * Começa na NAVE em Unity, no fundo do mar (lib/cyber/naveUnity); convite, mundo e `?nave=atual` abrem o three.js.
 * Só é revelado a quem está logado e já escolheu o nome de usuário e o PERSONAGEM (gênero + cor — lib/cyber/personagem);
 * deslogado volta pra landing.
 */
type Fase = "checando" | "nome" | "personagem" | "pronto" | "nave";

export default function LoungeCosmicoPage() {
  const router = useRouter();
  const { data, status } = useSession();
  const euId = (data?.user as { id?: string } | undefined)?.id;
  const [fase, setFase] = useState<Fase>("checando");
  const [nomeAtual, setNomeAtual] = useState("");
  const [personagem, setPersonagem] = useState<Personagem | null>(null);
  /** o traje de quem joga na nave em Unity: o preto (null) é o do fundador */
  const [traje, setTraje] = useState<string | null>(null);
  const [naveFalhou, setNaveFalhou] = useState(false);
  /** depois do nome: já escolheu o personagem? (falha de rede não prende a pessoa fora) */
  const aposNome = () => {
    fetch("/api/user/personagem")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d && !d.personagem) setFase("personagem"); else { setPersonagem(d?.personagem ?? null); setFase("pronto"); } })
      .catch(() => setFase("pronto"));
  };

  useEffect(() => {
    if (status === "unauthenticated") { router.replace("/"); return; }
    if (status !== "authenticated") return;
    // A nave em Unity é o começo. Dentro do tablet (um iframe) o cyberespaço não abre: o CosmicLounge só pede pra guardá-lo.
    if (abreNaveUnity(window.location.search) && window.self === window.top) {
      let vivo = true;
      fetch("/api/profile", { signal: AbortSignal.timeout(4000) })
        .then((r) => (r.ok ? r.json() : null)).catch(() => null)
        .then((d) => { if (!vivo) return; setTraje(d?.fundador === true ? null : corDaArmadura(euId)); setFase((f) => (f === "checando" ? "nave" : f)); });
      return () => { vivo = false; };
    }
    // A nave particular usa o perfil atual ou o avatar padrão. A configuração
    // de personagem fica na entrada do mundo compartilhado.
    if (new URLSearchParams(window.location.search).get("mundo") !== "1") {
      setFase("pronto");
      return;
    }
    let vivo = true;
    fetch("/api/user/nome")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!vivo) return;
        // Falha de rede/API não prende a pessoa fora: só pede o nome se o servidor disser que falta.
        if (d && d.done === false) { setNomeAtual(d.name || ""); setFase("nome"); }
        else aposNome();
      })
      .catch(() => { if (vivo) setFase("pronto"); });
    return () => { vivo = false; };
  }, [status, router, euId]);

  if (fase === "nome") return <NomeUsuarioForm inicial={nomeAtual} aoConcluir={aposNome} />;
  if (fase === "personagem") return <EscolherPersonagem inicial={personagem} aoConcluir={() => setFase("pronto")} />;
  if (fase === "nave") {
    // não abriu neste aparelho: a nave em three.js, no mesmo lugar (e recarregar a página não insiste na outra)
    const falhou = () => { const sala = new URLSearchParams(window.location.search).get("sala"); window.history.replaceState(null, "", sala ? `${ROTA_NAVE_ATUAL}&sala=${encodeURIComponent(sala)}` : ROTA_NAVE_ATUAL); setNaveFalhou(true); setFase("pronto"); };
    return <div className="fixed inset-0 z-[200] bg-[#03030a]"><NaveUnity traje={traje} onErro={falhou} /></div>;
  }
  if (fase !== "pronto") return <div className="fixed inset-0 z-[200] bg-[#03030a]" />;
  return (
    <div className="fixed inset-0 z-[200] bg-[#03030a]">
      <CosmicLounge modo="tela" />
      {naveFalhou && <AvisoNave onFechar={() => setNaveFalhou(false)} />}
    </div>
  );
}

/** a nave nova não abriu: diz por que a pessoa está na outra, e some sozinho */
function AvisoNave({ onFechar }: { onFechar(): void }) {
  useEffect(() => { const t = setTimeout(onFechar, 7000); return () => clearTimeout(t); }, [onFechar]);
  return <p role="status" className="pointer-events-none absolute inset-x-4 top-16 z-[90] mx-auto w-fit max-w-[min(28rem,90vw)] rounded-lg bg-black/75 px-4 py-2 text-center text-sm text-white">A nave nova não abriu neste aparelho. Você está na nave de antes.</p>;
}
