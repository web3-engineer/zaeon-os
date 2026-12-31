"use client";
/**
 * CartaoMissao — o "Novo estudo" com o gerador ligado, MINIMALISTA (dez/2026, pedido do dono: sem o card cheio de
 * etiquetas). Um campo ("O que você quer estudar?") e um botão. O tipo do estudo o servidor descobre sozinho; as fases,
 * as provas e as sugestões saíram da frente. Gerando: uma linha só. Pronto: o título e "Abrir estudo".
 * A BANDEJA "Chamar seus amigos pra estudar" (dez/2026) fica sempre à vista: antes de gerar ela avisa que o link vem; com
 * o estudo criado, o link de convite já aparece pronto para copiar (LinkDeConvite) e "Chamar pelo nome" abre o Compartilhar.
 */
import { useEffect, useState } from "react";
import { Users, X } from "lucide-react";
import ChuvaDeGeracao from "./ChuvaDeGeracao";
import Compartilhar from "./Compartilhar";
import { dispensarGeracao, iniciarGeracao, useGeracaoEmCurso } from "./geracaoEmCurso";
import LinkDeConvite from "./LinkDeConvite";
import { C, CSS, LETRA, tom } from "./estilo";

type Fase = { tipo: "tema" } | { tipo: "gerando" } | { tipo: "pronto"; id: string; titulo: string } | { tipo: "erro"; msg: string };

export default function CartaoMissao({ onCriado, onFechar }: { onCriado: (id: string) => void; onFechar: () => void }) {
  // a geração mora fora do cartão (./geracaoEmCurso): fechar aqui não para nada, e reabrir mostra em que pé está
  const emCurso = useGeracaoEmCurso();
  const [tema, setTema] = useState(() => (emCurso?.fase === "erro" ? emCurso.tema : ""));
  const [convidar, setConvidar] = useState(false);
  const limpo = tema.trim();
  const fase: Fase = !emCurso ? { tipo: "tema" }
    : emCurso.fase === "montando" ? { tipo: "gerando" }
    : emCurso.fase === "erro" ? { tipo: "erro", msg: emCurso.erro ?? "Não deu para gerar o estudo agora. Tente de novo." }
    : { tipo: "pronto", id: emCurso.id!, titulo: emCurso.titulo ?? emCurso.tema };

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape" && !convidar) onFechar(); };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [convidar, onFechar]);

  const gerar = () => { if (limpo.length >= 3) iniciarGeracao(limpo); };

  const gerando = fase.tipo === "gerando";
  const chovendo = !!emCurso && (emCurso.fase === "montando" || emCurso.fase === "escrevendo");
  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4" style={{ background: chovendo ? "#03070a" : "rgba(5,15,30,.6)" }} onMouseDown={onFechar}>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      {/* enquanto o estudo é gerado, o fundo é a chuva de letras (o tema e as lições, caindo) */}
      {chovendo && <ChuvaDeGeracao palavras={[emCurso!.titulo ?? emCurso!.tema, ...emCurso!.licoes]} />}
      <section role="dialog" aria-modal="true" aria-label="Novo estudo do grupo" onMouseDown={(e) => e.stopPropagation()}
        className="relative w-full max-w-[480px] rounded-[14px] border p-5" style={{ borderColor: C.fio, background: C.folha, color: C.tinta, fontFamily: LETRA }}>
        <header className="flex items-start justify-between gap-3">
          <h2 className="text-[17px] font-semibold">{fase.tipo === "pronto" ? "Estudo criado" : gerando ? "Gerando o seu estudo" : "O que você quer estudar?"}</h2>
          <button type="button" onClick={onFechar} aria-label="Fechar" className="z-foco rounded-[6px] p-1" style={{ color: C.apagado }}><X className="h-4 w-4" /></button>
        </header>

        {fase.tipo === "pronto" ? (
          <div className="mt-3">
            <p className="text-[19px] font-semibold leading-snug">{fase.titulo}</p>
            <p role="status" className="mt-1 text-[13px]" style={{ color: C.suave }}>
              {emCurso?.fase === "completo" ? "Todas as lições estão prontas." : emCurso?.total ? `${emCurso.feitas} de ${emCurso.total} lições escritas. Você já pode começar.` : "As lições vão sendo escritas enquanto você começa."}
            </p>
            {emCurso?.fase === "escrevendo" && emCurso.total > 0 && (
              <div aria-hidden className="mt-2 h-1 overflow-hidden rounded-full" style={{ background: tom(C.traco, 18) }}>
                <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${Math.round((emCurso.feitas / emCurso.total) * 100)}%`, background: C.traco }} />
              </div>
            )}
            <Bandeja>
              <LinkDeConvite estudoId={fase.id} jaPedir />
              <button type="button" onClick={() => setConvidar(true)} className="z-foco mt-1 rounded-[3px] text-[12.5px] underline underline-offset-2" style={{ color: C.traco }}>Chamar pelo nome</button>
            </Bandeja>
            <div className="mt-4 flex justify-end">
              <button type="button" onClick={() => { const id = fase.id; dispensarGeracao(); onCriado(id); }} className="z-acao z-alvo rounded-[8px] px-4 py-1.5 text-[13.5px] font-semibold">Abrir estudo</button>
            </div>
            {convidar && <Compartilhar estudoId={fase.id} onFechar={() => setConvidar(false)} />}
          </div>
        ) : gerando ? (
          <div className="mt-3">
            <p className="text-[19px] font-semibold leading-snug">{emCurso!.tema}</p>
            <p role="status" className="mt-2 text-[13px]" style={{ color: C.suave }}>Montando o estudo… <Relogio desde={emCurso!.inicio} /></p>
            <p className="mt-3 text-[13px] leading-snug" style={{ color: C.suave }}>Pode sair daqui. O estudo continua sendo gerado e aparece na sua lista quando ficar pronto.</p>
            <div className="mt-4 flex justify-end">
              <button type="button" onClick={onFechar} className="z-foco z-alvo rounded-[8px] border px-4 py-1.5 text-[13.5px] font-semibold" style={{ borderColor: C.fio }}>Sair e deixar gerando</button>
            </div>
          </div>
        ) : (
          <>
            <textarea
              aria-label="Tema do estudo" value={tema} rows={2} maxLength={200} autoFocus
              onChange={(e) => { setTema(e.target.value); if (fase.tipo === "erro") dispensarGeracao(); }}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); gerar(); } }}
              placeholder="Ex.: Estação meteorológica com ESP32"
              className="z-foco mt-3 w-full resize-none rounded-[6px] border bg-transparent px-3 py-2 text-[17px] leading-snug outline-none"
              style={{ borderColor: C.fio, color: C.tinta }}
            />
            {fase.tipo === "erro" && <p role="alert" className="mt-2 text-[13px]" style={{ color: C.coral }}>{fase.msg}</p>}
            <Bandeja>
              <p className="text-[12.5px] leading-snug" style={{ color: C.suave }}>Assim que o estudo ficar pronto, o link de convite aparece aqui para você mandar pra galera.</p>
            </Bandeja>
            <div className="mt-4 flex items-center justify-end gap-3">
              <button type="button" onClick={gerar} disabled={limpo.length < 3}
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

/** há quanto tempo o estudo está sendo montado (m:ss), contado no relógio da pessoa */
function Relogio({ desde }: { desde: number }) {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setAgora(Date.now()), 1000); return () => clearInterval(t); }, []);
  const s = Math.max(0, Math.floor((agora - desde) / 1000));
  return <span style={{ fontVariantNumeric: "tabular-nums" }}>{Math.floor(s / 60)}:{String(s % 60).padStart(2, "0")}</span>;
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
