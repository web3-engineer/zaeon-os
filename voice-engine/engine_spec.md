# Voice Engine — contrato (porta 8004)

Serviço FastAPI de voz: **Kokoro-82M em ONNX** (voz padrão) com **Piper** de reserva. Roda só em CPU, sem PyTorch,
com os modelos dentro da imagem. O site chama por `VOICE_ENGINE_URL` (`lib/voice/sintetizar.ts`).
Instalação, versões e mudança de servidor: `docs/INFRA_SERVICOS.md`, seção 7.

## Endpoints

### `GET /health`
```json
{ "status": "ok", "voice": "aura-f", "threads": 2, "vagas": 2 }
```
`status` é `aquecendo` até o Kokoro carregar. Se a carga falhar, responde `503` (o contêiner fica `unhealthy`).

### `GET /voices`
`{ "voices": [{ "id", "label", "gender", "lang", "tier" }], "default": "aura-f" }`

### `POST /synthesize`
```json
{ "text": "Texto a falar (1..4000 caracteres)", "voice": "aura-f" }
```
- `text` (obrigatório): texto já limpo (sem markdown).
- `voice` (opcional): `aura-f` (Kokoro `pf_dora`), `aura-m` (Kokoro `pm_alex`), `natural-br` (Piper). Desconhecida = a padrão.

Resposta `200`: `{ "audio_base64": "<WAV 24 kHz, mono, 16 bits>", "mime": "audio/wav", "voice": "aura-f" }`

Erros: `400` texto vazio · `422` pedido inválido · `503` nenhum modelo de voz · `500` falha ao falar.

## Variáveis
- `ZAEON_TTS_THREADS` (padrão 2, 1–16): linhas de processamento por fala.
- `ZAEON_TTS_VAGAS` (padrão 2, 1–8): falas ao mesmo tempo; as outras esperam a vez.
- `ZAEON_TTS_DEFAULT` (padrão do compose `aura-f`), `ZAEON_TTS_SPEED` (1.0), `KOKORO_LANG` (`p` = pt-BR).
- `ZAEON_TTS_MODELOS` (`/modelos`): pasta do `kokoro.onnx` e do `kokoro-voices.bin`.
- `PIPER_VOICE_DIR`, `PIPER_VOICE`: a voz de reserva.
