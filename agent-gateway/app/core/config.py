"""Settings do agent-gateway (Pydantic). Nunca ler env direto — sempre via `settings`.

Obrigatórios em runtime: SECRET_KEY, DATABASE_URL. Gateway/transporte são opcionais
até o deploy (pontos de pausa: GATEWAY_URL/GATEWAY_KEY + adapter de WhatsApp na VPS).
"""
from __future__ import annotations

from functools import lru_cache
from typing import Optional

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # núcleo
    SECRET_KEY: str = "dev-placeholder-change-me-min-16"
    DATABASE_URL: str = "postgresql+asyncpg://zaeon:zaeon@localhost/zaeon_agent"
    REDIS_URL: str = "redis://localhost:6379/0"

    # IA: só o gateway da casa (LiteLLM → modelos locais + Claude). Sem credencial de nuvem.
    GATEWAY_URL: Optional[str] = None             # ex.: http://litellm:4000 (com ou sem /v1)
    GATEWAY_KEY: Optional[str] = None             # virtual key do gateway deste serviço
    GATEWAY_TIMEOUT_S: float = 60.0
    MODELO_PADRAO: str = "claude-haiku"           # grupo do gateway (WhatsApp = respostas curtas)
    MODELO_FORTE: str = "claude-sonnet"
    MAX_TOKENS_RESPOSTA: int = 2048
    EMBEDDING_MODEL: str = "zaeon-local-embed"    # o Qwen3 da casa
    # O Qwen3 devolve 1024 dimensões. A coluna pgvector (app/db/models.py) ainda é 1536, do
    # modelo antigo: migrar a coluna e reindexar ANTES de ligar o cérebro deste serviço.
    EMBEDDING_DIM: int = 1024

    # Busca: o SearXNG da casa (vazio = sem busca na web)
    SEARXNG_URL: Optional[str] = None
    SEARXNG_TIMEOUT_S: float = 12.0

    # WhatsApp transport — PRIMÁRIO: whatsmeow adapter (ver ADR-001).
    WHATSMEOW_ADAPTER_URL: Optional[str] = None   # operator HTTP (lifecycle), :9091
    BRIDGE_REDIS_URL: str = "redis://localhost:6380/0"  # barramento wa:cmd / wa:evt
    BRIDGE_N_SHARDS: int = 1                       # = NUM_SHARDS de TODA a frota de adapters
    WA_INBOUND_STREAM: str = "wa:evt"              # de onde o worker consome inbound

    # proxy (só em escala — ver ADR-001 Decisão 3). Reusa o proxy_service do warmer.
    PROXY_ENABLED: bool = False
    PROXY_REGION: str = "BR"

    # API interna do app Zaeon (Next.js) — perfil/plano do usuário p/ o agente
    ZAEON_INTERNAL_URL: Optional[str] = None
    ZAEON_INTERNAL_TOKEN: Optional[str] = None

    # Bridge fino do Mentor no WhatsApp (docs/WHATSAPP_MENTOR.md): /webhook/wa → app.
    # O cérebro é o harness do app; aqui só transporte. Segredo = o mesmo do app.
    ZAEON_WEBHOOK_URL: str = "http://web:3000/api/whatsapp/webhook"
    WHATSAPP_WEBHOOK_SECRET: Optional[str] = None

    # Evolution evogo — LEGADO/fallback (deprecado; ver ADR-001 Decisão 1)
    EVO_URL: Optional[str] = None
    EVO_API_KEY: Optional[str] = None

    # planos
    STUDENT_TRIAL_DAYS: int = 30

    # custo/escala
    CONTEXT_CACHE_ENABLED: bool = True


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
