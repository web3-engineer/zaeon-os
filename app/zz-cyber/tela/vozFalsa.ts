/**
 * PRÉVIA da voz por proximidade (app/zz-cyber/tela?voz=1) — sem servidor e sem microfone de verdade:
 *  - dois "canais" de sinalização ligados um no outro na memória (no lugar do Colyseus);
 *  - um ROBÔ (a Marina) que abre a voz dela com um TOM que liga e desliga (no lugar da fala);
 *  - um microfone de tom pra você também (?micFalso=1), pra testar ligar/mudo sem a permissão do navegador.
 * O WebRTC é o de verdade: as duas pontas estão na mesma página.
 */
import { criarVoz } from "@/components/cyber/Voz";
import type { CanalVoz } from "@/components/lounge/salaColyseus";

type Ouvinte = (from: string, data: unknown) => void;

function parDeCanais(a: string, b: string, aoFalar: (id: string, on: boolean) => void): [CanalVoz, CanalVoz] {
  const ouvintes = new Map<string, Set<Ouvinte>>([[a, new Set()], [b, new Set()]]);
  const canal = (eu: string): CanalVoz => ({
    ice: [],
    enviar(to, data) { const copia = JSON.parse(JSON.stringify(data)) as unknown; setTimeout(() => { for (const cb of ouvintes.get(to) ?? []) cb(eu, copia); }, 0); },   // (JSON: como passaria pela rede)
    assinar(cb) { ouvintes.get(eu)!.add(cb); return () => { ouvintes.get(eu)!.delete(cb); }; },
    fala(on) { aoFalar(eu, on); },
  });
  return [canal(a), canal(b)];
}

/** um "microfone" que é um tom: `hz`, ligando e desligando a cada `cicloMs` (0 = contínuo) */
export function microfoneDeTom(hz: number, cicloMs: number): () => Promise<MediaStream> {
  return async () => {
    const ctx = new AudioContext(), osc = ctx.createOscillator(), g = ctx.createGain(), saida = ctx.createMediaStreamDestination();
    osc.frequency.value = hz; g.gain.value = 0.35; osc.connect(g).connect(saida); osc.start();
    if (cicloMs > 0) { let on = true; setInterval(() => { on = !on; g.gain.setTargetAtTime(on ? 0.35 : 0, ctx.currentTime, 0.02); }, cicloMs); }
    await ctx.resume().catch(() => undefined);
    return saida.stream;
  };
}

export function criarVozFalsa(euId: string, roboId: string, aoFalar: (id: string, on: boolean) => void) {
  const [canalEu, canalRobo] = parDeCanais(euId, roboId, aoFalar);
  let ligado = false;
  return {
    canalEu,
    micEu: microfoneDeTom(330, 0),
    /** liga o robô (precisa de um gesto antes: o navegador só solta o áudio depois de um clique) */
    async ligarRobo() {
      if (ligado) return; ligado = true;
      const robo = criarVoz({ euId: roboId, canal: canalRobo, aoAudio: () => undefined, microfone: microfoneDeTom(520, 1600) });
      await robo.abrir(true);
      robo.pares([euId]);
      (window as unknown as { __roboVoz?: unknown }).__roboVoz = robo;
    },
  };
}
