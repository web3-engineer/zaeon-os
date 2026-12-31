"use client";
/**
 * CartaoMissao — o "Novo estudo" com o gerador ligado, MINIMALISTA (dez/2026, pedido do dono: sem o card cheio de
 * etiquetas). Um campo ("O que você quer estudar?") e um botão. O tipo do estudo o servidor descobre sozinho; as fases,
 * as provas e as sugestões saíram da frente. Gerando: uma linha só. Pronto: o título e "Abrir estudo".
 * A BANDEJA "Chamar seus amigos pra estudar" (dez/2026) fica sempre à vista: antes de gerar ela avisa que o link vem; com
 * o estudo criado, o link de convite já aparece pronto para copiar (LinkDeConvite) e "Chamar pelo nome" abre o Compartilhar.
 */
import { useEffect, useRef, useState } from "react";
import { Users, X } from "lucide-react";
import Compartilhar from "./Compartilhar";
import LinkDeConvite from "./LinkDeConvite";
import { C, CSS, LETRA, tom } from "./estilo";

type Fase = { tipo: "tema" } | { tipo: "gerando" } | { tipo: "pronto"; id: string; titulo: string } | { tipo: "erro"; msg: string };

export default function CartaoMissao({ onCriado, onFechar }: { onCriado: (id: string) => void; onFechar: () => void }) {
  const [tema, setTema] = useState("");
  const [fase, setFase] = useState<Fase>({ tipo: "tema" });
  const [convidar, setConvidar] = useState(false);
  const enviando = useRef(false);
  const limpo = tema.trim();

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape" && fase.tipo !== "gerando" && !convidar) onFechar(); };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [fase.tipo, convidar, onFechar]);

  const gerar = async () => {
    if (enviando.current || limpo.length < 3) return;
    enviando.current = true;
    setFase({ tipo: "gerando" });
    try {
      // só o tema: o servidor descobre o tipo do estudo com o modelo
      const r = await fetch("/api/estudo/gerar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tema: limpo }) });
      const d = (await r.json().catch(() => null)) as { id?: string; titulo?: string; error?: string } | null;
      if (r.ok && typeof d?.id === "string") setFase({ tipo: "pronto", id: d.id, titulo: d.titulo || limpo });
      else setFase({ tipo: "erro", msg: d?.error || "Não deu para gerar o estudo agora. Tente de novo." });
    } catch {
      setFase({ tipo: "erro", msg: "Sem conexão. Tente de novo." });
    } finally {
      enviando.current = false;
    }
  };

  const gerando = fase.tipo === "gerando";
  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4" style={{ background: "rgba(5,15,30,.6)" }} onMouseDown={() => { if (!gerando) onFechar(); }}>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <section role="dialog" aria-modal="true" aria-label="Novo estudo do grupo" onMouseDown={(e) => e.stopPropagation()}
        className="w-full max-w-[480px] rounded-[14px] border p-5" style={{ borderColor: C.fio, background: C.folha, color: C.tinta, fontFamily: LETRA }}>
        <header className="flex items-start justify-between gap-3">
          <h2 className="text-[17px] font-semibold">{fase.tipo === "pronto" ? "Estudo criado" : "O que você quer estudar?"}</h2>
          {!gerando && <button type="button" onClick={onFechar} aria-label="Fechar" className="z-foco rounded-[6px] p-1" style={{ color: C.apagado }}><X className="h-4 w-4" /></button>}
        </header>

        {fase.tipo === "pronto" ? (
          <div className="mt-3">
            <p className="text-[19px] font-semibold leading-snug">{fase.titulo}</p>
            <p className="mt-1 text-[13px]" style={{ color: C.suave }}>As lições vão sendo escritas enquanto você começa.</p>
            <Bandeja>
              <LinkDeConvite estudoId={fase.id} jaPedir />
              <button type="button" onClick={() => setConvidar(true)} className="z-foco mt-1 rounded-[3px] text-[12.5px] underline underline-offset-2" style={{ color: C.traco }}>Chamar pelo nome</button>
            </Bandeja>
            <div className="mt-4 flex justify-end">
              <button type="button" onClick={() => onCriado(fase.id)} className="z-acao z-alvo rounded-[8px] px-4 py-1.5 text-[13.5px] font-semibold">Abrir estudo</button>
            </div>
            {convidar && <Compartilhar estudoId={fase.id} onFechar={() => setConvidar(false)} />}
          </div>
        ) : (
          <>
            <textarea
              aria-label="Tema do estudo" value={tema} disabled={gerando} rows={2} maxLength={200} autoFocus
              onChange={(e) => { setTema(e.target.value); if (fase.tipo === "erro") setFase({ tipo: "tema" }); }}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void gerar(); } }}
              placeholder="Ex.: Estação meteorológica com ESP32"
              className="z-foco mt-3 w-full resize-none rounded-[6px] border bg-transparent px-3 py-2 text-[17px] leading-snug outline-none"
              style={{ borderColor: C.fio, color: C.tinta }}
            />
            {fase.tipo === "erro" && <p role="alert" className="mt-2 text-[13px]" style={{ color: C.coral }}>{fase.msg}</p>}
            <Bandeja>
              <p className="text-[12.5px] leading-snug" style={{ color: C.suave }}>Assim que o estudo ficar pronto, o link de convite aparece aqui para você mandar pra galera.</p>
            </Bandeja>
            <div className="mt-4 flex items-center justify-between gap-3">
              <span role="status" className="text-[13px]" style={{ color: C.suave }}>{gerando ? "Montando o estudo…" : ""}</span>
              <button type="button" onClick={() => void gerar()} disabled={gerando || limpo.length < 3}
                className="z-acao z-alvo rounded-[8px] px-4 py-1.5 text-[13.5px] font-semibold disabled:opacity-40">
                {fase.tipo === "erro" ? "Tentar de novo" : "Gerar estudo"}
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

/** a bandeja do convite: um bloco próprio dentro do cartão, com o nome sempre o mesmo */
function Bandeja({ children }: { children: React.ReactNode }) {
  return (
    <section aria-label="Chamar seus amigos pra estudar" className="mt-4 rounded-[10px] border px-3 py-2.5" style={{ borderColor: tom(C.traco, 30), background: tom(C.traco, 7) }}>
      <h3 className="mb-1.5 flex items-center gap-1.5 text-[13.5px] font-semibold">
        <Users className="h-4 w-4" style={{ color: C.traco }} aria-hidden /> Chamar seus amigos pra estudar
      </h3>
      {children}
    </section>
  );
}
