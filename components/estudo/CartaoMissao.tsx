"use client";
/**
 * CartaoMissao — o "Novo estudo" com o gerador ligado, MINIMALISTA (dez/2026, pedido do dono: sem o card cheio de
 * etiquetas). Um campo ("O que você quer estudar?") e um botão. O tipo do estudo o servidor descobre sozinho; as fases,
 * as provas, as sugestões e o exemplo do campo saíram da frente.
 * GERANDO: o cartão se desfaz em tiras e some; fica só a chuva de letras, com o tema e o relógio escritos sobre ela.
 * PRONTO: o cartão final nasce da chuva, nas cores dela, com o título se decifrando, a BANDEJA "Chamar seus amigos pra
 * estudar" (o link de convite pronto para copiar; "Chamar pelo nome" abre o Compartilhar) e "Iniciar estudo".
 */
import { useEffect, useState } from "react";
import { Users, X } from "lucide-react";
import ChuvaDeGeracao from "./ChuvaDeGeracao";
import Compartilhar from "./Compartilhar";
import { dispensarGeracao, iniciarGeracao, useGeracaoEmCurso } from "./geracaoEmCurso";
import LinkDeConvite from "./LinkDeConvite";
import { C, CSS, LETRA, MONO, tom } from "./estilo";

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

  // o cartão de escrever se DESFAZ em tiras ao gerar (some na chuva); sem animação no teste e com "menos movimento"
  const [desfeito, setDesfeito] = useState<string | null>(null);
  const gerar = () => {
    if (limpo.length < 3) return;
    if (comMovimento()) { setDesfeito(limpo); setTimeout(() => setDesfeito(null), 760); }
    iniciarGeracao(limpo);
  };

  const gerando = fase.tipo === "gerando";
  const chovendo = !!emCurso && emCurso.fase !== "erro";
  const celula = "relative w-full [grid-area:1/1]";
  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4" style={{ background: chovendo ? "#03070a" : "rgba(5,15,30,.6)" }} onMouseDown={onFechar}>
      <style dangerouslySetInnerHTML={{ __html: CSS + CSS_CARTAO }} />
      {/* enquanto o estudo é gerado, a tela é só a chuva de letras (o tema e as lições, caindo) */}
      {chovendo && <ChuvaDeGeracao palavras={[emCurso!.titulo ?? emCurso!.tema, ...emCurso!.licoes]} />}
      {desfeito && (
        <div aria-hidden className={`cm-desfaz pointer-events-none ${celula} max-w-[480px] rounded-[14px] border p-5`} style={{ borderColor: C.fio, background: C.folha, color: C.tinta, fontFamily: LETRA }}>
          <p className="text-[17px] font-semibold">O que você quer estudar?</p>
          <p className="mt-3 rounded-[6px] border px-3 py-2 text-[17px] leading-snug" style={{ borderColor: C.fio }}>{desfeito}</p>
        </div>
      )}

      {gerando ? (
        // GERANDO: nenhum cartão. Só o tema, o relógio e a saída, escritos direto sobre a chuva
        <section role="dialog" aria-modal="true" aria-label="Novo estudo do grupo" onMouseDown={(e) => e.stopPropagation()}
          className={`cm-surge ${celula} max-w-[560px] px-6 py-10 text-center`} style={{ color: VERDE_CLARO, fontFamily: MONO, background: "radial-gradient(closest-side, rgba(3,7,10,.92), rgba(3,7,10,.6) 70%, transparent)" }}>
          <h2 className="text-[12.5px]" style={{ color: VERDE_SUAVE }}>Gerando o seu estudo</h2>
          <p className="mt-3 break-words text-[24px] font-semibold leading-snug" style={{ fontFamily: LETRA, textShadow: "0 0 22px rgba(94,255,190,.45)" }}>{emCurso!.tema}</p>
          <p role="status" className="mt-4 text-[13px]" style={{ color: VERDE_SUAVE }}>Montando o estudo… <Relogio desde={emCurso!.inicio} /></p>
          <button type="button" onClick={onFechar} className="z-foco z-alvo mt-6 rounded-[8px] px-3 py-1.5 text-[12.5px] underline underline-offset-4" style={{ color: VERDE_SUAVE }}>Sair e deixar gerando</button>
        </section>
      ) : fase.tipo === "pronto" ? (
        // PRONTO: o cartão nasce da chuva (as tiras se fecham e as letras se decifram), nas cores dela
        <section role="dialog" aria-modal="true" aria-label="Novo estudo do grupo" onMouseDown={(e) => e.stopPropagation()}
          className={`cm-nasce ${celula} max-w-[480px] rounded-[14px] border p-5`} style={{ ...TEMA_DA_CHUVA, borderColor: C.fio, background: "rgba(4,14,11,.88)", color: C.tinta, fontFamily: LETRA, backdropFilter: "blur(6px)", boxShadow: "0 0 60px -20px rgba(94,255,190,.5)" }}>
          <header className="flex items-start justify-between gap-3">
            <h2 className="text-[12.5px]" style={{ color: C.traco, fontFamily: MONO }}><Decifra texto="Estudo criado" /></h2>
            <button type="button" onClick={onFechar} aria-label="Fechar" className="z-foco rounded-[6px] p-1" style={{ color: C.suave }}><X className="h-4 w-4" /></button>
          </header>
          <p className="mt-2 text-[21px] font-semibold leading-snug"><Decifra texto={fase.titulo} /></p>
          <p role="status" className="mt-1.5 text-[13px]" style={{ color: C.suave }}>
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
            <button type="button" onClick={() => { const id = fase.id; dispensarGeracao(); onCriado(id); }} className="z-foco z-alvo rounded-[8px] px-5 py-2 text-[14px] font-semibold" style={{ background: C.traco, color: "#03120c" }}>Iniciar estudo</button>
          </div>
          {convidar && <Compartilhar estudoId={fase.id} onFechar={() => setConvidar(false)} />}
        </section>
      ) : (
        <section role="dialog" aria-modal="true" aria-label="Novo estudo do grupo" onMouseDown={(e) => e.stopPropagation()}
          className={`${celula} max-w-[480px] rounded-[14px] border p-5`} style={{ borderColor: C.fio, background: C.folha, color: C.tinta, fontFamily: LETRA }}>
          <header className="flex items-start justify-between gap-3">
            <h2 className="text-[17px] font-semibold">O que você quer estudar?</h2>
            <button type="button" onClick={onFechar} aria-label="Fechar" className="z-foco rounded-[6px] p-1" style={{ color: C.apagado }}><X className="h-4 w-4" /></button>
          </header>
          {/* sem exemplo no campo (pedido do dono, dez/2026): o título do cartão já é a pergunta */}
          <textarea
            aria-label="Tema do estudo" value={tema} rows={2} maxLength={200} autoFocus
            onChange={(e) => { setTema(e.target.value); if (fase.tipo === "erro") dispensarGeracao(); }}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); gerar(); } }}
            className="z-foco mt-3 w-full resize-none rounded-[6px] border bg-transparent px-3 py-2 text-[17px] leading-snug outline-none"
            style={{ borderColor: C.fio, color: C.tinta }}
          />
          {fase.tipo === "erro" && <p role="alert" className="mt-2 text-[13px]" style={{ color: C.coral }}>{fase.msg}</p>}
          <div className="mt-4 flex items-center justify-end gap-3">
            <button type="button" onClick={gerar} disabled={limpo.length < 3}
              className="z-acao z-alvo rounded-[8px] px-4 py-1.5 text-[13.5px] font-semibold disabled:opacity-40">
              {fase.tipo === "erro" ? "Tentar de novo" : "Gerar estudo"}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

const VERDE_CLARO = "#e6fff5", VERDE_SUAVE = "rgba(190,255,225,.72)";
/** as cores da sala trocadas pelas da chuva, só dentro do cartão final (o link de convite e a bandeja acompanham) */
const TEMA_DA_CHUVA = { "--z-folha": "#06120e", "--z-traco": "#5effbe", "--z-fio": "rgba(94,255,190,.38)", "--z-tinta": VERDE_CLARO, "--z-suave": VERDE_SUAVE } as React.CSSProperties;
const comMovimento = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** as tiras verticais: o cartão de escrever se desfaz nelas, e o cartão final se fecha a partir delas */
const CSS_CARTAO = `
@property --cm-f{syntax:'<length>';inherits:false;initial-value:14px}
.cm-desfaz,.cm-nasce{-webkit-mask-image:repeating-linear-gradient(90deg,#000 0 var(--cm-f),transparent var(--cm-f) 14px);mask-image:repeating-linear-gradient(90deg,#000 0 var(--cm-f),transparent var(--cm-f) 14px)}
.cm-desfaz{animation:cm-desfaz .75s cubic-bezier(.5,0,.9,.4) forwards}
.cm-nasce{animation:cm-nasce .9s cubic-bezier(.2,.7,.2,1) both}
.cm-surge{animation:cm-surge .9s ease-out .35s both}
@keyframes cm-desfaz{to{--cm-f:0px;transform:translateY(90px) scaleY(1.3);opacity:0;filter:blur(2px)}}
@keyframes cm-nasce{from{--cm-f:0px;transform:translateY(-60px) scaleY(1.25);opacity:.15}to{--cm-f:14px;transform:none;opacity:1}}
@keyframes cm-surge{from{opacity:0}to{opacity:1}}
@media (prefers-reduced-motion:reduce){.cm-desfaz,.cm-nasce,.cm-surge{animation:none}.cm-desfaz{display:none}}
`;

const GLIFOS = "01<>/=+{}[]#%&$*";
/** O texto se DECIFRA: nasce em símbolos e vira as letras certas, da esquerda para a direita. O texto de verdade está
 *  sempre na página (para quem lê com leitor de tela e para a busca); os símbolos são uma camada por cima. */
function Decifra({ texto }: { texto: string }) {
  const [n, setN] = useState(() => (comMovimento() ? 0 : texto.length));
  const [, girar] = useState(0);
  useEffect(() => {
    if (!comMovimento()) { setN(texto.length); return; }
    setN(0);
    const passo = Math.max(1, Math.ceil(texto.length / 26));
    const t = setInterval(() => { girar((x) => x + 1); setN((v) => { if (v >= texto.length) clearInterval(t); return Math.min(texto.length, v + passo); }); }, 38);
    return () => clearInterval(t);
  }, [texto]);
  if (n >= texto.length) return <>{texto}</>;
  const resto = Array.from(texto.slice(n), (ch) => (ch === " " ? " " : GLIFOS[Math.floor(Math.random() * GLIFOS.length)])).join("");
  return (
    <span className="relative inline-block">
      <span style={{ color: "transparent" }}>{texto}</span>
      <span aria-hidden className="absolute inset-0">{texto.slice(0, n)}<span style={{ color: "#5effbe" }}>{resto}</span></span>
    </span>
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
