"""VoiceProvider do worker — SEM voz na nuvem.

A voz da Zaeon é o motor local (voice-engine, no compose do app); este serviço não tem um.
Áudio que chega não é transcrito aqui (o turno responde pedindo para repetir) e a resposta sai em texto.
(Até dez/2026 este provider usava o Gemini e o Google Cloud Text-to-Speech.)
"""
from __future__ import annotations

from typing import Optional

from app.providers.interfaces import VoiceProvider


class SemVoz(VoiceProvider):
    async def stt(self, audio: bytes, *, mime: str = "audio/ogg") -> str:
        return ""  # process_turn trata texto vazio com "Não entendi — pode repetir?"

    async def tts(self, text: str, *, voice: Optional[str] = None) -> bytes:
        return b""  # sem áudio: o worker manda a resposta em texto
