/**
 * Voz — VOZ AO VIVO no cyberespaço: malha WebRTC (cada um conecta com os outros da sala, ≤ 4 conexões) com
 * PUSH-TO-TALK (segurar G / o botão do celular). O áudio vai direto entre navegadores; o Colyseus só leva o
 * SIGNALING (offer/answer/ICE) — canal "rtc" da room — e o indicador "falando".
 *  - "perfect negotiation" (padrão do W3C): os dois lados podem negociar quando quiserem; na colisão, o lado
 *    "educado" (polite, decidido pelo userId) cede — nada de travar com duas ofertas ao mesmo tempo;
 *  - o microfone só é pedido no 1º G (permissão 1×); depois, segurar/soltar só liga/desliga a trilha (sem
 *    renegociar → instantâneo);
 *  - o áudio de quem fala sai pelo avatar dele (AudioCyber.voz: posicional, perto = mais alto).
 *
 * MICROFONE ABERTO (a voz por proximidade do coworking vivo — lib/cyber/coworking/vozProximidade): `abrir(true)` pede o
 * microfone e deixa a trilha ligada; `mudo(true)` cala sem soltar o microfone; `abrir(false)` SOLTA o microfone (a
 * luz do navegador apaga). O "falando" vem do som medido aqui (um AnalyserNode local), não de uma tecla.
 * Nada é gravado: o áudio só existe nas conexões abertas, de navegador pra navegador.
 */
import type { CanalVoz } from "@/components/lounge/salaColyseus";
import { educado } from "@/lib/cyber/voz";
import { criarDetectorDeFala, nivelDaOnda } from "@/lib/cyber/coworking/vozProximidade";

type Par = { pc: RTCPeerConnection; fazendoOferta: boolean; ignorandoOferta: boolean; educado: boolean; remotoStream: MediaStream | null };

export type VozHandle = {
  /** segurar (true) / soltar (false) o push-to-talk. true = o microfone ficou como pedido (false = sem permissão/sem mic) */
  segurar(on: boolean): Promise<boolean>;
  /** pede o microfone já (fica MUDO): as conexões abrem com a trilha e falar depois é instantâneo. false = sem microfone */
  preparar(): Promise<boolean>;
  /** quem está na sala agora (userIds, sem eu) — abre/fecha as conexões */
  pares(ids: string[]): void;
  /** MICROFONE ABERTO: liga (pede o microfone na 1ª vez; true = está aberto) ou desliga (solta o microfone) */
  abrir(on: boolean): Promise<boolean>;
  /** cala/descala com o microfone aberto (sem soltar): instantâneo */
  mudo(on: boolean): void;
  /** com quem há conexão agora (userIds) */
  conectados(): string[];
  dispose(): void;
};

export function criarVoz(o: {
  euId: string;
  canal: CanalVoz;
  /** o áudio de alguém chegou (ou acabou: null) → o engine prende no avatar */
  aoAudio: (userId: string, stream: MediaStream | null) => void;
  /** erro amigável (sem microfone, permissão negada…) */
  aoErro?: (msg: string) => void;
  /** microfone aberto: comecei/parei de falar (medido do som) e o nível 0–1 — pro indicador do HUD */
  aoFalando?: (falando: boolean) => void;
  aoNivel?: (nivel: number) => void;
  /** de onde vem o microfone (padrão: getUserMedia). Só pra prévia/teste, que usa um tom no lugar da voz. */
  microfone?: () => Promise<MediaStream>;
}): VozHandle {
  const pares = new Map<string, Par>();
  let local: MediaStream | null = null, pedindo: Promise<MediaStream | null> | null = null, vivo = true, falando = false;
  // microfone aberto: o medidor (só existe enquanto a voz está ligada)
  let aberto = false, calado = false, medidor: { ctx: AudioContext; relogio: ReturnType<typeof setInterval> } | null = null;
  const detector = criarDetectorDeFala();
  const avisarFala = (on: boolean) => { if (on === falando) return; falando = on; o.canal.fala(on); o.aoFalando?.(on); };
  const pararMedidor = () => { const m = medidor; if (!m) return; medidor = null; clearInterval(m.relogio); void m.ctx.close().catch(() => undefined); detector.zerar(); o.aoNivel?.(0); };
  const ligarMedidor = (s: MediaStream) => {
    pararMedidor();
    try {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx(), an = ctx.createAnalyser(); an.fftSize = 512;
      ctx.createMediaStreamSource(s).connect(an);   // (não liga na saída: é só leitura, ninguém ouve a si mesmo)
      const onda = new Uint8Array(an.fftSize);
      // setInterval (e não rAF): com a aba em 2º plano a pessoa continua falando
      const relogio = setInterval(() => {
        if (!vivo || !aberto) return;
        an.getByteTimeDomainData(onda);
        const nivel = calado ? 0 : nivelDaOnda(onda);
        o.aoNivel?.(nivel);
        avisarFala(detector.passo(nivel, performance.now()));
      }, 80);
      medidor = { ctx, relogio };
    } catch (e) { console.warn("[voz] medidor", e); }
  };

  const criarPar = (id: string): Par => {
    const pc = new RTCPeerConnection({ iceServers: o.canal.ice.length ? o.canal.ice : [{ urls: "stun:stun.l.google.com:19302" }] });
    const p: Par = { pc, fazendoOferta: false, ignorandoOferta: false, educado: educado(o.euId, id), remotoStream: null };
    pc.onnegotiationneeded = async () => {
      try { p.fazendoOferta = true; await pc.setLocalDescription(); o.canal.enviar(id, { d: pc.localDescription }); }
      catch (e) { console.warn("[voz] negociação falhou", e); }
      finally { p.fazendoOferta = false; }
    };
    pc.onicecandidate = ({ candidate }) => { if (candidate) o.canal.enviar(id, { c: candidate }); };
    pc.ontrack = ({ track, streams }) => {
      const s = streams[0] ?? new MediaStream([track]);
      if (p.remotoStream !== s) { p.remotoStream = s; o.aoAudio(id, s); }
    };
    pc.onconnectionstatechange = () => { if (pc.connectionState === "failed") pc.restartIce?.(); };
    // eu já tenho microfone? a conexão nova já leva a trilha (desligada até eu segurar G)
    if (local) for (const t of local.getAudioTracks()) pc.addTrack(t, local);
    pares.set(id, p);
    return p;
  };
  const fecharPar = (id: string) => {
    const p = pares.get(id); if (!p) return;
    try { p.pc.close(); } catch { /* já */ }
    pares.delete(id); o.aoAudio(id, null);
  };

  // signaling que chega pelo Colyseus (o remetente vem da SESSÃO no servidor)
  const desassinar = o.canal.assinar(async (from, raw) => {
    if (!vivo) return;
    const p = pares.get(from) ?? criarPar(from), pc = p.pc;
    const m = raw as { d?: RTCSessionDescriptionInit; c?: RTCIceCandidateInit };
    try {
      if (m?.d) {
        const colisao = m.d.type === "offer" && (p.fazendoOferta || pc.signalingState !== "stable");
        p.ignorandoOferta = !p.educado && colisao;
        if (p.ignorandoOferta) return;
        await pc.setRemoteDescription(m.d);
        if (m.d.type === "offer") { await pc.setLocalDescription(); o.canal.enviar(from, { d: pc.localDescription }); }
      } else if (m?.c) {
        try { await pc.addIceCandidate(m.c); } catch (e) { if (!p.ignorandoOferta) throw e; }
      }
    } catch (e) { console.warn("[voz] signaling", e); }
  });

  const microfone = async (): Promise<MediaStream | null> => {
    if (local) return local;
    if (!pedindo) pedindo = (async () => {
      try {
        const s = await (o.microfone ? o.microfone() : navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }));
        for (const t of s.getAudioTracks()) t.enabled = false;
        local = s;
        for (const p of pares.values()) for (const t of s.getAudioTracks()) p.pc.addTrack(t, s);   // → renegocia (1×)
        return s;
      } catch (e) {
        const nome = (e as { name?: string })?.name;
        o.aoErro?.(nome === "NotAllowedError" ? "Microfone bloqueado — libere nas permissões do navegador." : "Não deu pra usar o microfone.");
        return null;
      } finally { pedindo = null; }
    })();
    return pedindo;
  };

  return {
    async segurar(on) {
      if (!vivo) return false;
      if (on === falando) return true;
      falando = on;
      if (on) {
        const s = await microfone();
        if (!s) { falando = false; return false; }   // sem permissão/sem microfone: não fica "falando"
        if (!falando) return false;                  // soltou antes da permissão
        for (const t of s.getAudioTracks()) t.enabled = true;
        o.canal.fala(true);
      } else {
        for (const t of local?.getAudioTracks() ?? []) t.enabled = false;
        o.canal.fala(false);
      }
      return true;
    },
    async preparar() { return !!(await microfone()); },
    pares(ids) {
      const quero = new Set(ids.filter((i) => i !== o.euId));
      for (const id of [...pares.keys()]) if (!quero.has(id)) fecharPar(id);
      // quem tem microfone já abre a conexão; sem microfone, a do outro (que tem) chega pelo signaling
      for (const id of quero) if (!pares.has(id) && local) criarPar(id);
    },
    async abrir(on) {
      if (!vivo) return false;
      if (!on) {
        // desligar = SOLTAR o microfone: para as trilhas e tira das conexões (quem ouvia para de receber; eu sigo ouvindo)
        aberto = false; calado = false; pararMedidor(); avisarFala(false);
        const s = local; local = null;
        if (s) {
          for (const p of pares.values()) for (const sd of p.pc.getSenders()) if (sd.track && s.getTracks().includes(sd.track)) { try { p.pc.removeTrack(sd); } catch { /* conexão já fechada */ } }
          for (const t of s.getTracks()) t.stop();
        }
        return false;
      }
      aberto = true;
      const s = await microfone();
      if (!s) { aberto = false; return false; }
      if (!aberto) return false;   // desligou enquanto o navegador perguntava
      for (const t of s.getAudioTracks()) t.enabled = !calado;
      ligarMedidor(s);
      return true;
    },
    mudo(on) {
      calado = on;
      for (const t of local?.getAudioTracks() ?? []) t.enabled = aberto && !on;
      if (on) { detector.zerar(); avisarFala(false); }
    },
    conectados: () => [...pares.keys()],
    dispose() {
      vivo = false; aberto = false; pararMedidor(); desassinar();
      for (const id of [...pares.keys()]) fecharPar(id);
      for (const t of local?.getTracks() ?? []) t.stop();
      local = null;
      if (falando) o.canal.fala(false);
    },
  };
}
