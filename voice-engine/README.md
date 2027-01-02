# Zaeon Voice Engine (Kokoro em ONNX + Piper)

A voz da Zaeon. **Kokoro-82M** (Apache-2.0) roda no onnxruntime, só em CPU e sem PyTorch; **Piper** é a reserva.
Os modelos vão dentro da imagem, conferidos por sha256 (`modelos.txt`). O site chama por `VOICE_ENGINE_URL`.
Instalação, versões, medidas e mudança de servidor: `docs/INFRA_SERVICOS.md`, seção 7.

## Rodar

```bash
docker compose -f docker-compose.beta.yml up -d --build voice-engine
```

Fora do Docker (Python 3.12): `pip install -r requirements.txt`, `python baixar.py ./modelos` e
`ZAEON_TTS_MODELOS=./modelos python -m uvicorn main:app --port 8004`.

## Endpoints
- `GET /health` → `{status, voice, threads, vagas}`
- `GET /voices` → `{voices:[{id,label,gender,lang,tier}], default}`
- `POST /synthesize` → `{audio_base64, mime, voice}`  (body: `{text, voice?}`)

## Vozes (catálogo lógico em engine.py → VOICES)
- `aura-f` (feminina, free, Kokoro) · `aura-m` (masculina, free, Kokoro)
- `nova-f` (feminina, premium) · `piper-f` (fallback)

Se o Kokoro falhar / não estiver instalado, a síntese cai automaticamente no Piper.
Se nenhum modelo existir, o engine devolve 503 e o app degrada para a voz do navegador.

## Env
- `ZAEON_TTS_THREADS` (2) linhas de processamento por fala · `ZAEON_TTS_VAGAS` (2) falas ao mesmo tempo
- `KOKORO_LANG` (`p` = PT-BR), `ZAEON_TTS_DEFAULT` (`aura-f`), `ZAEON_TTS_MODELOS` (`/modelos`)
- `PIPER_VOICE_DIR`, `PIPER_VOICE` (reserva)

## Testes
```bash
.venv/bin/python -m pytest        # síntese mockada (não baixa modelos)
```
