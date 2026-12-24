/**
 * lib/audio/efeitos — os sonzinhos do estudo, sintetizados na hora (Web Audio, nada para baixar). Curtos e baixos, para
 * tocar por cima da música: acerto (duas notas que sobem, mais agudas a cada acerto seguido), erro (duas notas graves que
 * descem, sem bronca), lição (quatro notas subindo) e estudo (o acorde inteiro). O contexto nasce no 1º som, que sempre vem
 * de um clique; navegador sem áudio não quebra nada.
 */
export type Efeito = "acerto" | "erro" | "licao" | "fase" | "estudo";
/** nota: frequência, começo e duração (s), força 0..1 */
export type Nota = { hz: number; em: number; dura: number; forca: number };

const PENTA = [0, 2, 4, 7, 9];
/** o degrau da escala pentatônica de dó (0 = dó5): qualquer combinação soa bem junto */
export const degrau = (n: number): number => 523.25 * 2 ** ((12 * Math.floor(n / 5) + PENTA[((n % 5) + 5) % 5]!) / 12);
const MAX_SUBIDA = 5;

/** PURO: as notas de cada efeito; `seguidos` = quantos acertos em sequência (o som sobe junto) */
export function notasDo(e: Efeito, seguidos = 1): Nota[] {
  if (e === "erro") return [{ hz: 233.08, em: 0, dura: 0.2, forca: 0.55 }, { hz: 174.61, em: 0.13, dura: 0.34, forca: 0.5 }];
  if (e === "acerto") {
    const s = Math.min(MAX_SUBIDA, Math.max(0, seguidos - 1));
    return [{ hz: degrau(s), em: 0, dura: 0.28, forca: 0.55 }, { hz: degrau(s + 2), em: 0.09, dura: 0.5, forca: 0.7 }];
  }
  const subida = (e === "licao" ? [0, 2, 3, 5] : e === "fase" ? [0, 2, 3, 5, 7] : [0, 2, 3, 5, 7, 8, 10]).map((d, i) => ({ hz: degrau(d), em: i * 0.11, dura: 0.7, forca: 0.6 }));
  if (e === "licao") return subida;
  const fim = subida.length * 0.11 + 0.06;
  return [...subida, ...[0, 2, 3, 5].map((d) => ({ hz: degrau(d), em: fim, dura: 1.5, forca: 0.34 }))];
}

const VOLUME = 0.16;
let ctx: AudioContext | null = null;

export function tocarEfeito(e: Efeito, seguidos = 1): void {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    ctx ??= new Ctx();
    if (ctx.state === "suspended") void ctx.resume().catch(() => undefined);
    const c = ctx, t0 = c.currentTime + 0.01;
    for (const n of notasDo(e, seguidos)) {
      // sino: a nota e um harmônico fraco; o erro usa só a nota, mais abafada
      for (const [mult, peso] of e === "erro" ? [[1, 1]] : [[1, 1], [3, 0.12]]) {
        const o = c.createOscillator(), g = c.createGain(), ini = t0 + n.em, fim = ini + n.dura;
        o.type = e === "erro" ? "triangle" : "sine";
        o.frequency.value = n.hz * mult!;
        g.gain.setValueAtTime(0.0001, ini);
        g.gain.exponentialRampToValueAtTime(VOLUME * n.forca * peso!, ini + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, fim);
        o.connect(g).connect(c.destination);
        o.start(ini); o.stop(fim + 0.02);
        o.onended = () => { o.disconnect(); g.disconnect(); };
      }
    }
  } catch { /* sem áudio: o sinal na tela basta */ }
}
