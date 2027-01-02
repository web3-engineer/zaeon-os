"""Síntese de voz (TTS) da Zaeon — Kokoro (default) com fallback Piper.

Estratégia (Fase VPS — voz de alta textura):
  1) KOKORO (Apache-2.0, ~82M) em ONNX — voz padrão. Linhas de processamento e falas simultâneas com teto.
  2) PIPER (rápido, offline) — fallback se o Kokoro não estiver instalado/ falhar.

Todos os imports pesados são LAZY (dentro das funções) para que os testes rodem com
a síntese mockada, sem baixar modelos — mesmo padrão do suggestion-forge/voice v1.

Seleção de voz: o front manda um `voice` lógico do catálogo (ver VOICES). Cada voz
mapeia para (engine, voz nativa do engine, idioma, gênero, tier). Assim trocamos de
engine/voz por configuração, sem o front saber os detalhes.

Env:
  PIPER_VOICE_DIR   diretório dos .onnx do Piper (fallback)         [./voices]
  PIPER_VOICE       voz Piper padrão                                [pt_BR-faber-medium]
  KOKORO_LANG       código de idioma do Kokoro ('p'=pt, 'a'=en-us)  [p]
  ZAEON_TTS_DEFAULT id de voz padrão do catálogo                    [aura-f]
  ZAEON_TTS_THREADS linhas de processamento por fala (1–16)          [2]
  ZAEON_TTS_VAGAS   falas ao mesmo tempo (1–8)                       [2]
  ZAEON_TTS_MODELOS pasta do kokoro.onnx e do kokoro-voices.bin      [/modelos]
"""
from __future__ import annotations

import base64
import io
import os
import threading
import wave
from functools import lru_cache

PIPER_VOICE_DIR = os.environ.get(
    "PIPER_VOICE_DIR", os.path.join(os.path.dirname(__file__), "voices")
)
PIPER_DEFAULT = os.environ.get("PIPER_VOICE", "pt_BR-faber-medium")
KOKORO_LANG = os.environ.get("KOKORO_LANG", "p")  # 'p' = português (br) no Kokoro
# o idioma que a pronúncia (espeak) recebe: "p" → pt-br; "a" → en-us; outro valor passa como veio
KOKORO_IDIOMA = {"p": "pt-br", "a": "en-us", "b": "en-gb", "e": "es"}.get(KOKORO_LANG, KOKORO_LANG)
# Padrão = a voz da Zaeon (Kokoro pf_dora), a mesma do compose: quem roda fora do Docker só com os modelos do
# Kokoro baixados (baixar.py) fala sem precisar da voz de reserva do Piper.
DEFAULT_VOICE = os.environ.get("ZAEON_TTS_DEFAULT", "aura-f")
# Velocidade do Kokoro: 1.0 = natural. (<1.0 tende a "arrastar" e piorar a textura.)
try:
    KOKORO_SPEED = float(os.environ.get("ZAEON_TTS_SPEED", "1.0"))
except ValueError:
    KOKORO_SPEED = 1.0

# Catálogo lógico de vozes exposto ao app. tier: 'free' | 'premium'.
# 'engine' decide quem sintetiza; 'ref' é a voz nativa daquele engine.
VOICES: list[dict] = [
    {"id": "natural-br", "label": "Natural (pt-BR)", "gender": "m", "lang": "pt-BR", "tier": "free", "engine": "piper", "ref": PIPER_DEFAULT},
    {"id": "aura-f", "label": "Aura (feminina, Kokoro)", "gender": "f", "lang": "pt-BR", "tier": "free", "engine": "kokoro", "ref": "pf_dora"},
    {"id": "aura-m", "label": "Áureo (masculina, Kokoro)", "gender": "m", "lang": "pt-BR", "tier": "free", "engine": "kokoro", "ref": "pm_alex"},
    {"id": "nova-f", "label": "Nova (feminina, Kokoro)", "gender": "f", "lang": "pt-BR", "tier": "premium", "engine": "kokoro", "ref": "pf_dora"},
]


def list_voices() -> list[dict]:
    """Catálogo público (sem expor refs internas)."""
    return [
        {"id": v["id"], "label": v["label"], "gender": v["gender"], "lang": v["lang"], "tier": v["tier"]}
        for v in VOICES
    ]


def _voice_entry(voice_id: str | None) -> dict:
    vid = voice_id or DEFAULT_VOICE
    for v in VOICES:
        if v["id"] == vid:
            return v
    for v in VOICES:  # voz desconhecida → cai na padrão
        if v["id"] == DEFAULT_VOICE:
            return v
    return VOICES[0]


# ── KOKORO (ONNX) ─────────────────────────────────────────────────────────────
# O mesmo Kokoro-82M, rodando no onnxruntime (sem PyTorch). Duas travas contra a lentidão medida em produção
# (01/2027: 22–36 s por frase com as 8 linhas soltas do PyTorch numa máquina dividida; 3–6 s com 2):
#   • ZAEON_TTS_THREADS linhas de processamento por fala (fixas — nunca "todas as da máquina");
#   • ZAEON_TTS_VAGAS falas ao mesmo tempo (as outras esperam a vez, em vez de se atropelarem).
def _inteiro(nome: str, padrao: int, minimo: int, maximo: int) -> int:
    try:
        return max(minimo, min(maximo, int(os.environ.get(nome, padrao))))
    except ValueError:
        return padrao


THREADS = _inteiro("ZAEON_TTS_THREADS", 2, 1, 16)
VAGAS = _inteiro("ZAEON_TTS_VAGAS", 2, 1, 8)
MODELOS = os.environ.get("ZAEON_TTS_MODELOS", "/modelos")
_VEZ = threading.BoundedSemaphore(VAGAS)
_CARGA = threading.Lock()
_MODELO: list = []  # o Kokoro carregado (no máximo um)


def _kokoro():
    """O Kokoro em ONNX, carregado UMA vez: quem chega durante a carga espera por ela, em vez de abrir outra
    sessão do modelo na memória."""
    if _MODELO:
        return _MODELO[0]
    with _CARGA:
        if not _MODELO:
            _MODELO.append(_carregar_kokoro())
    return _MODELO[0]


def _carregar_kokoro():
    """Imports pesados e lazy."""
    import onnxruntime as ort  # type: ignore
    from kokoro_onnx import Kokoro  # type: ignore

    # nada sai deste contêiner: o onnxruntime não manda telemetria (no Linux já não manda; aqui fica dito)
    try:
        ort.disable_telemetry_events()
    except Exception:  # noqa: BLE001 — versão sem a chamada: segue
        pass
    opcoes = ort.SessionOptions()
    opcoes.intra_op_num_threads = THREADS
    opcoes.inter_op_num_threads = 1
    sessao = ort.InferenceSession(os.path.join(MODELOS, "kokoro.onnx"), opcoes, providers=["CPUExecutionProvider"])
    return Kokoro.from_session(sessao, os.path.join(MODELOS, "kokoro-voices.bin"))


def _synthesize_kokoro(text: str, ref: str) -> bytes:
    """Sintetiza com Kokoro e devolve WAV (24kHz, mono, 16-bit)."""
    import numpy as np  # type: ignore

    audio, taxa = _kokoro().create(text, voice=ref, speed=KOKORO_SPEED, lang=KOKORO_IDIOMA)
    audio = np.asarray(audio, dtype="float32").reshape(-1)
    if not audio.size:
        raise RuntimeError("Kokoro não gerou áudio.")
    pcm16 = (np.clip(audio, -1.0, 1.0) * 32767.0).astype("<i2").tobytes()
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(int(taxa))
        wav.writeframes(pcm16)
    return buf.getvalue()


# ── PIPER (fallback) ───────────────────────────────────────────────────────────
@lru_cache(maxsize=4)
def _load_piper(voice_id: str):
    from piper.voice import PiperVoice  # import pesado e lazy

    onnx = os.path.join(PIPER_VOICE_DIR, f"{voice_id}.onnx")
    if not os.path.exists(onnx):
        raise FileNotFoundError(
            f"Modelo Piper não encontrado: {onnx}. Baixe uma voz Piper PT-BR."
        )
    return PiperVoice.load(onnx)


def _synthesize_piper(text: str, ref: str) -> bytes:
    voice = _load_piper(ref)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wav:
        voice.synthesize_wav(text, wav)
    return buf.getvalue()


# ── API do módulo ───────────────────────────────────────────────────────────────
def synthesize_wav(text: str, voice_id: str | None = None) -> tuple[bytes, str]:
    """Sintetiza `text`. Usa o engine da voz; cai no Piper se o Kokoro falhar.

    Retorna (wav_bytes, voice_id_efetivo). A vaga (_VEZ) vale para a fala inteira, em qualquer motor: o Piper e a
    queda do Kokoro para o Piper também contam no teto de falas simultâneas.
    """
    with _VEZ:
        return _falar(text, voice_id)


def _falar(text: str, voice_id: str | None) -> tuple[bytes, str]:
    entry = _voice_entry(voice_id)
    if entry["engine"] == "kokoro":
        try:
            return _synthesize_kokoro(text, entry["ref"]), entry["id"]
        except Exception as ke:
            # tenta o Piper; se ele também não estiver disponível, mostra o ERRO REAL do Kokoro
            try:
                piper = _voice_entry("natural-br")
                return _synthesize_piper(text, piper["ref"]), piper["id"]
            except Exception as pe:
                raise RuntimeError(f"Kokoro falhou: {ke!r}. Piper indisponível: {pe!r}")
    return _synthesize_piper(text, entry["ref"]), entry["id"]


# ── aquecimento (o /health diz se o Kokoro está de pé) ────────────────────────
AQUECIMENTO = {"estado": "aquecendo", "erro": ""}


def aquecer() -> None:
    """Carrega o Kokoro e fala uma palavra. Falhou = o /health passa a responder 503 (o contêiner fica "unhealthy")
    em vez de dizer "ok" com a voz principal fora do ar."""
    try:
        with _VEZ:
            _synthesize_kokoro("Olá.", "pf_dora")
        AQUECIMENTO.update(estado="ok", erro="")
    except Exception as e:  # noqa: BLE001 — qualquer falha de carga conta
        AQUECIMENTO.update(estado="falhou", erro=type(e).__name__)


def synthesize_base64(text: str, voice_id: str | None = None) -> dict:
    """Sintetiza e devolve o WAV em base64 (pronto pro browser tocar)."""
    wav, effective = synthesize_wav(text, voice_id)
    return {
        "audio_base64": base64.b64encode(wav).decode("ascii"),
        "mime": "audio/wav",
        "voice": effective,
    }
