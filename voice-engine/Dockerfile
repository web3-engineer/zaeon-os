# Zaeon Voice Engine (Kokoro em ONNX + Piper de reserva) — imagem só de CPU, sem PyTorch.
FROM python:3.12-slim

WORKDIR /app
ENV PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    KOKORO_LANG=p

# libsndfile: leitura/escrita de áudio do Piper. A pronúncia (espeak-ng) já vem dentro do kokoro-onnx.
RUN apt-get update && apt-get install -y --no-install-recommends \
      libsndfile1 curl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# Os modelos ficam numa camada própria, conferidos por sha256: só baixam de novo se modelos.txt mudar.
COPY baixar.py modelos.txt ./
RUN python baixar.py /modelos

COPY requirements.txt ./
RUN pip install --upgrade pip && pip install -r requirements.txt

COPY . .
# Voz pt-BR de reserva (Piper faber-medium) — baixa no build; se falhar, segue só com o Kokoro.
RUN bash scripts/download_voice.sh pt_BR-faber-medium || echo "aviso: download da voz Piper falhou (segue com Kokoro)"
# Prova no build que o Kokoro carrega e fala sem rede (falhou = a imagem não sai).
RUN HF_HUB_OFFLINE=1 python -c "import engine; w = engine._synthesize_kokoro('Olá, tudo pronto.', 'pf_dora'); assert len(w) > 20000, len(w); engine.aquecer(); assert engine.AQUECIMENTO['estado'] == 'ok', engine.AQUECIMENTO; print('kokoro ok', len(w))"
# Roda sem privilégio, com a raiz só de leitura (compose): o que precisar de pasta própria usa o /tmp.
ENV HOME=/tmp HF_HUB_OFFLINE=1
USER nobody
EXPOSE 8004
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD curl -fsS http://127.0.0.1:8004/health || exit 1
# o aquecimento do Kokoro acontece no startup (main.py) → 1ª fala sem carga.
CMD ["python", "-m", "uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8004"]
