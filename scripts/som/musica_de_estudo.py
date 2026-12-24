"""As músicas da Sala de Estudos, compostas aqui (sem amostra nem trecho de ninguém): piano, lo-fi, ambiente e chuva.
Uso: python3 scripts/som/musica_de_estudo.py <pasta de saída> [faixa]   (precisa de numpy e ffmpeg)
A sobra do eco do fim volta para o começo (convolução circular), então a faixa emenda nela mesma."""
import os, subprocess, sys, wave
import numpy as np

SR = 44100
def hz(m): return 440.0 * 2 ** ((m - 69) / 12)
def filtro(x, corte, ordem=2, alto=False):
    f = np.fft.rfftfreq(len(x), 1 / SR); g = 1 / np.sqrt(1 + (np.maximum(f, 1e-6) / corte) ** (2 * ordem))
    if alto: g = np.sqrt(np.maximum(0, 1 - g * g))
    return np.fft.irfft(np.fft.rfft(x) * g, len(x))
def por(tela, som, t, pan=0.0):
    i = int(t * SR) % tela.shape[1]; idx = (i + np.arange(len(som))) % tela.shape[1]
    e, d = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    tela[0, idx] += som * e; tela[1, idx] += som * d
def eco(tela, seg, molhado, corte, rng):
    n = tela.shape[1]; t = np.arange(int(seg * 1.6 * SR)) / SR; out = np.zeros_like(tela)
    for c in range(2):
        r = rng.standard_normal(len(t)) * np.exp(-6.9 * t / seg) * np.minimum(1, t / 0.03); r = filtro(r, corte, 1); r /= np.sqrt(np.sum(r ** 2))
        h = np.zeros(n); h[: len(r)] = r; out[c] = np.fft.irfft(np.fft.rfft(tela[c]) * np.fft.rfft(h), n)
    return tela * (1 - molhado) + out * molhado
def piano(m, dura, forca, rng):
    t = np.arange(int(dura * SR)) / SR; f = hz(m); y = np.zeros_like(t); grave = np.clip((72 - m) / 40, 0, 1)
    for n in range(1, 11):
        fn = f * n * np.sqrt(1 + 0.00035 * n * n)
        if fn > 7000: break
        amp = n ** (-1.75 - 0.5 * (1 - forca)); cai = 0.55 + 0.42 * n + (m - 48) * 0.018
        for desafina in (-0.35, 0.3): y += 0.5 * amp * np.sin(2 * np.pi * (fn + desafina * 0.6) * t + rng.uniform(0, 6.28)) * np.exp(-t * cai * (1 - 0.35 * grave))
    batida = filtro(rng.standard_normal(len(t)), 900) * np.exp(-t * 60) * 0.10
    return (y + batida) * np.minimum(1, t / 0.009) * np.minimum(1, (dura - t) / 0.35) * forca
def rhodes(m, dura, forca):
    t = np.arange(int(dura * SR)) / SR; f = hz(m)
    y = np.sin(2 * np.pi * f * t + 0.9 * forca * np.exp(-t * 2.6) * np.sin(2 * np.pi * f * t)) + 0.10 * np.exp(-t * 9) * np.sin(2 * np.pi * f * 7 * t)
    return y * np.exp(-t * 0.85) * np.minimum(1, t / 0.012) * np.minimum(1, (dura - t) / 0.25) * forca * (1 + 0.10 * np.sin(2 * np.pi * 4.6 * t))
def nuvem(m, dura, forca, rng):
    t = np.arange(int(dura * SR)) / SR; y = np.zeros_like(t); f = hz(m)
    for n in range(1, 7):
        for _ in range(3): y += n ** -1.7 / 3 * np.sin(2 * np.pi * f * n * (1 + rng.uniform(-0.0022, 0.0022)) * t + rng.uniform(0, 6.28)) * (1 + 0.35 * np.sin(2 * np.pi * rng.uniform(0.04, 0.13) * t + rng.uniform(0, 6.28)))
    return y * np.sin(np.pi * np.clip(t / dura, 0, 1)) ** 1.3 * forca

def faixa_piano(rng):
    acordes = [(36, [55, 60, 64, 71]), (45, [57, 60, 64, 67]), (41, [57, 60, 64, 69]), (43, [55, 59, 62, 69]), (40, [55, 59, 64, 67]), (45, [57, 60, 64, 71]), (38, [57, 60, 65, 69]), (43, [55, 60, 62, 67])]
    canto = [76, 74, 72, 79, 76, 72, 74, 71, 72, 79, 81, 79, 76, 77, 74, 72]
    comp = 7.2; tela = np.zeros((2, int(len(acordes) * 3 * comp * SR)))
    for v in range(3):
        for i, (b, ns) in enumerate(acordes):
            t0 = (v * len(acordes) + i) * comp; por(tela, piano(b, 7, 0.5, rng), t0, -0.25)
            ordem = [0, 1, 2, 3, 2, 1] if (i + v) % 2 == 0 else [0, 2, 1, 3, 1, 2]
            for k, o in enumerate(ordem): por(tela, piano(ns[o], 5.5, rng.uniform(0.26, 0.38), rng), t0 + 0.02 + k * comp / 6.6 + rng.uniform(-0.02, 0.03), rng.uniform(-0.2, 0.2))
            if v == 1 or (v == 2 and i % 2 == 0) or (v == 0 and i > 4):
                por(tela, piano(canto[(i * 2) % 16], 5, 0.42, rng), t0 + comp * 0.30, 0.25)
                if i % 3 != 1: por(tela, piano(canto[(i * 2 + 1) % 16], 5, 0.34, rng), t0 + comp * 0.66, 0.25)
    return eco(tela, 3.2, 0.42, 3200, rng)
def faixa_lofi(rng):
    bat = 60 / 72; acordes = [(38, [53, 57, 60, 64]), (43, [53, 57, 59, 64]), (36, [52, 55, 59, 62]), (45, [52, 55, 60, 64])]
    canto = [69, 72, 74, 76, 79, 76, 74, 72]; comp = bat * 4; voltas = 12; tela = np.zeros((2, int(4 * voltas * comp * SR))); sopro = np.zeros_like(tela)
    t = np.arange(int(0.35 * SR)) / SR; bumbo = np.sin(2 * np.pi * (46 * t + 34 * (1 - np.exp(-t * 28)) / 28)) * np.exp(-t * 11) * np.minimum(1, t / 0.004)
    for v in range(voltas):
        for i, (b, ns) in enumerate(acordes):
            t0 = (v * 4 + i) * comp
            for q, forca in ((0, 0.34), (2.55, 0.22)):
                for k, n in enumerate(ns): por(tela, rhodes(n, 3.0 if q == 0 else 1.6, forca), t0 + q * bat + k * 0.018 + rng.uniform(0, 0.012), -0.3 + 0.2 * k)
            for q, d in ((0, 1.7), (2.5, 1.1)): por(tela, filtro(rhodes(b, d, 0.62), 420), t0 + q * bat)
            if 1 < v < voltas - 1:
                for q in (0, 2.5): por(tela, bumbo * 0.42, t0 + q * bat)
                for q in (1, 3): x = np.arange(int(0.2 * SR)) / SR; por(sopro, filtro(filtro(rng.standard_normal(len(x)), 3000), 900, 1, True) * np.exp(-x * 24) * 0.11, t0 + q * bat + 0.012)
                for q in range(8): x = np.arange(int(0.06 * SR)) / SR; por(sopro, filtro(rng.standard_normal(len(x)), 5000, 1, True) * np.exp(-x * 80) * rng.uniform(0.012, 0.022), t0 + (q * 0.5 + (0.09 if q % 2 else 0)) * bat, 0.3)
            if v % 3 != 0:
                for q in rng.choice([0.5, 1, 1.5, 2, 3, 3.5], 2, replace=False): por(tela, rhodes(int(rng.choice(canto)), 1.8, 0.15), t0 + q * bat, 0.4)
    tela = eco(tela, 1.3, 0.2, 2600, rng) + sopro
    return np.stack([filtro(c, 5200, 1) for c in tela])
def faixa_ambiente(rng):
    acordes = [[36, 55, 60, 64, 74], [41, 57, 60, 67, 72], [33, 52, 57, 64, 71], [43, 55, 62, 67, 69]]; passo = 14.0; tela = np.zeros((2, int(passo * len(acordes) * 3 * SR)))
    for v in range(3):
        for i, ns in enumerate(acordes):
            t0 = (v * 4 + i) * passo
            for k, n in enumerate(ns): por(tela, nuvem(n, passo * 1.75, 0.16 if k else 0.24, rng), t0 - passo * 0.35 + rng.uniform(0, 1.2), rng.uniform(-0.7, 0.7))
            for _ in range(2): por(tela, piano(int(rng.choice([72, 74, 76, 79, 83])), 5, 0.10, rng), t0 + rng.uniform(1, passo - 1), rng.uniform(-0.6, 0.6))
    return eco(tela, 5.0, 0.5, 2400, rng)
def faixa_chuva(rng):
    n = int(120 * SR); tela = np.zeros((2, n)); t = np.arange(n) / SR; onda = 1 + 0.14 * np.sin(2 * np.pi * t * 2 / 120) + 0.08 * np.sin(2 * np.pi * t * 5 / 120 + 1)
    for c in range(2):
        r = rng.standard_normal(n); tela[c] = (filtro(filtro(r, 2600, 1), 260, 1, True) * 0.55 + filtro(rng.standard_normal(n), 180, 1) * 0.9) * onda
    for _ in range(5200):
        d = rng.uniform(0.012, 0.045); x = np.arange(int(d * SR)) / SR; f = rng.uniform(900, 3600)
        por(tela, np.sin(2 * np.pi * f * x * (1 + x * 6)) * np.exp(-x * 5 / d) * np.minimum(1, x / 0.001) * rng.uniform(0.02, 0.13) ** 1.3 * 2, rng.uniform(0, 120), rng.uniform(-0.9, 0.9))
    return eco(tela, 0.7, 0.18, 3000, rng)

FAIXAS = {"piano": (faixa_piano, 0.085), "lofi": (faixa_lofi, 0.085), "ambiente": (faixa_ambiente, 0.08), "chuva": (faixa_chuva, 0.06)}
if __name__ == "__main__":
    pasta = sys.argv[1]; os.makedirs(pasta, exist_ok=True)
    for nome in sys.argv[2:] or FAIXAS:
        faz, rms = FAIXAS[nome]; y = faz(np.random.default_rng(7)); y = np.stack([filtro(c, 28, 2, True) for c in y])
        y *= rms / np.sqrt(np.mean(y ** 2)); y = np.tanh(y * 1.05) / 1.05
        f = np.minimum(1, np.minimum(np.arange(y.shape[1]), np.arange(y.shape[1])[::-1]) / (1.2 * SR)); y *= np.sin(f * np.pi / 2)
        cru = os.path.join(pasta, f"{nome}.wav")
        with wave.open(cru, "wb") as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(y.T, -1, 1) * 32767).astype("<i2").tobytes())
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", cru, "-codec:a", "libmp3lame", "-b:a", "96k", os.path.join(pasta, f"estudo-{nome}.mp3")], check=True); os.remove(cru)
        print(nome, round(y.shape[1] / SR, 1), "s, pico", round(float(np.abs(y).max()), 2))
