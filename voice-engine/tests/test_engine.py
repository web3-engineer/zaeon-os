"""Os tetos do motor (linhas de processamento e falas simultâneas) — sem carregar modelo."""
import threading
import time

import engine


def test_inteiro_respeita_limites(monkeypatch):
    monkeypatch.setenv("X_TETO", "99")
    assert engine._inteiro("X_TETO", 2, 1, 16) == 16
    monkeypatch.setenv("X_TETO", "0")
    assert engine._inteiro("X_TETO", 2, 1, 16) == 1
    monkeypatch.setenv("X_TETO", "abc")
    assert engine._inteiro("X_TETO", 2, 1, 16) == 2
    monkeypatch.delenv("X_TETO")
    assert engine._inteiro("X_TETO", 2, 1, 16) == 2


def test_padroes_sao_conservadores():
    # 2 linhas × 2 falas = metade de uma máquina de 8 processadores; nunca "todas as linhas da máquina"
    assert 1 <= engine.THREADS <= 4
    assert 1 <= engine.VAGAS <= 4


def test_falas_simultaneas_nunca_passam_das_vagas(monkeypatch):
    dentro, pico = 0, 0
    trava = threading.Lock()

    class Falso:
        def create(self, text, voice, speed, lang):
            nonlocal dentro, pico
            with trava:
                dentro += 1
                pico = max(pico, dentro)
            time.sleep(0.05)
            with trava:
                dentro -= 1
            import numpy as np

            return np.zeros(2400, dtype="float32") + 0.1, 24000

    monkeypatch.setattr(engine, "_kokoro", lambda: Falso())
    fios = [threading.Thread(target=engine._synthesize_kokoro, args=("oi", "pf_dora")) for _ in range(engine.VAGAS * 3)]
    [f.start() for f in fios]
    [f.join() for f in fios]
    assert pico <= engine.VAGAS


def test_kokoro_devolve_wav_24k_mono_16(monkeypatch):
    import io
    import wave

    import numpy as np

    class Falso:
        def create(self, text, voice, speed, lang):
            assert lang == engine.KOKORO_IDIOMA
            return np.ones(1200, dtype="float32") * 2.0, 24000  # acima de 1 → tem de ser cortado, não estourar

    monkeypatch.setattr(engine, "_kokoro", lambda: Falso())
    with wave.open(io.BytesIO(engine._synthesize_kokoro("oi", "pf_dora"))) as w:
        assert (w.getnchannels(), w.getsampwidth(), w.getframerate(), w.getnframes()) == (1, 2, 24000, 1200)
