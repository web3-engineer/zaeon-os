/**
 * Cyberespaço — a VOZ POR PROXIMIDADE (PURO): com quem abrir conexão e quando alguém "está falando".
 *
 * O áudio em si é par a par (components/cyber/Voz.ts, WebRTC) e o volume já cai com a distância (áudio posicional,
 * lib/cyber/audio DISTANCIA.voz: cheio até 3 m, mudo a 28 m). O que faltava pra ser "por proximidade" de verdade:
 *  - no mundo aberto cabem 40 pessoas e uma malha de todos com todos não cabe: cada um conecta só com os VIZINHOS;
 *  - com o microfone aberto, o "falando" tem de vir do SOM (não de uma tecla segurada).
 * Nada aqui grava nem guarda áudio.
 */
export type P3 = { x: number; y: number; z: number };
export type Vizinho = P3 & { id: string };

export const ALCANCE_VOZ = {
  /** abre a conexão quando chega a esta distância (m) — um pouco antes de dar pra ouvir (28 m) */
  entra: 30,
  /** e só fecha depois desta (a folga evita abre-fecha de quem anda na borda) */
  sai: 36,
  /** quantas conexões EU abro por conta própria (as que os outros abrem comigo, dentro do alcance, eu aceito) */
  max: 6,
} as const;
export type AlcanceVoz = { entra: number; sai: number; max: number };

export const distancia = (a: P3, b: P3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/**
 * Com quem manter conexão de voz agora. Fica quem já está conectado e ainda dentro de `sai`; entram os mais próximos
 * dentro de `entra` até completar `max`. Quem já está conectado nunca é derrubado pelo teto: se o outro lado me
 * escolheu (eu sou um dos mais próximos DELE), fechar daqui só faria a conexão abrir e fechar sem parar.
 * Devolve os ids do mais perto pro mais longe.
 */
export function escolherPares(eu: P3, outros: readonly Vizinho[], conectados: Iterable<string>, alcance: AlcanceVoz = ALCANCE_VOZ): string[] {
  const ja = new Set(conectados);
  const comD = outros.filter((o) => Number.isFinite(o.x) && Number.isFinite(o.y) && Number.isFinite(o.z)).map((o) => ({ id: o.id, d: distancia(eu, o) })).sort((a, b) => a.d - b.d || (a.id < b.id ? -1 : 1));
  const ficam = comD.filter((o) => ja.has(o.id) && o.d <= alcance.sai);
  const vagas = Math.max(0, alcance.max - ficam.length);
  const novos = comD.filter((o) => !ja.has(o.id) && o.d <= alcance.entra).slice(0, vagas);
  return [...ficam, ...novos].sort((a, b) => a.d - b.d || (a.id < b.id ? -1 : 1)).map((o) => o.id);
}

/** o volume (0–1) de um pedaço de onda no formato do AnalyserNode.getByteTimeDomainData (silêncio = 128) */
export function nivelDaOnda(onda: ArrayLike<number>): number {
  if (!onda.length) return 0;
  let soma = 0;
  for (let i = 0; i < onda.length; i++) { const v = (onda[i]! - 128) / 128; soma += v * v; }
  return Math.min(1, Math.sqrt(soma / onda.length));
}

export const LIMIAR_FALA = {
  /** acima disto começou a falar */ liga: 0.045,
  /** abaixo disto parou — menor que `liga`, pra a voz que oscila não piscar */ desliga: 0.025,
  /** e só "parou" depois deste tempo quieto (ms): as pausas entre as palavras não apagam o indicador */ segura: 450,
} as const;

/** detector de "está falando" com folga: alimenta com o nível e a hora; devolve o estado */
export function criarDetectorDeFala(limiar: { liga: number; desliga: number; segura: number } = LIMIAR_FALA) {
  let falando = false, ultimoSom = -Infinity;
  return {
    passo(nivel: number, agoraMs: number): boolean {
      if (nivel >= limiar.liga) { falando = true; ultimoSom = agoraMs; }
      else if (falando) { if (nivel >= limiar.desliga) ultimoSom = agoraMs; else if (agoraMs - ultimoSom >= limiar.segura) falando = false; }
      return falando;
    },
    zerar() { falando = false; ultimoSom = -Infinity; },
  };
}

/** o estado da voz de quem está jogando (o botão do HUD desenha isto) */
export type EstadoVoz = "desligada" | "pedindo" | "aberta" | "muda" | "sem-microfone";
export const vozAtiva = (e: EstadoVoz) => e === "aberta" || e === "muda";
export const ROTULO_VOZ: Record<EstadoVoz, string> = {
  desligada: "Ligar voz",
  pedindo: "Pedindo o microfone…",
  aberta: "Voz ligada",
  muda: "No mudo",
  "sem-microfone": "Sem microfone",
};

/** quem aparece no indicador "falando": os vizinhos com a voz ativa, do mais perto pro mais longe, no máximo `max` */
export function quemFala(vizinhos: readonly { id: string; nome: string; d: number; falando: boolean }[], max = 4): { id: string; nome: string }[] {
  return vizinhos.filter((v) => v.falando && v.d <= ALCANCE_VOZ.sai).sort((a, b) => a.d - b.d).slice(0, max).map((v) => ({ id: v.id, nome: v.nome }));
}
