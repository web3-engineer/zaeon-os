# Variáveis de ambiente

Gerado de `.env.example` por `npm run docs:env`. Não edite à mão: mude o modelo e gere de novo (um teste compara os dois).

São 195 variáveis em 36 seções. Para instalar: copie `.env.example` para `.env`, preencha e nunca envie o arquivo preenchido ao repositório.

Marcadas como obrigatórias no modelo: `TOKEN_ENC_KEY`, `WHATSAPP_WEBHOOK_SECRET`, `GATEWAY_URL`, `SANDBOX_TOKEN`. As demais ligam uma parte do produto; o comentário diz qual.

## Banco (MongoDB Atlas)

| Variável | No modelo | Para que serve |
|---|---|---|
| `DATABASE_URL` | tem exemplo no modelo | Prisma usa DATABASE_URL; o código (Mongoose) usa MONGODB_URI. Aponte os dois para a MESMA connection string do Atlas. |
| `MONGODB_URI` | tem exemplo no modelo | Mesmo grupo de `DATABASE_URL`. |

## Auth (NextAuth)

| Variável | No modelo | Para que serve |
|---|---|---|
| `NEXTAUTH_URL` | tem exemplo no modelo | Endereço público do app. TEM que bater com o redirect URI do client Google, senão o login autentica e devolve o usuário no vazio. Em produção quem manda é a Variable APP_URL do repo (deploy.yml → NEXTAUTH_URL no compose). |
| `NEXTAUTH_SECRET` | tem exemplo no modelo | Mesmo grupo de `NEXTAUTH_URL`. |
| `GOOGLE_CLIENT_ID` | vazia no modelo | Mesmo grupo de `NEXTAUTH_URL`. |
| `GOOGLE_CLIENT_SECRET` | vazia no modelo | Mesmo grupo de `NEXTAUTH_URL`. |
| `NEXT_PUBLIC_CONVITES_ATIVOS` | vazia no modelo | Convites de CADASTRO (a porta fechada). Hoje o cadastro é aberto: quem chega entra com e-mail ou Google. O fluxo de convite continua inteiro no código — página, cards, código, pending_registrations — só que desligado. Para reabrir a porta fechada: "1". Não afeta convite de TURMA (/join/[token]) nem de COLABORAÇÃO (/c/[token]). |

## IA: só os modelos LOCAIS do nosso servidor e o Claude, pelo gateway (dez/2026)

| Variável | No modelo | Para que serve |
|---|---|---|
| `CLAUDE_MODELO_RAPIDO` | vazia no modelo | Não há mais credencial do Google (Vertex/Gemini), Hugging Face, Groq nem de outro provedor aqui. O login com Google continua (GOOGLE_CLIENT_ID/SECRET acima) — é só a entrada na conta, não IA. Os três degraus do Claude (lib/llm/modelos). Vazio = claude-haiku / claude-sonnet / claude-opus (grupos do gateway). |
| `CLAUDE_MODELO_PADRAO` | vazia no modelo | Mesmo grupo de `CLAUDE_MODELO_RAPIDO`. |
| `CLAUDE_MODELO_PROFUNDO` | vazia no modelo | Mesmo grupo de `CLAUDE_MODELO_RAPIDO`. |
| `SCHOLAR_MODEL` | vazia no modelo | Mesmo grupo de `CLAUDE_MODELO_RAPIDO`. |

## Anthropic

| Variável | No modelo | Para que serve |
|---|---|---|
| `ANTHROPIC_API_KEY` | vazia no modelo | A chave vive no .env do GATEWAY (infra/litellm.config.yaml lê os.environ/ANTHROPIC_API_KEY); o app não a usa direto. A IDE de Projetos escolhe Sonnet/Opus sozinha (lib/ai/router) e chama pelo gateway como o resto. |
| `VISAO` | vazia no modelo | Mesmo grupo de `ANTHROPIC_API_KEY`. |
| `VISAO_MODELO` | vazia no modelo | Mesmo grupo de `ANTHROPIC_API_KEY`. |
| `CYBER_IA_MODEL` | vazia no modelo | Mesmo grupo de `ANTHROPIC_API_KEY`. |
| `CYBER_IA_MODEL_RESERVA` | vazia no modelo | Mesmo grupo de `ANTHROPIC_API_KEY`. |
| `OCTA_MODELO_PADRAO` | vazia no modelo | Mesmo grupo de `ANTHROPIC_API_KEY`. |
| `OCTA_MODELO_FORTE` | vazia no modelo | Mesmo grupo de `ANTHROPIC_API_KEY`. |

## Cache / Rate-limit (Upstash Redis REST)

| Variável | No modelo | Para que serve |
|---|---|---|
| `UPSTASH_REDIS_REST_URL` | vazia no modelo | (sem comentário no modelo) |
| `UPSTASH_REDIS_REST_TOKEN` | vazia no modelo | (sem comentário no modelo) |

## Motor de voz neural (FastAPI; ver voice-engine/)

| Variável | No modelo | Para que serve |
|---|---|---|
| `VOICE_ENGINE_URL` | tem exemplo no modelo | É a ÚNICA voz da Zaeon (lib/voice/sintetizar): Kokoro em português, com o Piper dentro dele de reserva. Vozes: aura-f (feminina, padrão) e aura-m (masculina). Não há voz por serviço de fora. |
| `ZAEON_TTS_THREADS` | opcional (vem comentada) | Tetos do motor de voz (voice-engine/; docs/INFRA_SERVICOS.md, seção 7). Opcionais: o compose já traz 2 e 2. Linhas de processamento por fala (1–16). Mais que 3 numa máquina dividida deixa a voz MAIS lenta. |
| `ZAEON_TTS_VAGAS` | opcional (vem comentada) | Falas ao mesmo tempo (1–8); as outras esperam a vez. |

## Leitor de PDF (pdf-loader/; docs/INFRA_SERVICOS.md, seção 5)

| Variável | No modelo | Para que serve |
|---|---|---|
| `PDF_LOADER_URL` | vazia no modelo | Endereço do serviço; vazio = o site lê PDF só pelo pdf.js (sem OCR). No compose já vem apontado. |
| `PDF_LOADER_OCR` | padrão `1` | OCR de PDF escaneado, dentro do pdf-loader. Ligado por padrão; "0" desliga. |
| `PDF_LOADER_OCR_MAX_PAGINAS` | padrão `40` | Teto de páginas lidas por OCR num documento e segundos para o OCR terminar. |
| `PDF_LOADER_OCR_TIMEOUT` | padrão `45` | Mesmo grupo de `PDF_LOADER_OCR_MAX_PAGINAS`. |

## Microserviços de pesquisa (Omega Scholar)

| Variável | No modelo | Para que serve |
|---|---|---|
| `ABNT_SERVICE_URL` | vazia no modelo | (sem comentário no modelo) |
| `QUALITY_ENGINE_URL` | vazia no modelo | (sem comentário no modelo) |
| `SUGGESTION_FORGE_URL` | vazia no modelo | (sem comentário no modelo) |
| `OMEGA_SCHOLAR_PATH` | vazia no modelo | (sem comentário no modelo) |
| `SEMANTIC_SCHOLAR_API_KEY` | vazia no modelo | (sem comentário no modelo) |
| `UNPAYWALL_EMAIL` | vazia no modelo | (sem comentário no modelo) |
| `OPENALEX_API_KEY` | vazia no modelo | OpenAlex (busca de literatura + resumos por DOI). Sem chave, o pedido sai de um orçamento diário COMPARTILHADO pelo IP (esgota → 429 até meia-noite UTC). Chave gratuita em openalex.org. |

## YouTube (aba Vídeos da Sala de Estudos)

| Variável | No modelo | Para que serve |
|---|---|---|
| `YOUTUBE_API_KEY` | vazia no modelo | (sem comentário no modelo) |

## Sala Projetos: GitHub App + OAuth

| Variável | No modelo | Para que serve |
|---|---|---|
| `GITHUB_APP_ID` | vazia no modelo | (sem comentário no modelo) |
| `GITHUB_APP_SLUG` | vazia no modelo | (sem comentário no modelo) |
| `GITHUB_APP_CLIENT_ID` | vazia no modelo | (sem comentário no modelo) |
| `GITHUB_APP_CLIENT_SECRET` | vazia no modelo | (sem comentário no modelo) |
| `GITHUB_APP_PRIVATE_KEY` | vazia no modelo | (sem comentário no modelo) |
| `GITHUB_APP_INSTALLATION_ID` | vazia no modelo | (sem comentário no modelo) |
| `GITHUB_APP_CALLBACK_URL` | tem exemplo no modelo | (sem comentário no modelo) |
| `TOKEN_ENC_KEY` | **obrigatória** | Chave para criptografar tokens OAuth no banco (AES-GCM). 32 bytes em hex (openssl rand -hex 32) ou base64. OBRIGATÓRIA em produção: sem ela publicar/conectar GitHub falha fechado (sem fallback NEXTAUTH_SECRET). Trocar invalida os tokens salvos. |
| `PROJECTS_COURSE_GATE` | padrão `on` | Gate da sala Projetos por curso. "off" libera todos (super admin/plano sempre passam). |

## Deploy de projetos (Vercel) — opcional

| Variável | No modelo | Para que serve |
|---|---|---|
| `VERCEL_TOKEN` | vazia no modelo | (sem comentário no modelo) |
| `VERCEL_TEAM_ID` | vazia no modelo | (sem comentário no modelo) |

## Realtime alternativo (Pusher) — opcional

| Variável | No modelo | Para que serve |
|---|---|---|
| `PUSHER_APP_ID` | vazia no modelo | (sem comentário no modelo) |
| `PUSHER_SECRET` | vazia no modelo | (sem comentário no modelo) |
| `NEXT_PUBLIC_PUSHER_KEY` | vazia no modelo | (sem comentário no modelo) |
| `NEXT_PUBLIC_PUSHER_CLUSTER` | vazia no modelo | (sem comentário no modelo) |

## IPFS (Pinata) — opcional

| Variável | No modelo | Para que serve |
|---|---|---|
| `NEXT_PUBLIC_PINATA_JWT` | vazia no modelo | (sem comentário no modelo) |

## Credenciais soulbound na Solana (Crossmint + Helius) — opcional

| Variável | No modelo | Para que serve |
|---|---|---|
| `SOLANA_NETWORK` | padrão `devnet` | Sem estas chaves a camada DEGRADA: a conquista do aluno segue e a Credential fica "error". devnet = Crossmint STAGING (staging.crossmint.com) + Helius devnet. mainnet = só troca env/keys. |
| `CROSSMINT_SERVER_KEY` | vazia no modelo | Server-side API key da Crossmint (console → API keys → server, scopes nfts.create + nfts.read). |
| `CROSSMINT_COLLECTION_ID` | vazia no modelo | Coleção Solana (Bubblegum cNFT) da Crossmint — credenciais comuns (skill/work/course). |
| `CROSSMINT_COLLECTION_ID_NT` | vazia no modelo | (Opcional) coleção token-2022 non-transferable p/ certificação de mentor (alto valor). Vazio → usa CROSSMINT_COLLECTION_ID com mint não comprimido. |
| `HELIUS_API_KEY` | vazia no modelo | Helius (DAS API) — leitura on-chain do mural / prova de posse. Vazio → mural sem selo "verificada". |

## Núcleo interno

| Variável | No modelo | Para que serve |
|---|---|---|
| `CORE_API_KEY` | vazia no modelo | (sem comentário no modelo) |

## Flags / runtime

| Variável | No modelo | Para que serve |
|---|---|---|
| `NEXT_PUBLIC_RUNTIME_MODE` | padrão `container` | Modo de runtime: "container" (VPS persistente — voz neural no servidor, RAG pesado, teto de tokens maior) ou "vercel" (modo leve/serverless). No VPS use container. Default do código já é container. |
| `NEXT_PUBLIC_TTS_SERVER` | opcional (vem comentada) | Overrides finos (opcionais) — cada um aceita on/off e sobrepõe o default do modo: |
| `NEXT_PUBLIC_HEAVY_RAG` | opcional (vem comentada) | Mesmo grupo de `NEXT_PUBLIC_TTS_SERVER`. |
| `NEXT_PUBLIC_WHATSAPP` | opcional (vem comentada) | Mesmo grupo de `NEXT_PUBLIC_TTS_SERVER`. |
| `NEXT_PUBLIC_FEATURE_PAST_RESEARCH_CHAT` | padrão `on` | Mesmo grupo de `NEXT_PUBLIC_TTS_SERVER`. |
| `NEXT_PUBLIC_SUPER_ADMIN_EMAILS` | vazia no modelo | Admin supremo por env (além dos fundadores no código). Sua conta entra sem convite e com todos os poderes. Aceita 1 ou várias separadas por vírgula. Ex.: "voce@gmail.com". |
| `PORT` | padrão `3000` | Mesmo grupo de `NEXT_PUBLIC_SUPER_ADMIN_EMAILS`. |

## Mentor no WhatsApp (docs/WHATSAPP_MENTOR.md)

| Variável | No modelo | Para que serve |
|---|---|---|
| `WHATSAPP_PLATFORM_PHONE` | vazia no modelo | Número da PLATAFORMA (E.164). O QR do perfil é wa.me deste número com CONECTAR-&lt;código>. |
| `WHATSAPP_WEBHOOK_SECRET` | **obrigatória** | Segredo do inbound (/api/whatsapp/webhook): header x-whatsapp-secret OU ?token=. Obrigatório. |
| `WHATSAPP_INTERNAL_TOKEN` | tem exemplo no modelo | Token das rotas internas (/api/whatsapp/send e /dispatch) + tick do scheduler (server.js). |
| `WHATSAPP_PROVIDER` | padrão `log` | Sender de saída: "bridge" (chip da ChipFlow via Redis Streams wa:cmd/wa:evt) \| "evolution" (instância única no Evolution API) \| "disparos" (legado, ver handoff v3 §8) \| "log". |
| `CHIPFLOW_BRIDGE_REDIS_URL` | vazia no modelo | Bridge (handoff v3 §1.2). NUNCA cai no REDIS_URL — ele é o broker do BullMQ e não tem wa:evt. |
| `BRIDGE_REDIS_URL` | vazia no modelo | Mesmo grupo de `CHIPFLOW_BRIDGE_REDIS_URL`. |
| `NUM_SHARDS` | padrão `1` | Mesmo grupo de `CHIPFLOW_BRIDGE_REDIS_URL`. |
| `BRIDGE_INSTANCE_ID` | vazia no modelo | Mesmo grupo de `CHIPFLOW_BRIDGE_REDIS_URL`. |
| `BRIDGE_TIMEOUT_MS` | padrão `30000` | Mesmo grupo de `CHIPFLOW_BRIDGE_REDIS_URL`. |
| `EVOLUTION_URL` | vazia no modelo | Mesmo grupo de `CHIPFLOW_BRIDGE_REDIS_URL`. |
| `EVOLUTION_INSTANCE` | vazia no modelo | Mesmo grupo de `CHIPFLOW_BRIDGE_REDIS_URL`. |
| `EVOLUTION_API_KEY` | vazia no modelo | Mesmo grupo de `CHIPFLOW_BRIDGE_REDIS_URL`. |
| `DISPAROS_URL` | vazia no modelo | Mesmo grupo de `CHIPFLOW_BRIDGE_REDIS_URL`. |
| `DISPAROS_API_KEY` | vazia no modelo | Mesmo grupo de `CHIPFLOW_BRIDGE_REDIS_URL`. |
| `DISPAROS_SEND_PATH` | tem exemplo no modelo | Mesmo grupo de `CHIPFLOW_BRIDGE_REDIS_URL`. |
| `WHATSAPP_OPEN_TO_ALL` | padrão `0` | Gate: WhatsApp = Plus. "1" abre pra todos (decisão do dono). |
| `WHATSAPP_DISPATCH_EVERY_MIN` | padrão `15` | Scheduler dos disparos (server.js): a cada N min; "0" em WHATSAPP_DISPATCH desliga. |
| `WHATSAPP_DISPATCH` | padrão `1` | Mesmo grupo de `WHATSAPP_DISPATCH_EVERY_MIN`. |

## Infra do compose (agent-gateway)

| Variável | No modelo | Para que serve |
|---|---|---|
| `POSTGRES_PASSWORD` | tem exemplo no modelo | (sem comentário no modelo) |
| `GRAFANA_PASSWORD` | tem exemplo no modelo | (sem comentário no modelo) |

## Proxy/HTTPS (Caddy)

| Variável | No modelo | Para que serve |
|---|---|---|
| `BETA_DOMAIN` | tem exemplo no modelo | Hostnames que o Caddy serve, separados por vírgula (SEM espaço). Todos precisam ter A record apontando pra VPS: 75.119.140.97. O endereço provisório (sslip.io) fica na lista de propósito — enquanto o DNS do domínio novo propaga, o site continua no ar. Em produção quem manda é o deploy.yml (env BETA_DOMAIN / Variable do repo). |
| `ACME_EMAIL` | tem exemplo no modelo | Mesmo grupo de `BETA_DOMAIN`. |

## Cartolina (coworking / memória da Sala de Estudos) — tudo OFF por padrão

| Variável | No modelo | Para que serve |
|---|---|---|
| `CARTOLINA_MEMORIA` | opcional (vem comentada) | (sem comentário no modelo) |
| `NEXT_PUBLIC_CARTOLINA_MEMORIA` | opcional (vem comentada) | (sem comentário no modelo) |
| `CARTOLINA_COWORK` | opcional (vem comentada) | (sem comentário no modelo) |

## TCC cross-sala (Estudos cria/edita · Pesquisa lapida) — OFF por padrão

| Variável | No modelo | Para que serve |
|---|---|---|
| `TCC_CROSS` | opcional (vem comentada) | (sem comentário no modelo) |
| `NEXT_PUBLIC_TCC_CROSS` | opcional (vem comentada) | (sem comentário no modelo) |
| `DOC_POR_SECAO` | opcional (vem comentada) | # o card do TCC na cartolina precisa também de CARTOLINA_MEMORIA=1 DOCUMENTO COMPLETO (F2 de docs/PLANO_DOCUMENTO_COMPLETO.md) — OFF por padrão Hoje o gerador pede UM JSON de 8 campos e preenche 3 das 6 seções do TCC: REFERENCIAL TEÓRICO, RESULTADOS E DISCUSSÃO e CONCLUSÃO não têm caminho de código que as escreva, e as subseções saem vazias em 100% dos documentos. Com a flag, passa a ser UMA CHAMADA POR SEÇÃO, com o  |
| `NEXT_PUBLIC_CHAT_UNICO` | opcional (vem comentada) | CHAT ÚNICO — a Sala de Pesquisa vira o "Modo pesquisa" do chat da Aura; vários trabalhos por conversa no editor |
| `CHAT_UNICO` | opcional (vem comentada) | Mesmo grupo de `NEXT_PUBLIC_CHAT_UNICO`. |
| `NEXT_PUBLIC_BLUEPRINT_PRATICO` | opcional (vem comentada) | BLUEPRINT PRÁTICO (Sala de Estudos — lib/blueprint; depende de ESTUDO_GATEKEEPER=1 pra criar os estudos): |
| `BLUEPRINT_PRATICO` | opcional (vem comentada) | Mesmo grupo de `NEXT_PUBLIC_BLUEPRINT_PRATICO`. |
| `GITHUB_TOKEN` | opcional (vem comentada) | Mesmo grupo de `NEXT_PUBLIC_BLUEPRINT_PRATICO`. |
| `NEXT_PUBLIC_VIDEO_DOC` | opcional (vem comentada) | VÍDEO DO DOCUMENTO (lib/videodoc): vídeo com a Zaeon holograma. Na biblioteca e no chat aparece sozinho; o card na prancha do blueprint só existe com o blueprint ligado. Ligado por padrão no compose; 0 = desligar numa emergência. |
| `VIDEO_DOC` | opcional (vem comentada) | Mesmo grupo de `NEXT_PUBLIC_VIDEO_DOC`. |
| `NEXT_PUBLIC_CARTOLINA_COWORK` | opcional (vem comentada) | Mesmo grupo de `NEXT_PUBLIC_VIDEO_DOC`. |
| `CADERNO_ENABLED` | opcional (vem comentada) | Mesmo grupo de `NEXT_PUBLIC_VIDEO_DOC`. |
| `NEXT_PUBLIC_CADERNO_ENABLED` | opcional (vem comentada) | Mesmo grupo de `NEXT_PUBLIC_VIDEO_DOC`. |

## Projetos / Zaeon Code — ESCONDIDO por padrão (código intacto)

| Variável | No modelo | Para que serve |
|---|---|---|
| `NEXT_PUBLIC_PROJETOS` | opcional (vem comentada) | (sem comentário no modelo) |

## Chat da Aura retomável (Fase 3) — OFF por padrão

| Variável | No modelo | Para que serve |
|---|---|---|
| `CHAT_BG` | opcional (vem comentada) | (sem comentário no modelo) |
| `CHAT_WORKER_CONCURRENCY` | opcional (vem comentada) | (sem comentário no modelo) |

## Escritório coworking (canal humano+agente) · gateway de agentes · avatares — TODAS off por

| Variável | No modelo | Para que serve |
|---|---|---|
| `NEXT_PUBLIC_UNIFIED_RESEARCH_ROOM` | vazia no modelo | (sem comentário no modelo) |
| `NEXT_PUBLIC_ESCRITORIO_COWORK` | vazia no modelo | (sem comentário no modelo) |
| `NEXT_PUBLIC_AGENTS_ADMIN` | vazia no modelo | (sem comentário no modelo) |
| `NEXT_PUBLIC_AGENT_AVATARS` | vazia no modelo | (sem comentário no modelo) |
| `CANAL_QUEUE` | vazia no modelo | (sem comentário no modelo) |
| `CANAL_WORKER` | vazia no modelo | (sem comentário no modelo) |

## Gateway de LLM — OBRIGATÓRIO: toda a IA de texto sai por ele (modelos locais + Claude)

| Variável | No modelo | Para que serve |
|---|---|---|
| `GATEWAY_URL` | **obrigatória** | (sem comentário no modelo) |
| `GATEWAY_MASTER_KEY` | vazia no modelo | (sem comentário no modelo) |
| `LITELLM_DATABASE_URL` | vazia no modelo | (sem comentário no modelo) |
| `LITELLM_PG_PASSWORD` | vazia no modelo | (sem comentário no modelo) |
| `LITELLM_IMAGE_TAG` | vazia no modelo | (sem comentário no modelo) |
| `LITELLM_SALT_KEY` | vazia no modelo | (sem comentário no modelo) |
| `CONTABO_LLM_URL` | vazia no modelo | Gateway LOCAL da Zaeon (Contabo: LiteLLM → Ollama/TEI, só na tailnet). Ver docs/RUNBOOK_MODELOS_CONTABO.md. Gateway da VPS → modelos da Contabo (grupos zaeon-local-* em infra/litellm.config.yaml), pela tailnet. |
| `CONTABO_LLM_KEY` | vazia no modelo | Mesmo grupo de `CONTABO_LLM_URL`. |
| `LOCAL_LLM_URL` | vazia no modelo | Mesmo grupo de `CONTABO_LLM_URL`. |
| `AI_FORCE_LOCAL` | vazia no modelo | Mesmo grupo de `CONTABO_LLM_URL`. |
| `GATEWAY_KEY_DEFAULT` | vazia no modelo | Mesmo grupo de `CONTABO_LLM_URL`. |
| `GATEWAY_KEY_AURA` | opcional (vem comentada) | Virtual key POR AGENTE (PR-G2): nome = GATEWAY_KEY_ + agentKey em MAIÚSCULO com "-"/"." → "_". Gerar com scripts/gateway-keys.mjs (idempotente por alias; budget diário em USD; TTL 90d). Agente sem key → GATEWAY_KEY_DEFAULT. |
| `GATEWAY_KEY_ENG_COMPUTACAO` | opcional (vem comentada) | Mesmo grupo de `GATEWAY_KEY_AURA`. |

## Chores — tarefas pequenas de agente no modelo local (Fatia 7, C8) — TUDO off por padrão

| Variável | No modelo | Para que serve |
|---|---|---|
| `CHORES_QUEUE` | vazia no modelo | (sem comentário no modelo) |
| `CHORES_WORKER` | vazia no modelo | (sem comentário no modelo) |
| `CHORES_WORKER_CONCURRENCY` | padrão `2` | (sem comentário no modelo) |
| `RAG_QUEUE` | vazia no modelo | (sem comentário no modelo) |
| `RAG_WORKER` | vazia no modelo | (sem comentário no modelo) |
| `RAG_EMBED_MODELO_PERGUNTA` | vazia no modelo | (sem comentário no modelo) |
| `RAG_EMBED_MODELO_LOTE` | vazia no modelo | (sem comentário no modelo) |
| `MEMORIA_EMBED_MODELO` | vazia no modelo | (sem comentário no modelo) |
| `RAG_PG_URL` | vazia no modelo | (sem comentário no modelo) |
| `CHORE_POSTS_DIA` | padrão `10` | (sem comentário no modelo) |
| `LEITOR_PROXY_URL` | vazia no modelo | Leitor (G6): o único caminho de chore para a internet — container leitor-proxy, SEM credencial (perfil compose "chores"). |
| `LEITOR_ALLOW` | tem exemplo no modelo | Mesmo grupo de `LEITOR_PROXY_URL`. |
| `LEITOR_MAX_BYTES` | padrão `1048576` | Mesmo grupo de `LEITOR_PROXY_URL`. |
| `TOKEN_LEDGER` | vazia no modelo | Mesmo grupo de `LEITOR_PROXY_URL`. |
| `AGENT_TETO_ENFORCE` | vazia no modelo | Mesmo grupo de `LEITOR_PROXY_URL`. |
| `NEXT_PUBLIC_MENTORES_TAB` | vazia no modelo | Mesmo grupo de `LEITOR_PROXY_URL`. |

## Avatares vivos dos agentes (docs/AVATARES_VIVOS.md)

| Variável | No modelo | Para que serve |
|---|---|---|
| `NEXT_PUBLIC_AVATAR_ENGINE` | vazia no modelo | Geração de imagem de avatar: DESLIGADA desde dez/2026 (lib/studio/imagen) — não há modelo de imagem na casa. Motor no cliente: vazio = Live2D quando o manifesto do agente tem modelo PRÓPRIO, senão sprite \| "sprite" força sprites |
| `NEXT_PUBLIC_LIVE2D_CORE_URL` | vazia no modelo | Mesmo grupo de `NEXT_PUBLIC_AVATAR_ENGINE`. |
| `NEXT_PUBLIC_LIVE2D_PIXI_URL` | vazia no modelo | Mesmo grupo de `NEXT_PUBLIC_AVATAR_ENGINE`. |
| `NEXT_PUBLIC_LIVE2D_LIB_URL` | vazia no modelo | Mesmo grupo de `NEXT_PUBLIC_AVATAR_ENGINE`. |

## AURA (economia de reputação: ledger AuraEvent + credencial acadêmica) — OFF por padrão

| Variável | No modelo | Para que serve |
|---|---|---|
| `NEXT_PUBLIC_LOUNGE_3D` | vazia no modelo | (sem comentário no modelo) |
| `MAP_HARNESS` | vazia no modelo | (sem comentário no modelo) |
| `NEXT_PUBLIC_CYBER_AVATAR_GLB` | vazia no modelo | (sem comentário no modelo) |
| `NEXT_PUBLIC_CYBER_LANDMARKS` | vazia no modelo | (sem comentário no modelo) |
| `CYBER_QG_EMAILS` | vazia no modelo | (sem comentário no modelo) |
| `NEXT_PUBLIC_MAP_HARNESS` | vazia no modelo | (sem comentário no modelo) |
| `ESTUDO_GATEKEEPER` | vazia no modelo | (sem comentário no modelo) |
| `AURA_ECONOMY` | vazia no modelo | (sem comentário no modelo) |
| `NEXT_PUBLIC_AURA_ECONOMY` | vazia no modelo | (sem comentário no modelo) |

## Octa Code — Pack Sinistro (docs/HANDOFF_OCTA_CODE_PACK.md)

| Variável | No modelo | Para que serve |
|---|---|---|
| `NEXT_PUBLIC_OCTA_CODE` | vazia no modelo | (sem comentário no modelo) |
| `OCTA_VAULT_KEY` | vazia no modelo | (sem comentário no modelo) |
| `OCTA_QUEUE` | vazia no modelo | O Octa usa o MESMO gateway da infra (GATEWAY_URL/GATEWAY_MASTER_KEY acima) e os degraus do Claude do app (CLAUDE_MODELO_*), além do modelo local de código. Turno do agente Octa (fluxo landing) em job BullMQ. Sem estas, roda inline no processo web. |
| `OCTA_WORKER` | vazia no modelo | Mesmo grupo de `OCTA_QUEUE`. |
| `OCTA_WORKER_CONCURRENCY` | vazia no modelo | Mesmo grupo de `OCTA_QUEUE`. |
| `OCTA_CRON_SECRET` | vazia no modelo | Mesmo grupo de `OCTA_QUEUE`. |

## Canais do mundo real (docs/PLANO_AGENTES_MUNDO_REAL.md)

| Variável | No modelo | Para que serve |
|---|---|---|
| `CANAIS_EXTERNOS` | vazia no modelo | Agentes da Zaeon no Instagram / X / LinkedIn. Decisão do dono ("Opção A"): UMA conta institucional por rede, com os agentes ASSINANDO o post — não é uma conta por agente. O WhatsApp NÃO entra aqui: continua por agente em `AgentChannel` (chip via ChipFlow). F0 = contrato + model `CanalSocial`; nenhuma rede está ligada ainda. O token de cada rede NUNCA vem destas envs: `CanalSocial.tokenRef` guarda o NOME da env/secret |
| `CANAIS_AUTO_PUBLICAR` | vazia no modelo | Mesmo grupo de `CANAIS_EXTERNOS`. |

## Octa — trava de segredo (lib/octa/noPii): código sai, credencial não

| Variável | No modelo | Para que serve |
|---|---|---|
| `OCTA_NO_PII` | vazia no modelo | Pré-requisito do HF-GPU (portão 4 do handoff): o Octa é uso interno e pode mandar o CÓDIGO do projeto pra provedor externo, menos `.env`, chaves, tokens e credenciais. camada 1 (por caminho) → octa_ler/octa_buscar/octa_listar recusam arquivo de segredo. Vale pra TODO provedor (Google e Contabo incluídos). `.env.example` continua liberado de propósito (o agente precisa dos NOMES das variáveis). camada 2 (por conteúdo) |
| `OCTA_MODELOS_TERCEIROS` | vazia no modelo | Mesmo grupo de `OCTA_NO_PII`. |

## Busca de livros (harness: intenção buscar_livro, lib/livros/busca.ts)

| Variável | No modelo | Para que serve |
|---|---|---|
| `GOOGLE_BOOKS_API_KEY` | vazia no modelo | Opcional. Sem ela o Google Books usa a cota anônima compartilhada (estoura fácil — a busca segue nas outras fontes: OpenStax, Project Gutenberg, Open Library/Internet Archive). Chave grátis no Google Cloud (API "Books API"), restrita a essa API. |

## Disparos da Zaeon no WhatsApp (lib/whatsapp/zaeon)

| Variável | No modelo | Para que serve |
|---|---|---|
| `DISPAROS_NOME_OCULTO` | opcional (vem comentada) | O nome do aluno NÃO vai ao modelo: é trocado por um apelido antes e reposto na mensagem que ele recebe. |
| `DISPAROS_SEM_HISTORICO` | opcional (vem comentada) | Mesmo grupo de `DISPAROS_NOME_OCULTO`. |
| `SCHOLAR_WORKER` | opcional (vem comentada) | Mesmo grupo de `CHAT_BG`. |
| `FEEDBACK_SAL` | opcional (vem comentada) | Sal do hash do aluno nos votos 👍/👎 do chat (ficam só no nosso banco, anonimizados). |
| `POOL_PUBLICO` | opcional (vem comentada) | (sem comentário no modelo) |

## ORQUESTRA: a Zaeon decide QUEM trabalha (lib/orquestra · docs/ORQUESTRA.md)

| Variável | No modelo | Para que serve |
|---|---|---|
| `ORQUESTRA` | opcional (vem comentada) | off (padrão) = só a Aura, byte a byte · sombra = decide e LOGA "[orquestra]" sem trocar o motor · on = orquestra. Motor longo só roda no worker do chat (CHAT_BG=1); no caminho inline (60 s) é sempre a Aura. |
| `ORQ_AUTOMATICO` | opcional (vem comentada) | Quem trabalha: o CLAUDE, pelo gateway da casa (GATEWAY_URL + GATEWAY_KEY_* / GATEWAY_MASTER_KEY) — nenhuma chave de laboratório de fora. Motores: claude-profundo (Opus) · claude-folego (Sonnet, mais passos) · claude-agil (Haiku) · claude-enxame (Sonnet orquestra subagentes Haiku) · enxame-misto (Opus orquestra Sonnet + Haiku). |
| `ORQ_SORTEIO` | opcional (vem comentada) | Grupos do gateway por modelo (padrão: os de lib/llm/modelos): ORQ_MODELO_OPUS · ORQ_MODELO_SONNET · ORQ_MODELO_HAIKU Pensamento: ORQ_ESFORCO=low\|medium\|high (padrão medium; 0 não manda o campo) · ORQ_FOLGA_PENSAMENTO=8000 (tokens além da resposta) Roteamento: ORQ_PLANO_MINIMO=pro · ORQ_SUBAGENTES_PRO=4 · ORQ_SUBAGENTES_MAX=12 · ORQ_MAX_SIMULTANEAS=2 (por processo) ORQ_PREFERENCIA_ENXAME=claude-enxame,enxame-misto · O |
| `ORQ_MOTOR` | opcional (vem comentada) | Mesmo grupo de `ORQ_SORTEIO`. |
| `ORQ_MODELO_VERIFICADOR` | opcional (vem comentada) | Prazos/tetos: ORQ_PRAZO_PROFUNDO_MS=240000 · ORQ_PRAZO_ENXAME_MS=480000 (teto 12 min, abaixo do reaper) · ORQ_MAX_FERRAMENTAS=80 · ORQ_TIMEOUT_CHAMADA_MS=180000 · ORQ_ENXAME_CONCORRENCIA=6 Verificador global (MiroThinker-H1): ligado no MAX; ORQ_VERIFICADOR=0 desliga, =1 liga pra todos. |
| `ORQ_MOTORES_HTTP` | opcional (vem comentada) | Enxame misto: ORQ_ORQUESTRADOR_MISTO=claude-opus,claude-sonnet · ORQ_TRABALHADORES_MISTOS=claude-sonnet,claude-haiku Motores Python (research-engine, contrato /motor/v1): RESEARCH_ENGINE_URL=http://research-engine:8002 |
| `ORQUESTRA_CONSOLE_TOKEN` | opcional (vem comentada) | Lembrete: um enxame segura um slot do CHAT_WORKER_CONCURRENCY (padrão 4) por minutos — suba junto se ligar pra muitos. Console interno Zaeon Hermes (app macOS · docs/HERMES_ZAEON.md): Bearer das rotas /api/admin/orquestra/*. ≥ 32 caracteres (ex.: openssl rand -hex 32). Vazio = só super-admin logado acessa. ORQ_TRILHA=0 desliga a gravação das tarefas. |
| `APP_LOGIN` | vazia no modelo | Ponte de login do app de computador (apps/desktop, lib/auth/appLogin.ts): com 1, existem a página /entrar-no-app, a rota /api/auth/app/codigo e o provedor "app" do NextAuth. Vazio ou 0 = desligada (nada disso existe). |
| `AVISOS_DE_FORA_URL` | opcional (vem comentada) | Avisos para fora (webhooks): com os dois primeiros, o fim de cada turno do chat manda um POST assinado (X-Zaeon-Assinatura) para o endereço. Só forma (agente, duração), nunca o texto da conversa. Vazio = nada sai. |
| `AVISOS_DE_FORA_SEGREDO` | opcional (vem comentada) | Mesmo grupo de `AVISOS_DE_FORA_URL`. |
| `AVISOS_DE_FORA_TIPOS` | opcional (vem comentada) | Mesmo grupo de `AVISOS_DE_FORA_URL`. |
| `FERRAMENTAS_DESLIGADAS` | opcional (vem comentada) | Chave de emergência do agente: tudo entra ligado; estas listas TIRAM uma peça do ar sem mexer no código. Ferramentas: nomes separados por vírgula (mcp:conector:* desliga o conector inteiro); vale no turno seguinte. Skills: nomes das skills da casa; vale quando o servidor reinicia. O painel Componentes do admin mostra o estado. |
| `SKILLS_DESLIGADAS` | opcional (vem comentada) | Mesmo grupo de `FERRAMENTAS_DESLIGADAS`. |

## Sandbox de código (services/sandbox-codigo): onde a agente roda Python (tool executar_codi

| Variável | No modelo | Para que serve |
|---|---|---|
| `SANDBOX_URL` | vazia no modelo | Endereço do serviço. No compose o padrão já é http://sandbox-porta:8790 (a porta de mão única até o sandbox); vazio = a agente não roda código. |
| `SANDBOX_TOKEN` | **obrigatória** | Só é obrigatório quando o sandbox roda em OUTRO servidor (fora da rede interna do compose). |
| `SANDBOX_TEMPO_S` | vazia no modelo | Teto de tempo de uma rodada, em segundos (padrão 20). |
| `SANDBOX_SESSOES` | vazia no modelo | Caderno: quantas pessoas guardam variáveis entre rodadas ao mesmo tempo (padrão 3; 0 desliga o caderno). |
| `SANDBOX_SESSAO_TTL_S` | vazia no modelo | Caderno: segundos parado até ser apagado (padrão 600). |

## Compilador de LaTeX (services/latex): gera o PDF de um .tex (tool compilar_latex e botão "

| Variável | No modelo | Para que serve |
|---|---|---|
| `LATEX_URL` | tem exemplo no modelo | Endereço do serviço: a porta de mão única até o compilador. Deixe como está; vazio = a casa não compila LaTeX. |
| `LATEX_TOKEN` | vazia no modelo | Opcional. Só precisa quando o compilador roda em OUTRO servidor (fora da rede interna do compose), e aí o endereço tem de ser https. |
| `LATEX_TEMPO_S` | vazia no modelo | Teto de tempo de uma compilação, em segundos (padrão 45). |
| `LATEX_VAGAS` | vazia no modelo | Quantos documentos compilam ao mesmo tempo (padrão 2). |
| `SANDBOX_PYPI_URL` | opcional (vem comentada) | Pacote a pedido: endereço do proxy do PyPI (services/pypi-proxy). No compose o padrão já é http://pypi-proxy:8791; definir VAZIO no .env do servidor desliga a instalação de pacote. |
| `PYPI_MAX_MB` | vazia no modelo | Proxy do PyPI: maior pacote que ele entrega, em MB (padrão 120). |
| `PYPI_PERMITIDOS` | vazia no modelo | Proxy do PyPI: vazio = qualquer pacote. Com nomes separados por vírgula, só esses são atendidos (fecha o pedido de nome arbitrário a pypi.org; ver docs/INFRA_SERVICOS.md). |
| `AGENTE_ESCRITA` | opcional (vem comentada) | Navegador do agente: clicar e digitar entram ligados (só age a sessão que a pessoa abriu para isso). 0 desliga. |
