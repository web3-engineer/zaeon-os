# Cruzamento A — catalogue categories 1–6 × Zaeon code

Method: read-only grep/read of `lib`, `app`, `components`, `services`, `infra`, `scripts`, `.claude/skills`, `prisma/schema.prisma`, `package.json`, plus the Python services (`agent-gateway`, `research-engine`, `quality-engine`, `suggestion-forge`, `pdf-loader`, `abnt-service`, `voice-engine`). Nothing was run. Flags were not checked in any `.env`, so "PRESENT" means wired in code, not necessarily switched on in production. A "?" marks a row where the grep did not settle it.

Totals (253 rows): PRESENT 38 · PARTIAL 121 · ABSENT 94.

| Category | PRESENT | PARTIAL | ABSENT |
|---|---|---|---|
| 1. Agent loop & control (42) | 9 | 22 | 11 |
| 2. Tools & execution (35) | 4 | 15 | 16 |
| 3. Documents & formats (29) | 2 | 15 | 12 |
| 4. Memory & knowledge (43) | 5 | 22 | 16 |
| 5. Skills, plugins & MCP (46) | 5 | 24 | 17 |
| 6. Research workflow (58) | 13 | 23 | 22 |

## 1. Agent loop & control

| # | Capability | Status | Evidence | What is missing |
|---|---|---|---|---|
| 1 | Task planning and decomposition | PARTIAL | lib/agent/aura-harness.ts (fase `plan`) | Persistent todo list the agent updates and the user sees |
| 2 | Reviewable plan artifact | PARTIAL? | lib/documento/plano.ts | Plan is an internal contract; no user-editable plan to confirm before running |
| 3 | Workflow preview and dry run | ABSENT | grep: none (lib/agent/previa.ts is answer streaming) | Whole capability |
| 4 | Sub-agents with isolated context | PRESENT | lib/orquestra/enxame.ts | |
| 5 | Per-sub-agent restrictions | PARTIAL | lib/orquestra/enxame.ts | Model and count per worker only; no per-child tool allowlist |
| 6 | Sub-agents in separate git worktrees | ABSENT | scripts/hermes/adotar-worktree.sh (dev script only) | Nothing in the product; Octa runs one agent per project |
| 7 | Sub-agent inspection and recovery | PARTIAL | lib/orquestra/trilha.ts | Trail is stored; no screen to open a child or recover a batch |
| 8 | Role-based agent teams | PRESENT | lib/conselho/especialistas.ts; lib/agents/roster.ts | |
| 9 | External coding agents as teammates | PARTIAL | lib/agentic-skill/runner.ts; scripts/hermes | No ACP link to local Claude Code/Codex inside the product |
| 10 | Multi-model orchestration | PARTIAL | lib/orquestra/enxame.ts; lib/orquestra/verificador.ts | Mixed sizes and a reviewer model; no other-vendor independent review |
| 11 | Structured multi-agent debate | PRESENT | lib/conselho/orquestrador.ts; lib/estudo/verificar/debate.ts | |
| 12 | Goals with completion checks | ABSENT | grep: none | User-confirmed checks that run at the end and bounce failures back |
| 13 | Rubric and independent grader | PARTIAL | lib/agent/examiner.ts; lib/paper-orquestra/avaliar.ts | Fixed internal rubrics; no per-task rubric driving revisions in the chat |
| 14 | Goal budgets and stall detection | PARTIAL | lib/orquestra/prazo.ts; lib/llm/teto.ts | Deadline and token caps only; no pause/resume, no loop/stall detector |
| 15 | Context compaction | PARTIAL | lib/orquestra/react.ts (`compactar`) | Engines only; main chat drops old turns, no command or auto-summary |
| 16 | Instructions that survive compaction | ABSENT | grep: none | Verbatim original request re-read by every step and sub-agent |
| 17 | Tool-output offloading and compression | ABSENT | grep: none | Whole capability |
| 18 | Context usage visibility | ABSENT | grep: none | Whole capability |
| 19 | Step procedures loaded on demand | PARTIAL | lib/agent/skills.ts (`activate_skill`) | Skill bodies only; pipeline step prompts are all loaded up front |
| 20 | Lifecycle hooks | ABSENT | grep: none | Deterministic hooks on tool, stop, compaction and session events |
| 21 | Durable background runtime | PRESENT | lib/queue/chat-worker.ts; lib/chat/turnoRetomavel.ts | |
| 22 | Checkpoints and crash resume | PARTIAL | lib/octa/checkpoint.ts; lib/queue/reenfileirar.ts | Git undo in Octa and job retry; no resume at the exact step |
| 23 | Session replay | PARTIAL | lib/octa/trace.ts; lib/agent/replayRoteamento/replay.ts | Traces exist; no event-by-event replay screen |
| 24 | Session search and resume | PARTIAL | components/chat/ConversasSidebar.tsx (`busca`) | Sidebar filter and resume; no full-text search of message content, no bookmarks |
| 25 | Undo, retry and regenerate | PRESENT | components/chat/MensagemAcoes.tsx; lib/octa/checkpoint.ts (`desfazerRun`) | |
| 26 | Conversation branching | PARTIAL | lib/chat/conversasServidor.ts:69 | Editing cuts the later messages; sub-conversations exist but no switchable branches |
| 27 | Approval modes | PARTIAL | lib/octa/permissao.ts | Three levels, Octa only; no modes for the main agent, no edit-before-approve |
| 28 | Scoped grants and command policy | PARTIAL | lib/agent/navegadorPolitica.ts; infra/rea-engine/politica.mjs | Hard-coded policies; no user grants, protected paths or policy files |
| 29 | Remote approval | ABSENT | grep: none | Approving a pending step from the phone or WhatsApp |
| 30 | Per-stage human intervention modes | ABSENT | grep: none | Whole capability |
| 31 | Confidence-driven pausing | ABSENT | grep: none | Whole capability |
| 32 | Mid-run steering | PARTIAL | lib/canal/parar.ts; lib/octa/pedidoCorrecao.ts | Stop and correction request; no guidance injected into a running turn |
| 33 | Queued follow-ups, stop and answer-now | PARTIAL | lib/canal/parar.ts; lib/chat/useAuraChat.ts:133 | Stop in the channel; no message queue, no answer-now in the chat |
| 34 | Clarifying-question toggle | PARTIAL | lib/canal/pedidoVago.ts | Prompt rule for vague requests; no ask-user tool with an off switch |
| 35 | Automatic capability routing | PRESENT | lib/agent/router.ts; lib/orquestra/roteador.ts | |
| 36 | Model fallback and retries | PRESENT | lib/llm/pool.ts; infra/litellm.config.yaml | |
| 37 | Per-capability model routing | PRESENT | lib/llm/papeis.ts | |
| 38 | Reasoning-effort control | PARTIAL | lib/llm/pensar.ts; lib/llm/envelope.ts | Set per phase by the system; no user setting, reasoning not displayed |
| 39 | Autonomous loops | PARTIAL | lib/chore/run.ts; lib/agent/revisaoNoturna/rodar.ts | Fixed chores and a nightly review; no named reusable loop patterns |
| 40 | Evidence-based completion | PARTIAL | lib/orquestra/verificador.ts; lib/octa/captura.ts | Citation check and screenshot; no test/build/diagnostic gate before "done" |
| 41 | Agent personas | PRESENT | lib/agent/mentors.ts; prisma `MentorTemplate`/`PluggedMentor` | |
| 42 | Agent fleets in one process | ABSENT | grep: none (lib/cyber frota is cosmetic bots) | Whole capability |

## 2. Tools & execution

| # | Capability | Status | Evidence | What is missing |
|---|---|---|---|---|
| 43 | Web search | PRESENT | lib/search/web.ts | |
| 44 | Keyless search fallback chain | PARTIAL | lib/search/web.ts | Keyless via one SearXNG; no chain of other backends when it is down |
| 45 | Self-hosted metasearch | PRESENT | searxng/; lib/search/web.ts | |
| 46 | Web page reader | PRESENT | lib/agent/toolsWeb.ts; services/leitor-proxy/server.mjs | |
| 47 | JavaScript-rendered scraping | PARTIAL | services/agente-navegador/server.mjs (puppeteer-core) | Headless reader is admin-only, not in every user turn |
| 48 | Authenticated crawling | ABSENT? | grep: none | Saved login profile for sites the user is signed into |
| 49 | Blocked-fetch escalation queue | ABSENT | grep: none | Whole capability |
| 50 | Special source readers | PARTIAL | lib/agent/toolsVideo.ts | YouTube title/description only; no transcript, no Wayback Machine |
| 51 | Agentic browser control | PARTIAL | lib/agent/navegadorRemoto.ts | Read-only by design; click and type do not exist |
| 52 | Desktop and phone control | PARTIAL | .claude/skills/phoneuse-iphone (how-to skill only) | No tool that drives a desktop or phone |
| 53 | Sandboxed code execution | PARTIAL | app/agentic-modules/codelab (Pyodide, user-run) | Agent cannot run code; `executar_codigo` only announced in lib/agent/capacidades.ts |
| 54 | Pluggable execution backends | ABSENT | grep: none | Whole capability |
| 55 | One exec tool for every language | ABSENT | grep: none | Whole capability |
| 56 | Notebooks and managed Python environment | PARTIAL | app/agentic-modules/codelab; .claude/skills/jupyter-notebooks (how-to skill only) | No notebook with cells, tables and figures run by the agent |
| 57 | Background commands | ABSENT | grep: none | Whole capability |
| 58 | Workspace file tools | PARTIAL | lib/octa/ideWorkspace.ts | Octa projects only; no workspace for the research/study agent |
| 59 | Pluggable filesystem backends | ABSENT | grep: none | Whole capability |
| 60 | Remote compute submission | ABSENT | grep: none | Whole capability |
| 61 | Hardware-aware execution | ABSENT | grep: none | Whole capability |
| 62 | GPU capacity quotes | ABSENT | grep: none | Whole capability |
| 63 | Image generation and editing | PARTIAL | lib/studio/imagen.ts; app/api/studio/image | Switched off on purpose; no editing by instruction |
| 64 | Video generation | ABSENT | grep: none (.claude/skills/koubo-video-ia is how-to only) | Video models; lib/studio/video-pipeline.ts is narrated slides |
| 65 | Text-to-speech | PRESENT | lib/voice; voice-engine/ | |
| 66 | Voice cloning | ABSENT | grep: none | Whole capability |
| 67 | Speech-to-text dictation | PARTIAL | lib/voice/useSTT.ts | Browser recognition only; server Whisper is planned, not wired |
| 68 | Live voice conversation | PARTIAL? | components/estudos/useFalaNoBoard.ts | Voice turns on the board; no interruptible real-time voice agent |
| 69 | Audio and video understanding | ABSENT | lib/agent/toolsVideo.ts (metadata only) | Transcripts with timestamps and keyframes |
| 70 | Vision and image search | PARTIAL | lib/agent/toolsVisao.ts | Reads images; no web image search |
| 71 | OAuth app integrations with triggers | ABSENT | grep: none | Whole capability |
| 72 | Bundled tool gateway | ABSENT | grep: none (LiteLLM gateway is models only) | Whole capability |
| 73 | Catalogue of runnable CLI apps | ABSENT | grep: none | Whole capability |
| 74 | Async long-running tools | PARTIAL | lib/queue (BullMQ: estudoGerar, rag, octa, scholar) | Job queues per feature; no generic async tool with progress and operation IDs |
| 75 | Tool composition and programmatic calling | ABSENT | grep: none | Whole capability |
| 76 | Tool result caching | PARTIAL | lib/rag/cacheRespostas.ts; lib/agent/anexos-cache.ts | Answer and attachment caches; no cache of search/source results for reuse |
| 77 | Rate limiting and polite crawling | PARTIAL | lib/scholar/http.ts | Honest user agent, Retry-After and backoff; no robots.txt, no per-host limiter |

## 3. Documents & formats

| # | Capability | Status | Evidence | What is missing |
|---|---|---|---|---|
| 78 | Office and text ingestion | PARTIAL | lib/agent/anexos.ts; lib/rag/textoArquivo.ts | PDF, DOCX, TXT, MD only; no Excel, PowerPoint, CSV, HTML |
| 79 | OCR for scans and images | PARTIAL | pdf-loader/README.md (`PDF_LOADER_HYBRID=0`) | OCR mode exists in the loader but is disabled; lib/pdf/ler.ts has none |
| 80 | E-book formats | ABSENT | grep: none | EPUB, MOBI, AZW3 |
| 81 | Audio as a source | ABSENT | grep: none | Whole capability |
| 82 | Pluggable document parsers | PARTIAL | lib/pdf/ler.ts; pdf-loader/main.py | Two parsers, fixed by code path; no choice |
| 83 | Wide multimodal parsing | ABSENT | grep: none | Whole capability |
| 84 | Figures, tables and equations from PDFs | PARTIAL | lib/agent/toolsAnexo.ts (`ver_pagina_anexo`) | Whole page goes to vision; no extracted, captioned figures or tables |
| 85 | Layout-aware parsing | PARTIAL | pdf-loader/main.py (bbox); lib/chat/irParaFontePdf.ts | Page jump works; boxes not carried into citations |
| 86 | Word generation from a template | PARTIAL | abnt-service/formatter.py | ABNT layout only; no user-supplied template |
| 87 | Spreadsheets with formulas and charts | ABSENT | grep: none (no xlsx dependency) | Whole capability |
| 88 | Presentation generation | PARTIAL | .claude/skills/slides-agente | Slide text as JSON; no PPTX or HTML deck file |
| 89 | PPTX import preserving layout | ABSENT | grep: none | Whole capability |
| 90 | PDF export | PRESENT | app/api/documents/abnt-export | |
| 91 | Redline editing of Word files | ABSENT | grep: none | Whole capability |
| 92 | PDF editing | ABSENT | grep: none (no pdf-lib) | Whole capability |
| 93 | In-place Excel and PowerPoint edits | ABSENT | grep: none | Whole capability |
| 94 | Non-destructive editing | PARTIAL | prisma `TccRevisao` (`antes`/`depois`) | History for document sections only; uploaded files are not versioned |
| 95 | In-app file previews | PARTIAL | components/chat/LeitorDocumento.tsx; app/research-lab/PdfViewer.tsx | PDF and text; no Office, SVG or ZIP preview |
| 96 | LaTeX writing and compiling | ABSENT | grep: none (KaTeX render only) | LaTeX source, compiler, PDF preview |
| 97 | LaTeX editor aids | ABSENT | grep: none | Whole capability |
| 98 | Document templates and project wizard | PARTIAL | lib/documento/tipoPeca.ts; lib/abntTemplate.ts | TCC, article, legal piece; no gallery or wizard for poster, letter, slides |
| 99 | Markdown-to-LaTeX conversion | ABSENT | grep: none | Whole capability |
| 100 | Markdown export | ABSENT? | grep: none in lib/chat, components/chat | Export of chats and reports as Markdown |
| 101 | Proposed-changes review | PARTIAL? | app/api/tcc/[id]/suggestion/[revId] | Accept/reject per suggestion exists; visual diff per chunk not confirmed |
| 102 | Capture a PDF region into chat | PARTIAL | app/research-lab/CitationsPanel.tsx | Text selection becomes a citation; no pinned image region |
| 103 | File references in chat | PARTIAL | lib/chat/arquivosSoltos.ts | Attach and drag-and-drop; no at-mention or path reference |
| 104 | Data analysis on files | PARTIAL | lib/agent/tabela.ts; lib/chat/graficoDados.ts | Tables and charts from text; no analysis of an uploaded CSV/XLSX |
| 105 | Custom content transformations | PARTIAL | lib/studio/transformations.ts | Five fixed kinds; users cannot define their own |
| 106 | Web page output | PRESENT | lib/octa/publicar.ts; lib/visual3d | |

## 4. Memory & knowledge

| # | Capability | Status | Evidence | What is missing |
|---|---|---|---|---|
| 107 | Layered memory | PARTIAL | lib/agent/memory.ts (L3) + prisma `ChatMessage` (L1) | No daily/mid-term layer and no core summary layer |
| 108 | Tiered summaries | PARTIAL | lib/map/resumoNo.ts | Graph nodes only; sources and memories have no abstract + overview |
| 109 | Memory workbench | PARTIAL | components/cerebro/CerebroPanel.tsx | Shows the conversation graph; cannot list, inspect or edit stored memories |
| 110 | Scheduled memory distillation | PARTIAL | lib/map/memoria.ts (`consolidar`, per turn) | No nightly or end-of-session distillation of the L3 drawers |
| 111 | Agent-curated memory nudges | ABSENT | grep: none | Whole capability |
| 112 | Evidence-backed observations | ABSENT | grep: none | Beliefs with supporting quotes and proof count |
| 113 | Standing mental models | ABSENT | grep: none | Whole capability |
| 114 | Typed memories with structured extraction | PARTIAL | prisma `MemoryDrawer` (`kind`, `wingKind`, `room`) | Typed by kind; no facts, entities, relationships or time extraction |
| 115 | Multi-strategy recall | PARTIAL | lib/rag/busca.ts (vector + text, RRF); lib/agent/memory.ts (recency re-rank) | Memory recall is vector only; graph and temporal not fused, no token budget |
| 116 | Reflect operation | ABSENT | grep: none | Whole capability |
| 117 | Isolated memory banks | PRESENT | prisma `MemoryDrawer` (`userId` + wing) | |
| 118 | Automatic recall before each turn | PRESENT | lib/agent/memory-provider.ts (`wakeUpContext`, `writeTurnMemory`) | |
| 119 | Knowledge graph | PARTIAL | lib/map/grafo.ts | One concept graph per conversation; not built from memories, sources or entities |
| 120 | Visual graph browsing | PARTIAL | components/cerebro/CerebroCanvas.tsx | Particle cloud of regions per conversation; no navigable graph of memories and sources |
| 121 | Auto-curated wiki | ABSENT | grep: none | Whole capability |
| 122 | Memory provenance | PARTIAL | prisma `MemoryDrawer.sourceRef`/`meta` | Points to the message; no link to the verified work, quote or author tag |
| 123 | Plain-file memory | ABSENT | grep: none | Whole capability |
| 124 | Filesystem interface to context | ABSENT | grep: none | Whole capability |
| 125 | Versioned memory with sync | ABSENT | grep: none | Whole capability |
| 126 | Secrets and PII defence | PARTIAL | lib/conselho/pii.ts; lib/octa/secrets.ts | Council patterns and Octa only; L3 memory writes are not scanned |
| 127 | Memory trust boundary | ABSENT? | grep: none in lib/agent/memory-provider.ts | Recalled memory marked as data, not instructions (Octa has lib/octa/untrusted.ts) |
| 128 | Cross-harness memory and handoffs | PARTIAL | lib/agents/handoff.ts | In-app handoff between rooms; no store shared with outside agents |
| 129 | Project memory from history | ABSENT | grep: none | Whole capability |
| 130 | User modelling | PARTIAL? | app/api/onboarding-extract/route.ts | Profile from onboarding; no evolving model updated from sessions |
| 131 | Learned instincts | PARTIAL | lib/agent/roteadorKnn.aprendidos.json | Learned routing cases only; no behaviour patterns with confidence |
| 132 | Lessons with time decay | ABSENT | grep: none | Failures stored as lessons that feed later runs |
| 133 | Note lifecycle | PARTIAL | prisma `MemoryDrawer.invalidatedAt`/`supersededBy` | Supersede only; no states, duplicate detection or health checks |
| 134 | Pluggable memory backend | PARTIAL | lib/agent/memory.ts (`MemoryDeps` injected) | Interface is swappable; only the Mongo Atlas backend exists |
| 135 | Multilingual memory | PRESENT | prisma `MemoryDrawer.text` (verbatim) | |
| 136 | Small memory models | PARTIAL | lib/rag/embed.ts (local Qwen3 embedding) | No small rerank or decision model |
| 137 | RAG engine choice | ABSENT | grep: none (single pgvector engine) | Whole capability |
| 138 | External knowledge connectors | PARTIAL | lib/rag/fontes.ts; .claude/skills/zotero-pesquisa (how-to skill only) | Curated open bases; no user Obsidian, Zotero, Notion or repo connector |
| 139 | Self-syncing indexes | PARTIAL | lib/rag/store.ts (hash); scripts/rag-reembed.ts | Dedup and manual re-embed; no incremental sync or resumable indexing |
| 140 | Compounding source library | PRESENT | lib/rag/minhaBase.ts (`baixar_para_base`); lib/useSavedCitations.ts | |
| 141 | Full-text and vector search | PRESENT | lib/rag/busca.ts | |
| 142 | Bring your own retriever | ABSENT | grep: none | Whole capability |
| 143 | Context selection control | PARTIAL? | components/chat/MinhaBase.tsx | Attach per message; no per-source on/off for what the model receives |
| 144 | Notes and collection import | PARTIAL | lib/rag/textoArquivo.ts | Single .txt/.md upload; no bulk import of a notes folder |
| 145 | Migration from other agents | ABSENT | grep: none | Whole capability |
| 146 | Structured per-run knowledge base | ABSENT | grep: none (lib/orquestra/trilha.ts is an event trail) | Whole capability |
| 147 | Session commit to memory | PARTIAL | lib/agent/memory-provider.ts (`writeTurnMemory`) | Written per turn; no session summary the user can open and edit |
| 148 | Compile sources into wiki, graph or report | PARTIAL | lib/map/generateMap.ts; app/api/studio/mindmap | Map from a conversation, mind map from one source; no one-step compile of a library |
| 149 | Memory benchmarks | ABSENT | grep: none | Whole capability |

## 5. Skills, plugins & MCP

| # | Capability | Status | Evidence | What is missing |
|---|---|---|---|---|
| 150 | Skills loaded on demand | PRESENT | lib/agent/skills.ts | |
| 151 | Skill hub or marketplace | PARTIAL | app/api/plugins; prisma `Plugin` | Store of first-party agents; no browse/install from GitHub or URL |
| 152 | Conversational skill authoring | ABSENT | grep: none | Whole capability |
| 153 | Autonomous skill creation | ABSENT | prisma `Plugin.autoAuthored` (field only, no code) | Whole capability |
| 154 | Skill import safety gate | PARTIAL | lib/agent/skills.ts (validation, path traversal) | No security verdict, pinned version or provenance lock file |
| 155 | Skill validation and tests | PARTIAL | lib/agent/skills.ts; lib/agentic-skill/contrato.ts | Format check and contract runner; only 9 of 46 skills have a contract |
| 156 | Skill scopes and sharing | PARTIAL | lib/agent/skills.ts (`minPlan`, `tier`, `courseTags`) | Scoped by plan and agent; no per-user/project install or sharing |
| 157 | Expert and specialist packs | PRESENT | lib/plugins/chatPlugins.ts (Eiffel, Noether, Octa) | |
| 158 | MCP client | PARTIAL | lib/agent/mcp.ts; prisma `Connector` | Catalogue fixed by the owner; users cannot add a server |
| 159 | Product exposed as an MCP server | ABSENT | grep: none | Whole capability |
| 160 | MCP transports, OAuth and hot reload | PARTIAL | lib/agent/mcp.ts (streamable HTTP + stdio) | No OAuth authorization, no reload without restart |
| 161 | MCP governance | PRESENT | prisma `Connector.enabledForAgents`/`minPlan`; lib/agent/mcp-boot.ts | |
| 162 | MCP change detection and testing | PARTIAL | prisma `Connector.discoveredTools` ("degradado") | Tool-name cache only; no schema fingerprint, pin warning or test command |
| 163 | MCP knowledge bases and image results | ABSENT? | grep: none | MCP servers as knowledge bases, image results |
| 164 | Compact tool discovery | PARTIAL | lib/agent/skills.ts (name + description only in prompt) | Skills only; tools are all listed, no tool search |
| 165 | Plugin system | PARTIAL | lib/orquestra/contrato.ts (`/motor/v1` for engines) | Engines plug in by contract; no third-party plugin or extension hooks |
| 166 | Packaged for many agent apps | ABSENT | grep: none | Whole capability |
| 167 | Agent presets | PRESENT | lib/orquestra/catalogo.ts; prisma `AgentProfile` | |
| 168 | Slash commands | PARTIAL? | agent-gateway/app/engines/commands.py | A few built-in commands; no user-defined commands in the chat |
| 169 | Rule packs | ABSENT | grep: none | Whole capability |
| 170 | Tool registration protocol | PARTIAL | lib/agent/contracts.ts; lib/agent/runtime.ts (`ToolDef`) | Internal registry; no interface for outside tools to register |
| 171 | Domain: bioinformatics and genomics | PARTIAL | .claude/skills/biopython-bioinformatica (how-to skill only); `biomcp` in lib/agent | No runnable genomics tools |
| 172 | Domain: cheminformatics and drug discovery | PARTIAL | lib/studio/molecule.ts; .claude/skills/rdkit-quimica-computacional (how-to skill only) | 3D viewer only; no docking, ADMET, dynamics |
| 173 | Domain: proteomics and mass spectrometry | ABSENT | grep: none | Whole domain |
| 174 | Domain: clinical research and evidence | PARTIAL? | lib/rag/meditron.ts; `biomcp` connector | A medical base and one connector; no trials, PK/PD or safety skills |
| 175 | Domain: therapeutic reasoning | ABSENT | grep: none | Whole domain |
| 176 | Domain: healthcare AI and biosignals | ABSENT | grep: none | Whole domain |
| 177 | Domain: preclinical animal welfare | ABSENT | grep: none | Whole domain |
| 178 | Domain: microscopy, medical imaging and pathology | PARTIAL | .claude/skills/invesalius-imagem-medica, slicer-imagem-medica (how-to skill only) | No DICOM or slide tooling in the app |
| 179 | Domain: neuroscience and electrophysiology | ABSENT | grep: none | Whole domain |
| 180 | Domain: machine learning methods | ABSENT | grep: none (.claude/skills/llm-local-apple is how-to only) | Whole domain |
| 181 | Domain: materials, physics, astronomy and quantum | PARTIAL | lib/agent/matematica.ts; .claude/skills/astropy-astronomia, sympy-matematica-simbolica (how-to skill only) | Maths tool is real; the rest is how-to |
| 182 | Domain: engineering simulation | PARTIAL | components/chat/Simulacao.tsx; .claude/skills/scilab-numerico (how-to skill only) | Browser simulations; no CFD, kinetics, MATLAB/Octave runs |
| 183 | Domain: earth and ocean sciences | PARTIAL | .claude/skills/qgis-sig, leaflet-mapas-web (how-to skill only) | No geospatial or remote-sensing tool |
| 184 | Domain: data analysis and statistics | PARTIAL | lib/agent/toolsBasicas.ts (`calcular`, `converter`); .claude/skills/pandas-analise-de-dados (how-to skill only) | No statistics, power analysis or experiment design tool |
| 185 | Domain: lab automation and lab records | ABSENT | grep: none | Whole domain |
| 186 | Domain: multi-omics and systems biology | ABSENT | grep: none | Whole domain |
| 187 | Domain: protein engineering and design | ABSENT | grep: none | Whole domain |
| 188 | Domain: scientific communication | PRESENT | lib/scholar; lib/paper-orquestra; lib/studio/diagram.ts | |
| 189 | Domain: scientific database lookup | PARTIAL | lib/scholar/sources (7 scholarly indexes) | No chemistry, genomics, clinical, patent or economics databases |
| 190 | Domain: research infrastructure | ABSENT | grep: none | Whole domain |
| 191 | Domain: research methodology | PARTIAL | lib/conselho/brainstorm.ts; suggestion-forge/ | Brainstorm and gap proposals; no grant-writing or protocol skill |
| 192 | Domain: regulatory and quality standards | ABSENT | grep: none | Whole domain |
| 193 | Domain: locally installed scientific models | PARTIAL | .claude/skills/llm-local-apple (how-to skill only) | No skill that installs and runs a scientific model |
| 194 | Domain: software engineering packs | PARTIAL | lib/octa/skills.ts; .claude/skills/algoritmos-classicos | Octa and a few skills; no backend, database, testing packs |
| 195 | Domain: business and content packs | PARTIAL | .claude/skills/busca-30dias; gnucash-financas (how-to skill only) | No market research, investor or OSINT packs |

## 6. Research workflow

| # | Capability | Status | Evidence | What is missing |
|---|---|---|---|---|
| 196 | Academic literature search | PRESENT | lib/scholar/sources | |
| 197 | Merged scholarly search | PRESENT | lib/scholar/retrieve.ts; lib/scholar/dedup.ts | |
| 198 | Citable non-paper sources | PARTIAL | lib/livros/busca.ts | Open books only; no trial registries, regulatory filings or economic series |
| 199 | Paper discovery | PARTIAL | lib/scholar/suggest.ts | Related work per topic; no daily suggestions, no citation-graph walk |
| 200 | Reference manager integration | PARTIAL | lib/scholar/bibtex.ts; lib/citationInsert.ts | BibTeX export and insert; no Zotero import (skill is how-to only) |
| 201 | Code and dataset collection | ABSENT | grep: none (lib/orquestra/datasets.ts is the RAG bases) | Whole capability |
| 202 | Literature screening | ABSENT | grep: none | Inclusion criteria screening with a human gate |
| 203 | Paper question answering with page citations | PRESENT | lib/rag/citar.ts; lib/chat/irParaFontePdf.ts | |
| 204 | Evidence gathering with reranking | PARTIAL | lib/rag/busca.ts (RRF) | No per-chunk summary scored against the question with a cutoff |
| 205 | Multi-paper comparison | PRESENT | lib/chat/loteAnexos.ts; lib/agent/toolsAnexo.ts | |
| 206 | Per-source digests | PARTIAL | lib/studio/transformations.ts (guide, FAQ) | No structured knowledge card per paper, no long-source digester |
| 207 | Metadata enrichment | PARTIAL | lib/scholar/normalize.ts; lib/scholar/sources/unpaywall.ts | Open-access status and BibTeX; citation counts and licence not surfaced |
| 208 | Journal quality scoring | ABSENT | grep: none (quality-engine scores the student's text) | Journal reputation index, predatory-journal detection |
| 209 | Retraction checks | PARTIAL | lib/scholar/sources/openalex.ts:62 (`is_retracted:false`) | Filter at one source; no flag, down-weight or re-check before delivery |
| 210 | Citation existence verification | PRESENT | lib/orquestra/verificador.ts (`verificarCitacoes`); lib/estudo/gerador/referencias.ts | |
| 211 | Citation-to-sentence verification | PRESENT | lib/scholar/verify.ts; lib/trechos/literal.ts | |
| 212 | Claim and number verification | PARTIAL | lib/estudo/verificar/motor.ts | Claims in generated studies only; not documents, chat answers or numbers |
| 213 | Contradiction finding | PARTIAL | lib/estudo/verificar/debate.ts; lib/estudo/verificar/juiz.ts | Judges disagree on one claim; no cross-source contradiction ranking |
| 214 | Source independence audit | ABSENT | grep: none (dedup is by DOI/title) | Whole capability |
| 215 | Source quality scoring | PARTIAL? | lib/scholar/termometro.ts | No persistent score per source from type, authority and centrality |
| 216 | Open-access full-text recovery | PRESENT | lib/scholar/fulltext.ts; lib/scholar/sources/unpaywall.ts | |
| 217 | Claims index | PARTIAL | lib/estudo/verificar/separar.ts | Claims split per study; no searchable index across sources with proofs |
| 218 | Deep research pipeline | PRESENT | lib/orquestra/motores.ts; lib/orquestra/enxame.ts | |
| 219 | Recursive research tree | ABSENT | grep: none | Configurable depth and breadth recursion |
| 220 | Research depth tiers | PARTIAL | lib/orquestra/motores.ts (ágil, fôlego, profundo) | Engine choice; no quick/detailed/report/dissertation tiers with budgets |
| 221 | Report register controls | ABSENT | grep: none | Whole capability |
| 222 | Adversarial critics with patch-only revision | PARTIAL | lib/orquestra/verificador.ts (`revisarGlobal`) | One reviewer; no parallel critics, no patch-only editor |
| 223 | Coverage matrix | ABSENT | grep: none | Whole capability |
| 224 | Adaptive search-engine selection | PARTIAL | lib/agent/aura-harness.ts (plan picks tools) | Agent picks web vs literature; scholarly source set is fixed |
| 225 | Hybrid source research | PRESENT | lib/agent/aura-harness.ts; lib/orquestra/datasets.ts | |
| 226 | Idea and hypothesis generation | PRESENT | research-engine/motores/zaeon_sugestao.py; lib/scholar/suggest.ts | |
| 227 | Hypothesis co-creation | PARTIAL | lib/conselho/brainstorm.ts | Council brainstorm for studies; no human-in-the-loop hypothesis workshop |
| 228 | Research tree with dead ends | ABSENT | grep: none | Whole capability |
| 229 | Research capture as you work | ABSENT | grep: none | Automatic log of decisions, dead ends and configs |
| 230 | Predict-before-act discipline | ABSENT | grep: none | Whole capability |
| 231 | Agent-native research artifact | ABSENT | grep: none | Whole capability |
| 232 | Shareable research package | PARTIAL | lib/tcc/compartilhar.ts; lib/chat/conversaShare.ts | Share links; no single-file export with evidence, import or fork |
| 233 | Provenance per artifact | ABSENT | grep: none | Whole capability |
| 234 | Reproducibility manifests | ABSENT | grep: none | Whole capability |
| 235 | Rigor review before publishing | PARTIAL | lib/tcc/rigor.ts; lib/publicacao/exame.ts | Reviews writing and sources and examines the author; not epistemic rigor of results |
| 236 | Ask the artifact | ABSENT | grep: none | Whole capability |
| 237 | Experiment design assistance | PARTIAL | suggestion-forge/engine_spec.md | Methods, resources, risks per proposal; no baselines or reproducibility checklist |
| 238 | Experiment code generation | ABSENT | grep: none | Whole capability |
| 239 | Paper-to-code | ABSENT | grep: none | Whole capability |
| 240 | Self-healing experiment runs | ABSENT | grep: none | Whole capability |
| 241 | Domain-specialist experiment executors | ABSENT | grep: none | Whole capability |
| 242 | Incremental experiments | ABSENT | grep: none | Whole capability |
| 243 | Proceed, refine, pivot and branch | ABSENT | grep: none | Whole capability |
| 244 | Result analysis | ABSENT | grep: none | Statistical analysis of experiment results with charts |
| 245 | Background quality watchdog | PARTIAL? | lib/queue/estudoVerificar.ts; lib/queue/estudoFiscal.ts | Checks after generation for studies; no monitor during a research run |
| 246 | End-to-end paper writing | PRESENT | lib/paper-orquestra/pipeline.ts | |
| 247 | Collaborative paper writing | PRESENT | lib/tcc/secoes.ts; app/api/tcc/[id]/revisar | |
| 248 | Automated peer review | PRESENT | lib/paper-orquestra/avaliar.ts; quality-engine/ | |
| 249 | Rebuttal drafting | PARTIAL | lib/paper-orquestra/prompts.ts:220 | Revises the paper against a review; no response-to-reviewers letter |
| 250 | Encyclopedia-style article writing | ABSENT | grep: none | Whole capability |
| 251 | Manuscript version control | PARTIAL | app/api/tcc/[id]/history; prisma `TccRevisao` | Per-section history, undo, restore; no labelled snapshots, full diff or GitHub |
| 252 | Research benchmarks | PARTIAL | scripts/orquestra/arena.ts; scripts/paper-orquestra/comparar.ts | Internal arenas; no published, reproducible benchmark results |
| 253 | Narrated research film | PARTIAL | lib/videodoc; lib/studio/video-pipeline.ts | Narrated video from a document; not from a research session or trajectory |

## ABSENT and PARTIAL, most valuable first

Ordering is my judgement of value for the stated goal (best-equipped open research project, with visible memory tied to verifiable works).

### 1. Agent loop & control
18 Context usage visibility · 15 Context compaction · 16 Instructions that survive compaction · 17 Tool-output offloading · 1 Task planning (persistent todo) · 12 Goals with completion checks · 33 Queued follow-ups, stop, answer-now · 32 Mid-run steering · 27 Approval modes · 23 Session replay · 22 Checkpoints and crash resume · 24 Session search · 26 Conversation branching · 2 Reviewable plan artifact · 13 Rubric and grader · 14 Budgets and stall detection · 7 Sub-agent inspection · 5 Per-sub-agent restrictions · 20 Lifecycle hooks · 40 Evidence-based completion · 38 Reasoning-effort control · 34 Clarifying-question toggle · 28 Scoped grants · 29 Remote approval · 30 Per-stage intervention modes · 31 Confidence-driven pausing · 3 Dry run · 19 Step procedures on demand · 39 Autonomous loops · 10 Multi-model orchestration · 9 External coding agents · 6 Worktrees · 42 Agent fleets

### 2. Tools & execution
53 Sandboxed code execution · 56 Notebooks · 58 Workspace file tools · 50 Special source readers (transcripts, Wayback) · 69 Audio and video understanding · 47 JavaScript-rendered scraping · 67 Speech-to-text · 76 Tool result caching · 77 Polite crawling · 44 Search fallback chain · 70 Image search · 74 Async long-running tools · 51 Agentic browser control · 63 Image generation · 68 Live voice · 55 One exec tool · 57 Background commands · 75 Tool composition · 49 Blocked-fetch queue · 48 Authenticated crawling · 71 OAuth integrations · 54 Execution backends · 60 Remote compute · 59 Filesystem backends · 64 Video generation · 66 Voice cloning · 52 Desktop and phone control · 61 Hardware-aware execution · 73 CLI app catalogue · 72 Tool gateway · 62 GPU quotes

### 3. Documents & formats
79 OCR · 78 Office and text ingestion · 84 Figures, tables, equations from PDFs · 85 Layout-aware parsing · 80 E-book formats · 104 Data analysis on files · 88 Presentation generation · 87 Spreadsheets · 96 LaTeX writing and compiling · 100 Markdown export · 101 Proposed-changes review · 102 PDF region into chat · 95 File previews · 98 Templates and wizard · 86 Word from a template · 105 Custom transformations · 103 File references · 81 Audio as a source · 82 Pluggable parsers · 94 Non-destructive editing · 99 Markdown-to-LaTeX · 97 LaTeX editor aids · 92 PDF editing · 91 Redline Word · 93 Excel/PowerPoint edits · 89 PPTX import · 83 Wide multimodal parsing

### 4. Memory & knowledge
120 Visual graph browsing · 119 Knowledge graph · 122 Memory provenance · 109 Memory workbench · 114 Typed memories with extraction · 112 Evidence-backed observations · 115 Multi-strategy recall · 110 Scheduled distillation · 127 Memory trust boundary · 126 Secrets and PII defence · 107 Layered memory · 108 Tiered summaries · 121 Auto-curated wiki · 148 Compile sources into wiki/graph/report · 147 Session commit to memory · 130 User modelling · 138 External knowledge connectors · 143 Context selection control · 133 Note lifecycle · 116 Reflect · 113 Standing mental models · 111 Memory nudges · 132 Lessons with decay · 131 Learned instincts · 139 Self-syncing indexes · 144 Notes import · 146 Per-run knowledge base · 123 Plain-file memory · 125 Versioned memory · 149 Memory benchmarks · 134 Pluggable backend · 136 Small memory models · 137 RAG engine choice · 124 Filesystem interface · 142 Bring your own retriever · 128 Cross-harness memory · 129 Project memory from history · 145 Migration from other agents

### 5. Skills, plugins & MCP
158 MCP client (user-added servers) · 159 Product as MCP server · 151 Skill hub · 152 Conversational skill authoring · 155 Skill validation and tests · 154 Skill import safety gate · 189 Domain: database lookup · 184 Domain: data analysis and statistics · 171 Domain: bioinformatics · 172 Domain: cheminformatics · 174 Domain: clinical research · 191 Domain: research methodology · 181 Domain: materials/physics/astronomy · 182 Domain: engineering simulation · 178 Domain: imaging · 183 Domain: earth sciences · 180 Domain: machine learning · 153 Autonomous skill creation · 156 Skill scopes and sharing · 164 Compact tool discovery · 160 MCP OAuth and hot reload · 162 MCP change detection · 163 MCP knowledge bases · 168 Slash commands · 165 Plugin system · 170 Tool registration protocol · 166 Packaged for agent apps · 169 Rule packs · 194 Domain: software engineering · 193 Domain: local scientific models · 190 Domain: research infrastructure · 186 Domain: multi-omics · 187 Domain: protein design · 173 Domain: proteomics · 175 Domain: therapeutic reasoning · 176 Domain: healthcare AI · 179 Domain: neuroscience · 185 Domain: lab automation · 192 Domain: regulatory · 177 Domain: animal welfare · 195 Domain: business and content

### 6. Research workflow
217 Claims index · 212 Claim and number verification · 209 Retraction checks · 213 Contradiction finding · 215 Source quality scoring · 208 Journal quality scoring · 207 Metadata enrichment · 199 Paper discovery (citation graph) · 200 Reference manager integration · 206 Per-source digests · 204 Evidence reranking · 214 Source independence audit · 198 Citable non-paper sources · 223 Coverage matrix · 222 Adversarial critics · 220 Depth tiers · 219 Recursive research tree · 202 Literature screening · 228 Research tree with dead ends · 229 Research capture · 233 Provenance per artifact · 231 Agent-native research artifact · 232 Shareable research package · 251 Manuscript version control · 235 Rigor review · 252 Research benchmarks · 245 Quality watchdog · 221 Report register controls · 224 Adaptive engine selection · 227 Hypothesis co-creation · 237 Experiment design · 244 Result analysis · 238 Experiment code generation · 240 Self-healing experiment runs · 239 Paper-to-code · 201 Code and dataset collection · 234 Reproducibility manifests · 236 Ask the artifact · 230 Predict-before-act · 249 Rebuttal drafting · 250 Encyclopedia-style article · 253 Narrated research film · 242 Incremental experiments · 243 Proceed/refine/pivot · 241 Domain-specialist executors
