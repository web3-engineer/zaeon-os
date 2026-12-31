"use client";
/**
 * AS OUTRAS FORMAS DE ESTUDAR A OBRA, dentro do leitor: OUVIR (a voz da casa lê parágrafo por parágrafo, com o que
 * está sendo lido aceso), PODCAST (duas vozes conversam sobre a obra) e VÍDEO (slides narrados com a Zaeon).
 * Tudo usa o que a casa já tem: /api/obras/[id]/texto + /api/ai/voice, /api/obras/[id]/podcast + o Studio, e
 * /api/obras/[id]/video + o PlayerVideoDoc. As cores vêm da skin do leitor (variáveis --t, --p, --l).
 */
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { SERIFA } from "./estilo";

const PlayerVideoDoc = dynamic(() => import("@/components/videodoc/PlayerVideoDoc"), { ssr: false });

type Cores = { tinta: string; suave: string; fraca: string; linha: string; folha: string; citacao: string };
const VOZES = [{ id: "aura-f", nome: "Voz feminina" }, { id: "aura-m", nome: "Voz masculina" }] as const;
const BT = "ob-leitor-bt";
const caixa = { padding: "clamp(22px, 5vw, 64px)", maxWidth: "70ch", margin: "0 auto", minHeight: "56vh" } as const;

export type CapituloDaTela = { titulo: string; de: number; n: number };
const SELECT = (c: Cores) => ({ minHeight: 34, maxWidth: "100%", borderRadius: 10, border: `1px solid ${c.linha}`, background: c.folha, color: c.tinta, padding: "0 8px", fontSize: 13 }) as const;

/** os capítulos da obra, para o podcast e o vídeo escolherem de qual falar (vazio = obra sem divisão ou ainda chegando) */
function useCapitulos(obraId: string, vivo: boolean): CapituloDaTela[] {
  const [caps, setCaps] = useState<CapituloDaTela[]>([]);
  useEffect(() => {
    if (!vivo) return;
    let ativo = true;
    fetch(`/api/obras/${obraId}/texto?de=0`).then((r) => (r.ok ? r.json() : null)).then((d) => { if (ativo && Array.isArray(d?.capitulos)) setCaps(d.capitulos); }).catch(() => null);
    return () => { ativo = false; };
  }, [obraId, vivo]);
  return caps;
}
function EscolherCapitulo({ caps, valor, aoMudar, c }: { caps: CapituloDaTela[]; valor: number | null; aoMudar: (v: number | null) => void; c: Cores }) {
  if (caps.length < 2) return null;
  return (
    <label style={{ display: "grid", gap: 6, margin: "18px 0 0", fontSize: 13, color: c.suave }}>
      Sobre o quê
      <select value={valor === null ? "" : String(valor)} onChange={(e) => aoMudar(e.target.value === "" ? null : Number(e.target.value))} style={SELECT(c)}>
        <option value="">A obra inteira (panorama de todos os capítulos)</option>
        {caps.map((k, i) => <option key={i} value={i}>{k.titulo}</option>)}
      </select>
    </label>
  );
}

// ───────────── OUVIR ─────────────
type Falar = (texto: string, voz: string) => Promise<string>;
const falarNaCasa: Falar = async (texto, voz) => {
  const r = await fetch("/api/ai/voice", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: texto.slice(0, 3900), voice: voz }) });
  if (r.status === 401) throw new Error("Entre na sua conta para ouvir a obra.");
  if (!r.ok) throw new Error("A voz está fora do ar agora. Tente de novo em instantes.");
  const d = await r.json();
  return `data:${d.mime || "audio/wav"};base64,${d.audio_base64}`;
};

export function Ouvir({ obraId, c, tamanho, aoProgresso, exemplo, capitulosDeExemplo, falar = falarNaCasa }: {
  obraId: string; c: Cores; tamanho: number; aoProgresso?: (feito: number) => void;
  /** a prévia sem login passa os parágrafos prontos */
  exemplo?: string[]; capitulosDeExemplo?: CapituloDaTela[]; falar?: Falar;
}) {
  const [caps, setCaps] = useState<CapituloDaTela[]>(capitulosDeExemplo ?? []);
  const [ps, setPs] = useState<string[]>(exemplo ?? []);
  const [total, setTotal] = useState(exemplo?.length ?? 0);
  const [fase, setFase] = useState<"carregando" | "pronto" | "sem_texto" | "erro">(exemplo ? "pronto" : "carregando");
  const [recado, setRecado] = useState("");
  const [i, setI] = useState(0);
  const [tocando, setTocando] = useState(false);
  const [esperando, setEsperando] = useState(false);
  const [voz, setVoz] = useState<string>(VOZES[0].id);
  const audio = useRef<HTMLAudioElement | null>(null);
  const vez = useRef(0);
  const prontos = useRef(new Map<string, Promise<string>>());
  const buscando = useRef(false);

  const buscar = useCallback(async (de: number) => {
    if (exemplo || buscando.current) return;
    buscando.current = true;
    try {
      const r = await fetch(`/api/obras/${obraId}/texto?de=${de}`);
      if (r.status === 404) return setFase("sem_texto");
      if (r.status === 401) { setRecado("Entre na sua conta para ouvir a obra."); return setFase("erro"); }
      if (!r.ok) { setRecado("O texto da obra não respondeu agora. Tente de novo em instantes."); return setFase("erro"); }
      const d = await r.json();
      setTotal(d.total); if (Array.isArray(d.capitulos)) setCaps(d.capitulos); setPs((a) => { const b = a.slice(); for (let k = b.length; k < de; k++) b[k] = ""; d.paragrafos.forEach((t: string, k: number) => { b[de + k] = t; }); return b; }); setFase("pronto");
    } catch { setRecado("Sem conexão. Confira a internet e tente de novo."); setFase("erro"); } finally { buscando.current = false; }
  }, [obraId, exemplo]);
  useEffect(() => { void buscar(0); }, [buscar]);
  // perto do fim do que já veio, busca a próxima leva
  useEffect(() => { if (fase === "pronto" && ps.length < total && i >= ps.length - 8) void buscar(ps.length); }, [i, ps.length, total, fase, buscar]);
  // pular para um capítulo que ainda não chegou: busca a partir dele e começa a ler quando chegar
  const [alvo, setAlvo] = useState<number | null>(null);
  const capAtual = caps.reduce((ach, k, n) => (i >= k.de ? n : ach), 0);

  const som = useCallback((n: number, v: string): Promise<string> => {
    const k = `${v}:${n}`;
    if (!prontos.current.has(k)) { const p = falar(ps[n], v); p.catch(() => prontos.current.delete(k)); prontos.current.set(k, p); }
    return prontos.current.get(k)!;
  }, [ps, falar]);

  const parar = useCallback(() => { vez.current += 1; audio.current?.pause(); audio.current = null; setTocando(false); setEsperando(false); }, []);
  useEffect(() => parar, [parar]);

  const tocar = useCallback(async (n: number, v = voz) => {
    if (n >= total && total) { parar(); return; }
    if (!ps[n]) { parar(); setI(n); setAlvo(n); void buscar(n); return; }
    const minha = ++vez.current;
    audio.current?.pause();
    setI(n); setTocando(true); setEsperando(true); setRecado("");
    aoProgresso?.(total ? (n + 1) / total : 0);
    try {
      const src = await som(n, v);
      if (vez.current !== minha) return;
      if (n + 1 < ps.length) void som(n + 1, v).catch(() => null);   // já vai buscando o próximo
      const a = new Audio(src);
      audio.current = a; setEsperando(false);
      a.onended = () => { if (vez.current === minha) void tocar(n + 1, v); };
      await a.play();
    } catch (e) {
      if (vez.current !== minha) return;
      setRecado(e instanceof Error && e.message ? e.message : "A voz está fora do ar agora."); setTocando(false); setEsperando(false);
    }
  }, [ps.length, total, voz, som, parar, aoProgresso]);

  useEffect(() => { if (alvo !== null && ps[alvo]) { const n = alvo; setAlvo(null); void tocar(n); } }, [alvo, ps, tocar]);
  // o parágrafo que está sendo lido fica à vista
  useEffect(() => { if (tocando) document.getElementById(`ob-p-${i}`)?.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }, [i, tocando]);

  if (fase === "carregando") return <div style={caixa} role="status"><p style={{ margin: 0, color: c.suave, fontSize: 14.5 }}>Buscando o texto da obra…</p></div>;
  if (fase === "sem_texto") return <div style={caixa}><p style={{ margin: 0, color: c.suave, fontSize: 14.5, lineHeight: 1.55 }}>Esta obra não tem um texto livre que dê para ler em voz alta. O podcast e o vídeo precisam do mesmo texto; os trechos em que você se apoia continuam em Ler.</p></div>;
  if (fase === "erro") return <div style={caixa} role="alert"><p style={{ margin: 0, color: c.suave, fontSize: 14.5 }}>{recado}</p><p style={{ margin: "14px 0 0" }}><button type="button" className={BT} onClick={() => { setFase("carregando"); void buscar(0); }}>Tentar de novo</button></p></div>;

  return (
    <div style={{ ...caixa, paddingTop: 0 }}>
      <div style={{ position: "sticky", top: 0, zIndex: 1, display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, padding: "14px 0", background: "var(--p)", borderBottom: `1px solid ${c.linha}` }}>
        <button type="button" className={BT} aria-pressed={tocando} onClick={() => (tocando ? parar() : void tocar(i))} style={{ minWidth: 96, fontWeight: 600 }}>{tocando ? "Pausar" : i > 0 ? "Continuar" : "Ouvir"}</button>
        <button type="button" className={BT} onClick={() => void tocar(Math.max(0, i - 1))} disabled={i === 0} aria-label="Parágrafo anterior">Anterior</button>
        <button type="button" className={BT} onClick={() => void tocar(i + 1)} disabled={i >= total - 1} aria-label="Próximo parágrafo">Próximo</button>
        <label style={{ fontSize: 13, color: c.suave, display: "inline-flex", alignItems: "center", gap: 6 }}>
          Voz
          <select value={voz} onChange={(e) => { setVoz(e.target.value); if (tocando) void tocar(i, e.target.value); }} style={SELECT(c)}>
            {VOZES.map((v) => <option key={v.id} value={v.id}>{v.nome}</option>)}
          </select>
        </label>
        {caps.length > 1 ? (
          <label style={{ fontSize: 13, color: c.suave, display: "inline-flex", alignItems: "center", gap: 6, minWidth: 0 }}>
            Capítulo
            <select value={capAtual} onChange={(e) => void tocar(caps[Number(e.target.value)].de)} style={{ ...SELECT(c), maxWidth: 220 }}>
              {caps.map((k, n) => <option key={n} value={n}>{k.titulo}</option>)}
            </select>
          </label>
        ) : null}
        <span role="status" style={{ fontSize: 12.5, color: c.fraca, marginLeft: "auto", fontVariantNumeric: "tabular-nums" }}>{alvo !== null ? "Buscando o capítulo…" : esperando ? "Preparando a voz…" : `${Math.min(i + 1, total)} de ${total}`}</span>
      </div>
      {recado ? <p role="alert" style={{ margin: "14px 0 0", fontSize: 13.5, color: c.suave }}>{recado}</p> : null}
      <ol style={{ listStyle: "none", margin: "22px 0 0", padding: 0, display: "grid", gap: "0.9em", fontFamily: SERIFA, fontSize: tamanho * 1.08, lineHeight: 1.7 }}>
        {ps.map((p, n) => !p ? null : (
          <li key={n} id={`ob-p-${n}`}>
            {caps.length > 1 && caps.some((k) => k.de === n) ? <h3 style={{ margin: n ? "1.4em 0 0.5em" : "0 0 0.5em", fontFamily: SERIFA, fontSize: "1.25em", fontWeight: 500, color: c.tinta }}>{caps.find((k) => k.de === n)!.titulo}</h3> : null}
            <button type="button" onClick={() => void tocar(n)} aria-label={`Ouvir a partir do parágrafo ${n + 1}`} aria-current={n === i && tocando ? "true" : undefined}
              className="ob-fala" data-lendo={n === i && tocando} style={{ color: n < i ? c.suave : c.citacao }}>{p}</button>
          </li>
        ))}
      </ol>
      {ps.length < total ? <p style={{ margin: "20px 0 0", fontSize: 12.5, color: c.fraca }}>O resto do texto chega conforme a leitura avança.</p> : null}
    </div>
  );
}

// ───────────── PODCAST ─────────────
export function PodcastDaObra({ obraId, c, vivo }: { obraId: string; c: Cores; vivo: boolean }) {
  const [e, setE] = useState<{ fase: "parado" | "gerando" | "pronto" | "erro"; id?: string; recado?: string }>({ fase: "parado" });
  const caps = useCapitulos(obraId, vivo);
  const [cap, setCap] = useState<number | null>(null);
  const pedir = useCallback(async (deNovo = false) => {
    if (!vivo) return setE({ fase: "erro", recado: "Nesta prévia o podcast não é gerado. Com a sua conta, ele nasce aqui." });
    setE({ fase: "gerando" });
    try {
      const r = await fetch(`/api/obras/${obraId}/podcast`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...(deNovo ? { de_novo: true } : {}), ...(cap === null ? {} : { capitulo: cap }) }) });
      if (r.status === 401) return setE({ fase: "erro", recado: "Entre na sua conta para criar o podcast." });
      if (!r.ok) return setE({ fase: "erro", recado: "O podcast não pôde começar agora. Tente de novo em instantes." });
      const d = await r.json();
      setE({ fase: d.status === "done" ? "pronto" : "gerando", id: d.id });
    } catch { setE({ fase: "erro", recado: "Sem conexão. Confira a internet e tente de novo." }); }
  }, [obraId, vivo, cap]);
  // acompanha a geração (ela continua no servidor mesmo que a pessoa saia desta tela)
  useEffect(() => {
    if (e.fase !== "gerando" || !e.id) return;
    const t = setInterval(async () => {
      const r = await fetch(`/api/studio/${e.id}`).catch(() => null);
      if (!r?.ok) return;
      const d = await r.json();
      if (d.status === "done") setE({ fase: "pronto", id: e.id });
      else if (d.status === "error") setE({ fase: "erro", id: e.id, recado: d.error === "sem_texto" ? "Esta obra não tem um texto livre de onde tirar o podcast." : "O podcast não ficou pronto. Tente criar de novo." });
    }, 4000);
    return () => clearInterval(t);
  }, [e.fase, e.id]);

  return (
    <div style={caixa}>
      <h2 style={{ margin: 0, fontFamily: SERIFA, fontSize: 24, fontWeight: 500 }}>Podcast sobre a obra</h2>
      <p style={{ margin: "8px 0 0", fontSize: 14.5, lineHeight: 1.55, color: c.suave }}>Duas vozes da Zaeon conversam sobre o que a obra diz, a partir do texto dela.</p>
      <EscolherCapitulo caps={caps} valor={cap} aoMudar={(v) => { setCap(v); setE({ fase: "parado" }); }} c={c} />
      {e.fase === "parado" ? <p style={{ margin: "20px 0 0" }}><button type="button" className={BT} onClick={() => void pedir()} style={{ fontWeight: 600 }}>{cap === null ? "Criar o podcast" : "Criar o podcast deste capítulo"}</button></p> : null}
      {e.fase === "gerando" ? <p role="status" style={{ margin: "20px 0 0", fontSize: 14, color: c.suave }}>Escrevendo o roteiro e gravando as vozes. Leva alguns minutos; pode sair desta tela, ele continua.</p> : null}
      {e.fase === "pronto" && e.id ? (
        <>
          {/* eslint-disable-next-line jsx-a11y/media-has-caption -- áudio gerado na hora; o roteiro não vem com legenda */}
          <audio controls preload="metadata" src={`/api/studio/${e.id}/file`} style={{ display: "block", width: "100%", margin: "22px 0 0" }} />
          <p style={{ margin: "12px 0 0" }}><button type="button" onClick={() => void pedir(true)} style={{ background: "none", border: 0, padding: 0, color: c.fraca, fontSize: 12.5, cursor: "pointer", textDecoration: "underline", textUnderlineOffset: 3 }}>Criar outro</button></p>
        </>
      ) : null}
      {e.fase === "erro" ? <><p role="alert" style={{ margin: "20px 0 0", fontSize: 14, color: c.suave }}>{e.recado}</p>{vivo ? <p style={{ margin: "12px 0 0" }}><button type="button" className={BT} onClick={() => void pedir(true)}>Tentar de novo</button></p> : null}</> : null}
    </div>
  );
}

// ───────────── VÍDEO ─────────────
const MOTIVO_VIDEO: Record<string, string> = {
  sem_fonte: "Esta obra não tem um texto livre (PDF ou DOI) de onde tirar o vídeo.",
  limite_do_dia: "Você já criou os vídeos de hoje. Amanhã dá para criar mais.",
  desligado: "O vídeo de documentos está desligado neste servidor.",
};
export function VideoDaObra({ obraId, c, vivo }: { obraId: string; c: Cores; vivo: boolean }) {
  const [e, setE] = useState<{ fase: "parado" | "pedindo" | "pronto" | "erro"; videoId?: string; recado?: string }>({ fase: "parado" });
  const [aberto, setAberto] = useState(false);
  const caps = useCapitulos(obraId, vivo);
  const [cap, setCap] = useState<number | null>(null);
  const pedir = useCallback(async () => {
    if (!vivo) return setE({ fase: "erro", recado: "Nesta prévia o vídeo não é gerado. Com a sua conta, ele nasce aqui." });
    setE({ fase: "pedindo" });
    try {
      const r = await fetch(`/api/obras/${obraId}/video`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cap === null ? {} : { capitulo: cap }) });
      if (r.status === 401) return setE({ fase: "erro", recado: "Entre na sua conta para criar o vídeo." });
      const d = await r.json().catch(() => ({}));
      if (d.videoId) { setE({ fase: "pronto", videoId: d.videoId }); setAberto(true); return; }
      setE({ fase: "erro", recado: MOTIVO_VIDEO[d.motivo] ?? "O vídeo não pôde começar agora. Tente de novo em instantes." });
    } catch { setE({ fase: "erro", recado: "Sem conexão. Confira a internet e tente de novo." }); }
  }, [obraId, vivo, cap]);
  return (
    <div style={caixa}>
      <h2 style={{ margin: 0, fontFamily: SERIFA, fontSize: 24, fontWeight: 500 }}>Vídeo sobre a obra</h2>
      <p style={{ margin: "8px 0 0", fontSize: 14.5, lineHeight: 1.55, color: c.suave }}>A Zaeon apresenta a obra em slides narrados, com cada afirmação conferida no texto.</p>
      <EscolherCapitulo caps={caps} valor={cap} aoMudar={(v) => { setCap(v); setE({ fase: "parado" }); }} c={c} />
      {e.fase === "erro" ? <p role="alert" style={{ margin: "20px 0 0", fontSize: 14, color: c.suave }}>{e.recado}</p> : null}
      <p style={{ margin: "20px 0 0" }}>
        {e.fase === "pronto" ? <button type="button" className={BT} onClick={() => setAberto(true)} style={{ fontWeight: 600 }}>Assistir</button>
          : <button type="button" className={BT} onClick={() => void pedir()} disabled={e.fase === "pedindo"} style={{ fontWeight: 600 }}>{e.fase === "pedindo" ? "Preparando…" : cap === null ? "Criar o vídeo" : "Criar o vídeo deste capítulo"}</button>}
      </p>
      {aberto && e.videoId ? <PlayerVideoDoc videoId={e.videoId} tela onFechar={() => setAberto(false)} /> : null}
    </div>
  );
}
