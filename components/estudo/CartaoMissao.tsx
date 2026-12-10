"use client";
/**
 * CartaoMissao — o "Novo estudo" do grupo com o gerador ligado (fatia 2; desenho §2): a pessoa digita o TEMA, o chip do
 * domínio se marca sozinho (até ela escolher à mão), vê as 4 fases que o estudo vai ter e pede "Gerar estudo ▸".
 * Gerando: as fases acendem uma a uma. Pronto: o título, "Compartilhar" pra chamar o grupo e "Abrir estudo ▸".
 */
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { adaptadorDe } from "@/lib/estudo/gerador/adaptadores";
import { dominioPorPalavras } from "@/lib/estudo/gerador/palavras";
import { DOMINIOS, FASES, type Dominio } from "@/lib/estudo/gerador/tipos";
import type { Sugestao } from "@/lib/estudo/gerador/sugestoes";
import { EngrenagemCircuito } from "./EngrenagemCircuito";
import Compartilhar from "./Compartilhar";
import { C, CSS, LETRA } from "./estilo";

/** espera de digitação antes de adivinhar o domínio */
export const ESPERA_DOMINIO_MS = 400;
/** de quanto em quanto tempo uma fase acende enquanto o modelo traça o estudo */
const PASSO_FASE_MS = 2_500;

type Fase = { tipo: "tema" } | { tipo: "gerando" } | { tipo: "pronto"; id: string; titulo: string } | { tipo: "erro"; msg: string };

export default function CartaoMissao({ onCriado, onFechar }: { onCriado: (id: string) => void; onFechar: () => void }) {
  const [tema, setTema] = useState("");
  const [dominio, setDominio] = useState<Dominio>("geral");
  const [aMao, setAMao] = useState(false);
  const [fase, setFase] = useState<Fase>({ tipo: "tema" });
  const [acesas, setAcesas] = useState(0);
  const [sugestoes, setSugestoes] = useState<Sugestao[]>([]);
  const [convidar, setConvidar] = useState(false);
  const enviando = useRef(false);
  const limpo = tema.trim();

  // o chip acompanha o que a pessoa digita (até ela escolher um à mão)
  useEffect(() => {
    if (aMao) return;
    const t = setTimeout(() => setDominio(dominioPorPalavras(limpo)), ESPERA_DOMINIO_MS);
    return () => clearTimeout(t);
  }, [limpo, aMao]);

  useEffect(() => {
    let vivo = true;
    fetch("/api/estudo/sugestoes", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { sugestoes?: Sugestao[] } | null) => { if (vivo && Array.isArray(d?.sugestoes)) setSugestoes(d!.sugestoes.slice(0, 5)); })
      .catch(() => undefined);
    return () => { vivo = false; };
  }, []);

  // gerando: as fases acendem uma a uma (a última fica esperando a resposta)
  useEffect(() => {
    if (fase.tipo !== "gerando") return;
    setAcesas(1);
    const t = setInterval(() => setAcesas((n) => Math.min(n + 1, FASES.length)), PASSO_FASE_MS);
    return () => clearInterval(t);
  }, [fase.tipo]);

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
      // o chip é só um palpite pelas palavras: sem escolha à mão, o servidor detecta o domínio com o modelo
      const r = await fetch("/api/estudo/gerar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(aMao ? { tema: limpo, dominio } : { tema: limpo }) });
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
  const ad = adaptadorDe(dominio);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4" style={{ background: "rgba(5,15,30,.6)" }} onMouseDown={() => { if (!gerando) onFechar(); }}>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <section role="dialog" aria-modal="true" aria-label="Novo estudo do grupo" onMouseDown={(e) => e.stopPropagation()}
        className="z-papel w-full max-w-[560px] rounded-[10px] border p-5" style={{ borderColor: C.fio, background: C.folha, color: C.tinta, fontFamily: LETRA }}>
        <header className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10.5px] uppercase tracking-[.18em]" style={{ color: C.apagado }}>Cartão de missão</p>
            <h2 className="mt-0.5 text-[17px] font-semibold">{fase.tipo === "pronto" ? "O estudo está traçado" : "O que o grupo vai estudar?"}</h2>
          </div>
          {!gerando && <button type="button" onClick={onFechar} aria-label="Fechar" className="z-foco rounded-[3px] p-1" style={{ color: C.apagado }}><X className="h-4 w-4" /></button>}
        </header>

        {fase.tipo === "pronto" ? (
          <div className="mt-4">
            <p className="text-[19px] font-semibold leading-snug">{fase.titulo}</p>
            <p className="mt-1 text-[13px]" style={{ color: C.suave }}>As 4 fases e o projeto final estão no mapa. As lições vão sendo escritas enquanto vocês começam.</p>
            <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
              <button type="button" onClick={() => setConvidar(true)} className="z-foco rounded-[4px] border px-3 py-1.5 text-[13.5px]" style={{ borderColor: C.fio, color: C.traco }}>Chamar o grupo</button>
              <button type="button" onClick={() => onCriado(fase.id)} className="z-foco rounded-[4px] px-4 py-1.5 text-[13.5px] font-semibold" style={{ background: C.ambar, color: C.sobre }}>Abrir estudo ▸</button>
            </div>
            {convidar && <Compartilhar estudoId={fase.id} onFechar={() => setConvidar(false)} />}
          </div>
        ) : (
          <>
            <textarea
              aria-label="Tema do estudo" value={tema} disabled={gerando} rows={2} maxLength={200} autoFocus
              onChange={(e) => setTema(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void gerar(); } }}
              placeholder="Ex.: Estação meteorológica com ESP32"
              className="z-foco mt-4 w-full resize-none rounded-[6px] border bg-transparent px-3 py-2 text-[18px] leading-snug outline-none"
              style={{ borderColor: C.fio, color: C.tinta }}
            />

            <div role="radiogroup" aria-label="Tipo de estudo" className="mt-3 flex flex-wrap gap-1.5">
              {DOMINIOS.map((d) => {
                const sel = d === dominio;
                return (
                  <button key={d} type="button" role="radio" aria-checked={sel} disabled={gerando}
                    onClick={() => { setDominio(d); setAMao(true); }}
                    className="z-foco rounded-full border px-3 py-0.5 text-[12.5px]"
                    style={{ borderColor: sel ? C.ambar : C.fio, color: sel ? C.ambarTexto : C.suave, background: sel ? "rgba(255,211,107,.08)" : "transparent" }}>
                    {adaptadorDe(d).rotulo}
                  </button>
                );
              })}
            </div>

            <ol aria-label="As fases do estudo" className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {FASES.map((f, i) => {
                const acesa = gerando && i < acesas;
                return (
                  <li key={f} className="flex items-center gap-2 rounded-[6px] border px-2 py-1.5 text-[12px]" style={{ borderColor: acesa ? C.ambar : C.linha, color: acesa ? C.tinta : C.apagado }}>
                    <EngrenagemCircuito estado={acesa ? (i === acesas - 1 ? "agora" : "feita") : "depois"} tipo="modulo" sentido={i % 2 ? -1 : 1} />
                    <span className="leading-tight">{f}</span>
                  </li>
                );
              })}
            </ol>
            {!gerando && <p className="mt-2 text-[12px]" style={{ color: C.apagado }}>{ad.rotulo}: o projeto final vale com {NOME_PROVA[ad.provaFinal] ?? "a prova final"}.</p>}

            {fase.tipo === "erro" && (
              <p role="alert" className="mt-3 text-[13px]" style={{ color: C.coral }}>{fase.msg}</p>
            )}

            <div className="mt-4 flex items-center justify-between gap-3">
              <span role="status" className="text-[13px]" style={{ color: C.suave }}>{gerando ? "Traçando o estudo…" : ""}</span>
              <button type="button" onClick={() => void gerar()} disabled={gerando || limpo.length < 3}
                className="z-foco rounded-[4px] px-4 py-1.5 text-[13.5px] font-semibold disabled:opacity-40"
                style={{ background: C.ambar, color: C.sobre }}>
                {fase.tipo === "erro" ? "Tentar de novo" : "Gerar estudo ▸"}
              </button>
            </div>

            {!gerando && sugestoes.length > 0 && (
              <div className="mt-5 border-t pt-3" style={{ borderColor: C.linha }}>
                <p className="text-[11px] uppercase tracking-[.16em]" style={{ color: C.apagado }}>Sugestões</p>
                <ul className="mt-1.5 space-y-1">
                  {sugestoes.map((s) => (
                    <li key={s.tema}>
                      <button type="button" onClick={() => { setTema(s.tema); if (fase.tipo === "erro") setFase({ tipo: "tema" }); }}
                        className="z-foco w-full rounded-[4px] px-2 py-1 text-left text-[13.5px] hover:bg-white/5">
                        <span>{s.tema}</span> <span className="text-[12px]" style={{ color: C.apagado }}>· {s.porque}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}

const NOME_PROVA: Record<string, string> = {
  commit: "commits no repositório", link: "o link no ar", foto_video: "foto ou vídeo", log: "o log do teste de bancada",
  quiz: "o quiz do grupo", caso: "o caso clínico aprovado", fonte: "fontes verificadas", post_forum: "o post no fórum", texto: "o relatório",
};
