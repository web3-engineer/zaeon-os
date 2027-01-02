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
    fios = [threading.Thread(target=engine.synthesize_wav, args=("oi", "aura-f")) for _ in range(engine.VAGAS * 3)]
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


def test_piper_e_a_queda_para_o_piper_tambem_contam_nas_vagas(monkeypatch):
    dentro, pico = 0, 0
    trava = threading.Lock()

    def piper(text, ref):
        nonlocal dentro, pico
        with trava:
            dentro += 1
            pico = max(pico, dentro)
        time.sleep(0.05)
        with trava:
            dentro -= 1
        return b"RIFF"

    def kokoro_quebrado(text, ref):
        raise RuntimeError("fora")

    monkeypatch.setattr(engine, "_synthesize_piper", piper)
    monkeypatch.setattr(engine, "_synthesize_kokoro", kokoro_quebrado)
    fios = [threading.Thread(target=engine.synthesize_wav, args=("oi", v)) for v in ["natural-br", "aura-f"] * (engine.VAGAS * 2)]
    [f.start() for f in fios]
    [f.join() for f in fios]
    assert pico <= engine.VAGAS


def test_o_modelo_carrega_uma_vez_so_com_pedidos_simultaneos(monkeypatch):
    cargas = []

    def carga():
        time.sleep(0.05)
        cargas.append(1)
        return object()

    monkeypatch.setattr(engine, "_MODELO", [])
    monkeypatch.setattr(engine, "_carregar_kokoro", carga)
    fios = [threading.Thread(target=engine._kokoro) for _ in range(8)]
    [f.start() for f in fios]
    [f.join() for f in fios]
    assert len(cargas) == 1


def test_a_voz_padrao_e_a_da_zaeon():
    assert engine._voice_entry(None)["engine"] == "kokoro" or engine.DEFAULT_VOICE != "aura-f"


def test_aquecimento_que_falha_vira_503_no_health(monkeypatch):
    from fastapi.testclient import TestClient

    import main

    def quebrado(text, ref):
        raise FileNotFoundError("/modelos/kokoro.onnx")

    monkeypatch.setattr(engine, "AQUECIMENTO", {"estado": "aquecendo", "erro": ""})
    cliente = TestClient(main.app)
    assert cliente.get("/health").status_code == 200
    monkeypatch.setattr(engine, "_synthesize_kokoro", quebrado)
    engine.aquecer()
    r = cliente.get("/health")
    assert r.status_code == 503
    assert r.json()["detail"]["erro"] == "FileNotFoundError"
    assert "/modelos" not in r.text  # só o tipo do erro, sem caminho
    monkeypatch.setattr(engine, "_synthesize_kokoro", lambda text, ref: b"RIFF")
    engine.aquecer()
    assert cliente.get("/health").json()["status"] == "ok"


def test_baixar_tenta_de_novo_em_falha_de_rede(monkeypatch, tmp_path):
    import io
    import urllib.error

    import baixar

    chamadas, esperas = [], []

    def abrir(endereco, timeout):
        chamadas.append(endereco)
        if len(chamadas) < 3:
            raise urllib.error.URLError("rede")
        return io.BytesIO(b"modelo")

    monkeypatch.setattr(baixar.urllib.request, "urlopen", abrir)
    soma = baixar._buscar("https://exemplo.invalid/m", str(tmp_path / "m"), "m", dormir=esperas.append)
    import hashlib

    assert soma == hashlib.sha256(b"modelo").hexdigest()
    assert len(chamadas) == 3 and esperas == [5, 15]
    assert (tmp_path / "m").read_bytes() == b"modelo"
