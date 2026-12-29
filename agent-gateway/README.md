# Zaeon Agent Gateway

Serviço Python (FastAPI + arq) que hospeda **um único agente reproduzível por sessão de
usuário** — o assistente de pesquisa da Zaeon. Espelha a arquitetura do `zenith-warmer`
(transporte WhatsApp, observabilidade, worker) e pluga no gateway de IA da casa (modelos
locais + Claude) + RAG sobre as Salas de Pesquisa. Sem provedor de nuvem do Google desde dez/2026.

> Contexto e decisões: `../WHATSAPP_AGENT_PLAN.md` (§1–11) e `../SPRINT_VPS_PLAN.md`.

## O agente, em uma frase

Um agente **stateless no código, stateful nos dados**: cada sessão instancia o mesmo agente,
que carrega a memória do usuário (Salas de Pesquisa = RAG), o perfil (incl. tratamento de
gênero), o plano (Free/Plus) e os canais habilitados (WhatsApp só no Plus).

## Fluxo macro

```
Login (app)  ──▶  Onboarding engine  ──▶  Checa e-mail .edu  ──▶  Oferta Plus 30d (estudante)
                                                                      │
   Salas de Pesquisa (livros/resumos/trabalhos)  ── RAG (memória) ────┤
                                                                      ▼
        Frame de input (texto OU voz, sempre os dois)  ──▶  Agente (gateway)
                                                                      │
                       ┌──────────────────────────────────────────────┤
                       ▼                  ▼                 ▼          ▼
                 Busca internet     Busca avançada    Engine acadêmica  WhatsApp (Plus)
                 (SearXNG da casa)   (SearXNG, ciência)  (já existe)    (comando: "enviar p/ professor")
```

## IA: só a casa

- **Geração** → `LLMProvider` = `GatewayLLM` (`app/providers/llm/gateway.py`): o gateway da Zaeon
  (LiteLLM), que só serve os nossos modelos locais e o Claude. `MODELO_PADRAO` = `claude-haiku`.
- **Embeddings** → o Qwen3 da casa (`zaeon-local-embed`, 1024 dimensões), pelo mesmo gateway.
- **Busca internet / acadêmica** → `SearchProvider` = `SearxngSearch`: o SearXNG self-hosted
  (`SEARXNG_URL`). Sem ele, o turno segue sem resultados de busca.
- **Voz** → `SemVoz`: este serviço não transcreve nem fala; a voz da Zaeon é o motor local do app.

## Estrutura

```
app/
  core/config.py          Settings (gateway de IA, WhatsApp, Postgres+pgvector, Redis, planos)
  engines/
    brazilian_names.py    Gênero provável por nome BR → pronomes/tratamento (sobreponível)
    edu_eligibility.py    E-mail acadêmico BR → elegível ao trial Plus
    plans.py              Free/Plus + gate de features (WhatsApp = Plus)
    onboarding.py         Máquina de estados do primeiro contato
  providers/interfaces.py LLM / RAG / Search / Voice / Messaging (contratos)
  agent/                  (próximo) orquestrador da sessão + persona
tests/                    Lógica pura testada sem serviços externos
```

## Princípios travados

1. **Tratamento de gênero é um palpite, nunca um veredito** — `brazilian_names` retorna
   confiança e é **sempre** sobreponível pelo usuário; fallback é neutro.
2. **Voz é par do texto** — todo ponto de entrada de texto tem entrada de voz (`VoiceProvider`).
3. **Consentimento + disclosure** no WhatsApp (ver plano §2/§7).
4. **Provider-agnóstico** — trocar o modelo, o transporte de WhatsApp ou o banco vetorial
   sem tocar na lógica do agente.

## Rodar (depois da VPS)

Pontos de pausa (precisam de você): endereço e chave do gateway (GATEWAY_URL + GATEWAY_KEY), instância
Evolution acessível, Postgres com pgvector. Até lá, as engines de lógica pura rodam e têm teste.
