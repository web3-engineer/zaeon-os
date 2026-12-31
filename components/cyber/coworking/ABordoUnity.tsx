"use client";
/**
 * ABordoUnity — a VIDA A BORDO por cima da nave em Unity (fatia "bordo"): a sala com convite (até quatro), o bate-papo, os
 * estudos e o tablet, a conversa com a Zaeon e a voz por proximidade. Tudo é o que o site já tem; aqui ele só conversa com o
 * jogo (lib/cyber/coworking/bordoUnity). Se a sala não abrir, a nave continua: a pessoa fica sozinha e um aviso diz por quê.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type RefObject } from "react";
import { useResolverSala } from "@/components/lounge/useResolverSala";
import { useSala3D } from "@/components/lounge/useSala3D";
import DesafiosDaNave from "@/components/cyber/DesafiosDaNave";
import TabletLab from "@/components/cyber/TabletLab";
import { avisoRealtime } from "@/lib/lounge3d/realtimeEstado";
import { LOUNGE_ROTA } from "@/lib/ui/loungeHub";
import { pedirTexto, tr } from "@/lib/ui/avisos";
import { fatiaLigada } from "@/lib/cyber/coworking/flags";
import { servicoHttp } from "@/lib/cyber/coworking/estudosNave";
import type { AcaoZaeon, LugarDaNave } from "@/lib/cyber/coworking/zaeonGuia";
import { corpoFeminino, genteABordo, lerRecadoDaNave, poseDaNave, trajeDe, vizinhosNaNave, volumeDaVoz, type Colega, type LugarNave, type PoseNave, type QuemE, type RecadoPraNave } from "@/lib/cyber/coworking/bordoUnity";
import TelaEstudos from "./TelaEstudos";
import VozProximidade, { type MotorDaVoz } from "./VozProximidade";

type Painel = "conversa" | "estudos" | "zaeon" | "copa" | "tablet" | null;
const TECLA_MUDO = "m";
const ERROS: Record<string, string> = { login: "Entre na sua conta para ver os outros a bordo.", cheia: "Esta nave já tem quatro pessoas. Você está em uma só sua." };

export default function ABordoUnity({ quadro, pronto, estudar, botao }: {
  quadro: RefObject<HTMLIFrameElement | null>;
  /** o jogo já ouve */ pronto: boolean;
  /** cresce cada vez que o jogo (ou o botão da página) pede os estudos */ estudar: number;
  botao: string;
}) {
  const { salaId, erro, tentarDeNovo } = useResolverSala(true, "Minha sala de estudos", false, true);
  const sala = useSala3D(salaId);
  const eu = sala.eu, euId = eu?.id ?? null;
  const [painel, setPainel] = useState<Painel>(null), [tema, setTema] = useState(""), [texto, setTexto] = useState(""), [copiado, setCopiado] = useState(false), [aviso, setAviso] = useState<string | null>(null);
  const [pedidoEstudo, setPedidoEstudo] = useState<{ id: string; n: number } | null>(null);
  const [gente, setGente] = useState<{ id: string; nome: string }[]>([]);

  const mandar = useCallback((r: RecadoPraNave) => { quadro.current?.contentWindow?.postMessage(JSON.stringify(r), location.origin); }, [quadro]);
  const avisar = useCallback((m: string) => { setAviso(m); setTimeout(() => setAviso((a) => (a === m ? null : a)), 4000); }, []);

  // quem sou eu e quem está a bordo
  const membros = useMemo(() => new Map<string, QuemE>(sala.membros.map((m) => [m.id, m])), [sala.membros]);
  const aBordo = useRef<Colega[]>([]), minhaPose = useRef<PoseNave | null>(null), lugar = useRef<LugarNave | null>("nave");
  useEffect(() => { if (pronto && eu) mandar({ tipo: "eu", id: eu.id, nome: eu.name.slice(0, 24), cor: trajeDe(eu), ela: corpoFeminino(eu) }); }, [pronto, eu, mandar]);
  const { remotos, enviarPos, recarregar, online } = sala;
  useEffect(() => {
    if (!pronto || !euId) return;
    let antes = "", ids: string | null = null, onde = lugar.current;
    const nomes = new Map<string, string>();
    const passo = () => {
      if (lugar.current !== onde) { onde = lugar.current; antes = ""; ids = null; }   // mudou de lugar: quem está lá não "entrou" agora
      const g = genteABordo(remotos.current.values(), membros, euId, onde); aBordo.current = g;
      const j = JSON.stringify(g); if (j !== antes) { antes = j; mandar({ tipo: "gente", gente: g }); }
      const k = g.map((x) => x.id + x.nome).join(); if (k === ids) return;
      const primeira = ids === null; ids = k;
      if (!primeira) { for (const x of g) if (!nomes.has(x.id)) mandar({ tipo: "aviso", texto: `${x.nome} entrou na nave` }); for (const [id, n] of nomes) if (!g.some((x) => x.id === id)) mandar({ tipo: "aviso", texto: `${n} saiu da nave` }); }
      nomes.clear(); g.forEach((x) => nomes.set(x.id, x.nome)); setGente(g.map(({ id, nome }) => ({ id, nome })));
    };
    passo(); const t = setInterval(passo, 66);
    return () => clearInterval(t);
  }, [pronto, euId, membros, mandar, remotos]);
  // alguém entrou depois de eu carregar: busca a sala de novo, uma vez por pessoa (nome, corpo e traje)
  const buscados = useRef(new Set<string>());
  useEffect(() => {
    const novos = online.filter((o) => !membros.has(o.id) && !buscados.current.has(o.id)); if (!novos.length) return;
    novos.forEach((o) => buscados.current.add(o.id)); void recarregar();
  }, [online, membros, recarregar]);

  // o que o jogo conta, e as teclas dele que são da página (o iframe é da mesma origem)
  const abrir = useCallback((p: Painel) => { setTema(""); setPainel(p); }, []);
  useEffect(() => {
    const ouvir = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.source !== quadro.current?.contentWindow) return;
      const r = lerRecadoDaNave(e.data); if (!r) return;
      if (r.evento === "pose") { if (lugar.current) { minhaPose.current = r; enviarPos(poseDaNave(r, lugar.current)); } }
      else if (r.evento === "lugar") { lugar.current = r.lugar; if (!r.lugar) enviarPos({ x: 0, z: 0, facing: 0, moving: false, sit: false }); }   // em viagem: some da nave dos outros
      else abrir(r.o);
    };
    addEventListener("message", ouvir); return () => removeEventListener("message", ouvir);
  }, [quadro, enviarPos, abrir]);
  useEffect(() => { if (estudar > 0) abrir("estudos"); }, [estudar, abrir]);
  useEffect(() => {
    const w = pronto ? quadro.current?.contentWindow : null; if (!w) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "Enter") { e.preventDefault(); abrir("conversa"); }
      else if (e.key.toLowerCase() === TECLA_MUDO) window.dispatchEvent(new KeyboardEvent("keydown", { key: TECLA_MUDO }));
    };
    try { w.addEventListener("keydown", tecla); } catch { return; }
    return () => { try { w.removeEventListener("keydown", tecla); } catch { /* o jogo já saiu */ } };
  }, [pronto, quadro, abrir]);

  // com um painel aberto o jogo espera; fechou, o teclado volta pra ele
  const estavaAberto = useRef(false);
  useEffect(() => {
    if (!pronto) return;
    mandar({ tipo: "presa", sim: painel !== null });
    if (painel === null && estavaAberto.current) quadro.current?.focus();
    estavaAberto.current = painel !== null;
  }, [painel, pronto, mandar, quadro]);
  const fechar = useCallback(() => setPainel(null), []);

  // o bate-papo: cada fala nova vira um balão em cima de quem falou
  const vistas = useRef(new Set<string>()), fim = useRef<HTMLDivElement>(null);
  useEffect(() => {
    for (const m of sala.chat) if (!vistas.current.has(m.id)) { vistas.current.add(m.id); if (pronto) mandar({ tipo: "fala", id: m.userId, texto: m.texto.slice(0, 240) }); }
    fim.current?.scrollIntoView({ block: "end" });
  }, [sala.chat, pronto, mandar, painel]);
  const enviar = (e: FormEvent) => {
    e.preventDefault(); const t = texto.trim(); if (!t) return;
    setTexto(""); void Promise.resolve(sala.enviarChat(t)).catch(() => avisar("A mensagem não foi enviada."));
    if (!matchMedia("(pointer: coarse)").matches) fechar();
  };

  // os estudos: o quadro da copa relê ao entrar e ao fechar um painel
  const servico = useMemo(() => servicoHttp(undefined, euId), [euId]);
  const lendoEstudos = painel === "estudos" || painel === "tablet";
  useEffect(() => {
    if (!pronto || !euId || lendoEstudos) return;
    let vivo = true;
    void servico.listar().then((r) => { if (vivo && r.ok) mandar({ tipo: "estudos", estudos: r.valor.filter((e) => e.licoes > 0).slice(0, 3).map((e) => ({ titulo: e.titulo.slice(0, 40), pct: e.pct })) }); });
    return () => { vivo = false; };
  }, [pronto, euId, servico, lendoEstudos, mandar]);
  const abrirEstudo = useCallback((id: string) => { setPedidoEstudo((a) => ({ id, n: (a?.n ?? 0) + 1 })); setPainel("tablet"); }, []);
  const guia = useMemo(() => (!fatiaLigada("zaeon") ? undefined : {
    lugares: ["estudos"] as readonly LugarDaNave[],
    humor: (h: "parada" | "pensando" | "falando") => mandar({ tipo: "humor", texto: h }),
    agir: (a: AcaoZaeon) => { if (a.tipo === "abrir-estudo") abrirEstudo(a.estudoId); else { setTema(a.tipo === "criar-estudo" ? a.tema : ""); setPainel("estudos"); } },
  }), [mandar, abrirEstudo]);

  const motor = useVozNaNave(aBordo, minhaPose, lugar);
  const token = sala.sala?.token ?? null;
  const convidar = async () => {
    if (!token) return;
    const url = `${location.origin}${LOUNGE_ROTA}?sala=${token}`;
    try { await navigator.clipboard.writeText(url); setCopiado(true); setTimeout(() => setCopiado(false), 2200); }
    catch { await pedirTexto({ titulo: tr("avisos.copieConvite", "Copie o link de convite"), valor: url, botao: tr("avisos.ok", "OK") }); }
  };

  const falhou = erro ?? (["erro", "off", "cheia"].includes(sala.estado) ? sala.estado : null);
  const recado = aviso ?? (falhou ? ERROS[falhou] ?? "Não deu para abrir a sala. Você está sozinho a bordo." : avisoRealtime(sala.realtime, sala.motivoRealtime));
  return (
    <>
      <div className={`absolute left-[max(0.75rem,env(safe-area-inset-left))] top-3 flex max-w-[calc(100%-9rem)] flex-wrap gap-2 ${painel ? "invisible" : ""}`}>
        <button type="button" onClick={() => abrir("conversa")} className={botao}>Conversa</button>
        <button type="button" onClick={() => abrir("estudos")} className={botao}>Estudar</button>
        {token && <button type="button" onClick={() => void convidar()} className={botao}>{copiado ? "Link copiado" : "Convidar"}</button>}
        {fatiaLigada("voz") && sala.canalVoz && euId && <VozProximidade euId={euId} canal={sala.canalVoz} motor={motor} avisar={avisar} tecla={TECLA_MUDO} />}
      </div>
      {recado && !painel && (
        <p role="status" className="absolute inset-x-4 top-[4.5rem] mx-auto w-fit max-w-[min(28rem,90vw)] rounded-lg bg-black/75 px-4 py-2 text-center text-sm text-white">
          {recado}{falhou && falhou !== "login" && falhou !== "cheia" && <>{" "}<button type="button" onClick={tentarDeNovo} className="underline">Tentar de novo</button></>}
        </p>
      )}
      {(painel === "conversa" || painel === "copa") && (
        <section role="dialog" aria-label={painel === "conversa" ? "Conversa" : "A bordo"} onKeyDown={(e) => { if (e.key === "Escape") fechar(); }}
          className="absolute inset-y-0 right-0 flex w-[min(24rem,100vw)] flex-col gap-3 border-l border-cyan-300/30 bg-[#04111a]/95 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-white">
          <header className="flex items-center justify-between"><h2 className="text-lg font-semibold">{painel === "conversa" ? "Conversa" : "A bordo"}</h2><button type="button" onClick={fechar} className={botao}>Fechar</button></header>
          {painel === "copa" ? (
            <>
              <ul className="space-y-2 text-base"><li>{eu?.name ?? "Você"} <span className="text-white/60">(você)</span></li>{gente.map((g) => <li key={g.id}>{g.nome}</li>)}</ul>
              {token && <button type="button" onClick={() => void convidar()} className={`${botao} justify-center`}>{copiado ? "Link copiado" : "Copiar o link de convite"}</button>}
              <p className="text-sm text-white/65">Cabem até quatro pessoas nesta nave.</p>
            </>
          ) : (
            <>
              <div aria-live="polite" className="min-h-0 flex-1 space-y-2 overflow-y-auto text-base">
                {sala.chat.length === 0 && <p className="text-white/65">Ninguém falou ainda.</p>}
                {sala.chat.slice(-60).map((m) => <p key={m.id} className="break-words"><b style={{ color: m.color }}>{m.name}:</b> {m.texto}</p>)}
                <div ref={fim} />
              </div>
              <form onSubmit={enviar} className="flex gap-2">
                <input autoFocus value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={240} aria-label="Mensagem" placeholder="Escreva para a nave" autoComplete="off" className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-white/20 bg-black/40 px-3 text-base text-white placeholder:text-white/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-400" />
                <button type="submit" disabled={!texto.trim() || !salaId} className={`${botao} disabled:opacity-50`}>Enviar</button>
              </form>
            </>
          )}
        </section>
      )}
      {painel === "estudos" && <TelaEstudos key={tema} temaInicial={tema} servico={servico} onde="Estação de estudos" abrir={abrirEstudo} fechar={() => setPainel((p) => (p === "estudos" ? null : p))} />}
      {painel === "zaeon" && euId && <DesafiosDaNave userId={euId} guia={guia} fechar={() => setPainel((p) => (p === "zaeon" ? null : p))} />}
      <TabletLab aberto={painel === "tablet"} pedidoEstudo={pedidoEstudo} onFechar={() => setPainel((p) => (p === "tablet" ? null : p))} />
    </>
  );
}

/** a voz de cada um: o volume cai com a distância na nave e o som vem do lado certo */
function useVozNaNave(aBordo: RefObject<Colega[]>, eu: RefObject<PoseNave | null>, lugar: RefObject<LugarNave | null>) {
  const motor = useRef<MotorDaVoz | null>(null);
  useEffect(() => {
    type Som = { fonte: MediaStreamAudioSourceNode; ganho: GainNode; lado: StereoPannerNode; mudo: HTMLAudioElement };
    let ctx: AudioContext | null = null; const sons = new Map<string, Som>();
    const tirar = (id: string) => { const s = sons.get(id); if (!s) return; sons.delete(id); s.fonte.disconnect(); s.ganho.disconnect(); s.lado.disconnect(); s.mudo.srcObject = null; };
    const vizinhos = () => vizinhosNaNave(eu.current, aBordo.current ?? [], lugar.current ?? "nave");
    motor.current = {
      vizinhosDeVoz: vizinhos,
      vozDe(id, stream) {
        tirar(id); if (!stream) return;
        ctx ??= new AudioContext(); void ctx.resume().catch(() => {});
        const mudo = new Audio(); mudo.srcObject = stream; mudo.muted = true; void mudo.play().catch(() => {});   // (o Chrome só entrega o som remoto ao WebAudio com um elemento tocando)
        const fonte = ctx.createMediaStreamSource(stream), ganho = ctx.createGain(), lado = ctx.createStereoPanner(); ganho.gain.value = 0;
        fonte.connect(ganho).connect(lado).connect(ctx.destination); sons.set(id, { fonte, ganho, lado, mudo });
      },
    };
    const t = setInterval(() => {
      if (!ctx || !sons.size) return; if (ctx.state === "suspended") void ctx.resume().catch(() => {});
      const v = vizinhos(), rumo = ((eu.current?.r ?? 0) * Math.PI) / 180;
      for (const [id, s] of sons) {
        const o = v.outros.find((x) => x.id === id), dx = (o?.x ?? 0) - v.eu.x, dz = (o?.z ?? 0) - v.eu.z;
        s.ganho.gain.setTargetAtTime(o ? volumeDaVoz(o.d) : 0, ctx.currentTime, 0.08);
        s.lado.pan.setTargetAtTime(o && o.d > 0.5 ? ((dx * Math.cos(rumo) - dz * Math.sin(rumo)) / o.d) * 0.6 : 0, ctx.currentTime, 0.08);
      }
    }, 100);
    return () => { clearInterval(t); for (const id of [...sons.keys()]) tirar(id); void ctx?.close().catch(() => {}); motor.current = null; };
  }, [aBordo, eu, lugar]);
  return motor;
}
