# Cross-check B — catalogue categories 7–12 × Zaeon code

Method: read-only grep/read of the worktree (lib, app, components, services, infra, scripts, apps, agent-gateway, .claude/skills, .github/workflows, prisma/schema.prisma, package.json, compose files). Matches in example content (lib/estudos/cadernos, *vitrine*, *exemplo*, public/locales, tests) were ignored. Status: PRESENT = wired; PARTIAL = related code, capability as described not there; ABSENT = nothing found. "?" = looked, still unsure. Nothing was built or run, so flags that are off in production are noted only where the code says so.

## 7. Learning & teaching

| # | Capability | Status | Evidence | What is missing |
|---|---|---|---|---|
| 254 | Diagnostic before teaching | ABSENT | grep: none (lib/coletivo/teste.ts is a gate test, not a diagnostic) | Short pre-study diagnostic using answers, confidence and learner reasoning |
| 255 | Mastery gates | PRESENT | lib/skilltree/progress.ts (MASTERY_THRESHOLD, locked nodes) | |
| 256 | Visible dependency map | PRESENT | components/study/SkillTreePanel.tsx + lib/skilltree/generate.ts | |
| 257 | Predict, explain, check loop | PARTIAL | lib/aula-interativa/contrato.ts (explain + checks between lessons) | Prediction step before explaining; repair of detected confusions |
| 258 | Separate practice sessions | PARTIAL | components/study/PraticaDaLicao.tsx; roulette pool in lib/aulas/blockTypes.ts | Varied unnamed-idea problems, adaptive hints, daily practice |
| 259 | Guided learning | PRESENT | lib/estudo/passos.ts; lib/estudos/harness.ts (percurso) | |
| 260 | Question bank | PARTIAL | prisma AulaQuestion / QuestProva (questions live inside one lesson) | Cross-lesson bank by category, bookmarks, reference in chat, reuse |
| 261 | Quizzes with AI grading | PARTIAL | lib/aulas/grade.ts (deterministic; open answers go to manual grading) | AI grading of short/open answers in real time |
| 262 | Question and assessment generation | PRESENT | app/api/aulas/generate; lib/coletivo/teste.ts; lib/quest/prova.ts | |
| 263 | Flashcards and review export | PARTIAL | app/api/studio/flashcards; .claude/skills/anki-flashcards (how-to skill only) | Anki (.apkg/CSV) export, calendar (.ics) export, per-card spaced repetition |
| 264 | Learning journal and dashboard | PARTIAL | components/study/MeusEstudosFeed.tsx; lib/estudo/gerador/sugestoes.ts | Journal of what was studied; next-study suggestion from agent memory |
| 265 | Living books | PARTIAL | lib/estudo/gerador (study with chapters, editable, shareable) | Compile-from-sources book streamed while compiling; cost estimate first |
| 266 | Immersive reading | PRESENT | app/research-lab/PdfViewer.tsx + lib/chat/irParaFontePdf.ts | |
| 267 | Annotations and highlights | PARTIAL | app/research-lab/PdfViewer.tsx (citation bbox highlight); lib/trechos | User highlights, margin notes, select-to-translate, listen-to-selection, note→passage links |
| 268 | Video-based learning | PARTIAL | lib/estudo/gerador/video.ts; app/api/study/youtube | Immersive mode over the video transcript (timestamps, notes, ask-at-time) |
| 269 | One-click lesson generation | PRESENT | lib/estudo/propor.ts → lib/estudo/gerador/criar.ts | |
| 270 | Narrated slide scenes | PARTIAL | lib/videodoc/roteiro.ts (slides, fala, legenda, alvo highlight) | Laser pointer; confirm the highlight works as a spotlight |
| 271 | Interactive lesson types | PRESENT | lib/estudo/gerador/visual.ts (3D, simulation, mind map, codelab) | |
| 272 | AI teacher operates the interface | PARTIAL | lib/guia/motor.ts (nudges); videodoc "alvo" | Agent setting simulation conditions / highlighting inside a running interactive |
| 273 | Multi-agent classroom | PARTIAL | lib/conselho/orquestrador.ts; lib/canal/agentesSalas.ts | AI classmates with personas that discuss, debate and call on the learner in-lesson |
| 274 | Ask about any lesson element | PARTIAL | components/estudo/Visor.tsx (onDuvida on each text part) | Asking about a specific slide element, interactive or drawing |
| 275 | Live whiteboard | PARTIAL | lib/aula-interativa (scripted stage beats); lib/caderno/cartolina.ts | Tutor drawing/writing strokes on a board in real time |
| 276 | Streamed drawing protocol | ABSENT | grep: none | Streaming protocol of narration + drawing ops with fast first stroke |
| 277 | Interruption with board state | ABSENT | grep: none (lib/estudos/falaBoard.ts is human voice/chat on a board) | Board state sent with the interrupting question; tutor resumes same board |
| 278 | Learner drawing exercises | ABSENT? | grep: none for CADERNO_DRAW / drawing correction | Learner draws; tutor corrects in place (memory mentions a draw router; not found here) |
| 279 | Draggable parametric widgets | PARTIAL | components/chat/Simulacao.tsx; components/chat/GeometriaDinamica.tsx | Predict-then-check flow validated locally |
| 280 | Lesson replay and gallery | PARTIAL | components/aula-interativa/AulaPlayer.tsx | Speed control; filterable gallery of lessons |
| 281 | Project-based learning | PARTIAL | prisma EstudoTarefa; lib/forja/projetoDoCurso.ts; lib/conselho/acompanhar/padrinho.ts | Role choice, milestone plan, coordinated mentor/planner/coder agents |
| 282 | Verified programming projects | PARTIAL | lib/forja/licaoCurada.ts (sandbox test run by the learner) | Offline sandbox verification before a project is published |
| 283 | Course-building agent | PARTIAL | lib/estudo/publicarCurso.ts; app/api/aulas/generate-block | Conversational agent with validated create/edit/reorder/inspect/repair tools |
| 284 | Teaching-style skills | ABSENT | grep: none | Switchable lesson style (lecture, workshop, interactive, vocational) |
| 285 | Courses with an embedded tutor | PRESENT | components/study/SalaCurso.tsx; components/estudo/ConversaDaLicao.tsx | |
| 286 | Learner and guardian accounts | PARTIAL | lib/estudo/progressoAlunoServer.ts (server-side progress per account) | Guardian accounts linked to learners |
| 287 | Persistent tutor companions | PARTIAL | lib/agent/mentors.ts; prisma PluggedMentor; lib/whatsapp | Per-companion library and skills; channels beyond WhatsApp |
| 288 | Study notebooks | PRESENT | prisma StudySpace/StudyItem; lib/study/blockMarkdown.ts | |
| 289 | Step-by-step problem solving | PRESENT | lib/chat/passos.ts (PassosMatematica) | |
| 290 | Math animation | PARTIAL | components/chat/GeometriaDinamica.tsx (JSXGraph, interactive) | Rendered animations of mathematical explanations (Manim-style) |
| 291 | Generated video lessons | PRESENT | lib/estudo/gerador/roteiroAula.ts + lib/studio/video-pipeline.ts | |
| 292 | Teaching-effectiveness evaluation | ABSENT | grep: none (lib/paper-orquestra/avaliar.ts scores documents) | Scoring lessons for knowledge transfer, aesthetics, efficiency |
| 293 | Marked-up visual explanations | PARTIAL | lib/ilustracao; components/estudo/Ilustracao.tsx | Arrows/labels over arbitrary images; figures cropped out of PDFs |
| 294 | Course and lesson exports | ABSENT | grep: none (no pptx/zip/offline HTML for courses) | PPTX, single offline HTML, resource pack, portable ZIP, board PDF |
| 295 | Lesson registry | PARTIAL | app/marketplace; app/plugin-store | Community registry of skills and interactive lessons as inline cards |
| 296 | Mind maps | PRESENT | app/api/studio/mindmap; lib/studio/mindmap-layout.ts | |
| 297 | Lessons from chat apps | PARTIAL? | lib/whatsapp/inbound.ts (mentor via harness) | Generating a full classroom/study from a chat-app message or IDE |
| 298 | Tutor model comparison | PARTIAL | scripts/orquestra/arena.ts; lib/orquestra/console.ts (arena, admin) | Same lesson from two models side by side with blind review |

## 8. Visualization & media outputs

| # | Capability | Status | Evidence | What is missing |
|---|---|---|---|---|
| 299 | Charts | PRESENT | lib/agent/grafico.ts | |
| 300 | Mermaid and SVG diagrams | PRESENT | lib/chat/diagrama.ts; lib/studio/diagram.ts | |
| 301 | Diagrams on a real canvas | PARTIAL | components/studio/DiagramView.tsx (rendered, zoom, follow path) | Editable diagram canvas where the user moves and edits shapes |
| 302 | Diagram types and export formats | PARTIAL | lib/chat/diagrama.ts (flowchart, sequence, class, state, ER); DiagramView PNG/SVG | BPMN, journey map, animated connectors, multi-page, .drawio export |
| 303 | Redraw from image or document | PARTIAL? | lib/studio/materialDoPedido.ts (diagram from text material) | Screenshot, sketch or code turned into a diagram |
| 304 | Scoped and streamed diagram edits | ABSENT | grep: none | AI edits only selected shapes, streamed, aware of manual edits |
| 305 | Diagram version history | ABSENT | grep: none | Version cards with thumbnails, compare, restore, undo |
| 306 | Render self-check | PARTIAL | lib/octa/captura.ts (screenshot fed back to Octa agent) | Same look-and-fix loop for diagrams, figures, 3D scenes, video |
| 307 | Academic illustration pipeline | PARTIAL | lib/ilustracao/metodo.ts (assembled drawings from a reviewed stock) | Text+caption → paper figure via retrieve/plan/style/draw/critique agents |
| 308 | Parallel candidates with history | ABSENT | grep: none | Many candidate figures in parallel with refinement timeline |
| 309 | Image refinement and upscaling | ABSENT | lib/studio/imagen.ts (image generation switched off) | Edit-by-description, upscaling, re-proportioning |
| 310 | Infographics | ABSENT? | lib/agent/router.ts (keyword only) | Infographic generator in several types and styles |
| 311 | Publication figures | PARTIAL | lib/agent/grafico.ts; lib/chat/graficoDados.ts | Error bars, confidence intervals, print-resolution export, figure agent |
| 312 | Illustrations inside reports | PARTIAL | lib/imageInsert.ts (user drag-drop); lib/paper-orquestra/pipeline.ts | Generated or scraped images embedded automatically in reports |
| 313 | Interactive HTML visuals in chat | PRESENT | components/chat/Simulacao.tsx; components/estudo/Visor.tsx (srcdoc) | |
| 314 | 3D visualization | PRESENT | lib/visual3d/cena.ts; components/estudo/Cena3D.tsx | |
| 315 | Code-generated video | PARTIAL | lib/studio/video.ts (slides + narration via ffmpeg) | Video rendered from generated animation code |
| 316 | Narrated video with captions | PARTIAL | lib/studio/video-pipeline.ts; lib/videodoc/roteiro.ts (legenda) | Subtitle files (SRT/VTT) and chapters in the exported MP4 |
| 317 | Podcast generation | PRESENT | lib/studio/podcast-pipeline.ts | |
| 318 | Posters | ABSENT | grep: none | Scientific poster in LaTeX or PPTX |
| 319 | Dashboards | ABSENT | grep: none (Grafana in agent-gateway is ops only) | Agent-generated data dashboards |
| 320 | Research process map | PARTIAL | lib/map/grafo.ts; components/cerebro; lib/orquestra/trilha.ts | Research trajectory (searches, sources, decisions) as an interactive map/tree |
| 321 | Artifacts centre | PRESENT | components/studio/StudioDock.tsx; prisma StudioArtifact | |

## 9. Engineering outputs

| # | Capability | Status | Evidence | What is missing |
|---|---|---|---|---|
| 322 | Parametric CAD from text | PRESENT | lib/cad/gerar.ts (SolidCraft MCP; STEP + glTF) | |
| 323 | 2D cut profiles | ABSENT | grep: none (dxf) | DXF profiles and flat patterns |
| 324 | Mechanisms | ABSENT | grep: none in lib/cad | Joints and animated assemblies |
| 325 | Implicit models with sliders | ABSENT | grep: none | Implicit-surface models with per-parameter sliders |
| 326 | Live viewer and CAD studio | PARTIAL | components/studio/CadView.tsx (PNG + glTF viewer) | Live update beside chat, drawings, versions, hand editing |
| 327 | Circuit boards | PARTIAL | .claude/skills/kicad-eletronica (how-to skill only); lib/montagem (breadboard bench) | Schematic/PCB place-and-route, DRC, fabrication files |
| 328 | Manufacturability checks | PARTIAL | .claude/skills/freecad-cad (how-to skill only) | Automated machining/sheet-metal/moulding/print checks with fixes |
| 329 | Stress analysis | ABSENT | grep: none | Finite-element stress, safety factor, displacement on the model |
| 330 | Engineering drawings | ABSENT | grep: none | Dimensioned PDF sheets with views and title block |
| 331 | Photoreal renders | PARTIAL | .claude/skills/blender-3d (how-to skill only) | Rendered stills/turntables produced by the product |
| 332 | Fabrication hand-off | ABSENT | grep: none | Cutting-service check, slicing, quote behind approval |
| 333 | Robot descriptions | ABSENT | grep: none (urdf/mjcf/srdf) | URDF/SRDF/MJCF export |
| 334 | Cloud architecture diagrams | PARTIAL | lib/studio/diagram.ts (Archify architecture diagrams) | AWS/Azure/GCP/Kubernetes icon sets |
| 335 | Infrastructure code to diagram | ABSENT | grep: none | Terraform/CDK/CloudFormation → diagram |
| 336 | Implementation planning and architecture | PRESENT | lib/orquestra/plano.ts; lib/blueprint/fases.ts; lib/octa/agente.ts (plan step) | |
| 337 | Test-driven workflow | ABSENT | grep: none | Agent recording red/green/refactor evidence and coverage |
| 338 | Fresh-context code review | PARTIAL | .claude/skills/revisao-fresca (runtime ts, for documents/specs) | Separate-context reviewers for code, language-specific |
| 339 | Issue triage | ABSENT | grep: none (lib/chore/triagem.ts triages chat messages) | GitHub issue verify, dedupe, rate, answer, split |
| 340 | Build repair and test agents | PARTIAL | lib/octa/pedidoCorrecao.ts; lib/octa/captura.ts | Agent runs builds/tests and writes browser end-to-end tests |
| 341 | Cleanup and docs upkeep | ABSENT | grep: none | Dead-code removal and doc/code-map upkeep agents |
| 342 | Security review of code | PARTIAL | lib/pentest; infra/pentagi-engine; .claude/skills/lgpd-scan | OWASP-style reviewer over the learner's code |
| 343 | Coding-agent control centre | PARTIAL | apps/zaeon-hermes-mac; lib/orquestra/console.ts | Several coding agents on Docker/VM/cloud, container per conversation |
| 344 | Coding agent across surfaces | PARTIAL | lib/octa (web); apps/desktop (Tauri shell) | Terminal and CI surfaces on one shared session store |
| 345 | Internal web apps | PARTIAL | lib/octa/publicar.ts; prisma OctaPublicacao (GitHub Pages, public) | Publishing apps scoped to chosen people |
| 346 | Harness tuning agent | PARTIAL | .github/workflows/revisao-roteamento.yml; prisma RevisaoRoteamento | Agent that audits and tunes the whole harness configuration |

## 10. Collaboration & channels

| # | Capability | Status | Evidence | What is missing |
|---|---|---|---|---|
| 347 | Multi-user isolated workspaces | PRESENT | app/api/user-space; app/workstation/admin/modules/InviteGroupsModule.tsx | |
| 348 | Scopes per person, channel and bot | PARTIAL | lib/canal/memoria.ts; lib/llm/teto.ts (per-agent cap) | Own files, permissions, schedules and sandbox per person/channel/bot |
| 349 | Agent inside team chats | PRESENT | lib/canal/agent-turn.ts; lib/canal/mention.ts | |
| 350 | Shared content with private state | PRESENT | lib/coletivo/progresso.ts; prisma AulaProgress | |
| 351 | Admin policy console | PARTIAL | app/workstation/admin/modules (agents, plugins, invites, voice); prisma SystemSetting | Allowed-models list, sharing rules, quotas and feature switches in one console |
| 352 | Sharing links | PARTIAL | components/estudo/LinkDeConvite.tsx; app/c/[token]; app/verificado/[slug] | Read-only conversation snapshot link, expiring or scoped, no login |
| 353 | Public read-only showcase | PRESENT | lib/estudos/vitrine.ts; app/verificado/[slug] | |
| 354 | Guest pages and embeddable chat | ABSENT | grep: none | Guest pages, embeddable chat widget, guest management |
| 355 | Messaging channels | PARTIAL | lib/whatsapp (only channel; lib/canais/adapters has only log.ts) | Telegram, Discord, Slack and other adapters |
| 356 | Email channel | PARTIAL | lib/email.ts (login codes only) | Agent receiving/answering email; results delivered by email |
| 357 | Cross-surface continuity | PARTIAL? | prisma WhatsAppLink; lib/whatsapp/zaeon/contexto.ts | Same transcript and settings visible across chat app and web |
| 358 | Device pairing | PARTIAL | lib/auth/appLogin.ts (one-time code pairs the desktop app; flag off) | Pairing a phone/second device to a running agent session |
| 359 | Concurrent editing | PRESENT | lib/estudos/board-server.ts (ops patch + conflict); lib/canal/atomico.ts | |
| 360 | Assigning agents to users | PARTIAL | prisma PluggedMentor; Connector.enabledForAgents | Admin assigning specific companions to specific users |
| 361 | Team skill and memory sharing | ABSENT | lib/agent/skills.ts (repo-only skills) | Sharing skills and reviewed memories with a team via grants |
| 362 | Agent-to-agent context drop | ABSENT | grep: none | Handing a file/folder to another agent through one URL |
| 363 | Projects and notebooks | PARTIAL | prisma ResearchWork / StudySpace / Estudo; lib/chat/threads.ts | Per-project instructions and document shelf |
| 364 | Cross-device sync options | PARTIAL | account-based sync only (lib/chat/contaNoNavegador.ts) | Object storage, WebDAV, Git sync; mirror backup; remote knowledge base |
| 365 | Notifications and escalation | PARTIAL | lib/notificacoes/central.ts (in-app bell); lib/whatsapp/zaeon/lembretes.ts | Task-finished/paused notices to chat or webhooks; escalation chain |

## 11. Automation & operations

| # | Capability | Status | Evidence | What is missing |
|---|---|---|---|---|
| 366 | Scheduled tasks | PARTIAL | lib/chore/catalogo.ts (9 fixed chores); prisma ZaeonLembrete; .github/workflows/cofres.yml | User-defined recurring agent tasks, natural-language schedules, rubric-graded runs |
| 367 | Scheduled delivery and subscriptions | PARTIAL | lib/chore/catalogo.ts (digest, feed_novos → channel post) | Topic subscriptions with digests delivered to chat app or inbox |
| 368 | Webhook-triggered agents | PARTIAL | app/api/whatsapp/webhook/route.ts (WhatsApp only) | Generic inbound webhooks (e.g. GitHub) starting an agent run |
| 369 | App event triggers | ABSENT | grep: none | Events from connected apps starting the agent |
| 370 | Watches | PARTIAL | lib/chore/catalogo.ts (checar_pagina with diff cursor) | User-set standing watch with its own schedule and follow-up action |
| 371 | Outbound lifecycle webhooks | ABSENT | grep: none | Webhooks emitted on memory or run events |
| 372 | Durable workflow graphs | ABSENT | grep: none (boards are study boards, not workflows) | Visual workflows with triggers, approvals, pause/resume, run history |
| 373 | Background tasks and task board | PARTIAL | lib/queue/chat-worker.ts; prisma OrquestraTarefa (board only in Hermes/admin) | User-facing task board and completion notifications |
| 374 | Batch runs | PARTIAL | scripts/orquestra/arena.ts; scripts/estudo-laboratorio (developer scripts) | Product CLI that processes many papers/topics/figures in parallel |
| 375 | Trajectory generation for training | PARTIAL | lib/orquestra/console.ts (trajectory export); lib/chat/feedbackDataset.ts | Batch generation of compressed trajectories as a training set |
| 376 | Doctor command | PARTIAL | .github/workflows/vps-diag.yml; scripts/provar-chaves.mjs; app/api/health | One command checking install, models, dependencies and deployment |
| 377 | Token and cost tracking | PRESENT | lib/llm/ledger.ts; app/workstation/admin/modules/PoolPainel.tsx | |
| 378 | Budget caps | PARTIAL | lib/llm/teto.ts (daily token cap per agent; enforced only for autonomous turns) | Per-run/per-user money budget that pauses, with threshold alerts |
| 379 | Cost estimate before running | ABSENT | grep: none | Expected cost shown for approval before a large job |
| 380 | Tracing | ABSENT | grep: none (langfuse/langsmith/otel) | Export of runs to a tracing backend with operator policy |
| 381 | Per-step telemetry | PRESENT | lib/octa/trace.ts (ms, tokens, model per step); lib/orquestra/trilha.ts | |
| 382 | Harness step inspection | PARTIAL | lib/orquestra/trilha.ts; apps/zaeon-hermes-mac (task detail) | Replay of failed steps and benchmarking from the trail |
| 383 | Evaluation harness | PRESENT | lib/octa/evals; .github/workflows/octa-evals.yml; scripts/eval-chat | |
| 384 | Service metrics and admin CLI | PARTIAL | agent-gateway/observability (Prometheus + Grafana, gateway only) | Metrics for the main app; admin CLI for migrations/repairs/stuck jobs |
| 385 | Recycle bin and archives | PARTIAL | lib/useTrash.ts (research-room files, localStorage) | Server-side recycle bin for chats and studies, recoverable until purge |
| 386 | Data backup | ABSENT | grep: none (no mongodump/pg_dump job) | Scheduled backup or mirror of databases and files |
| 387 | Setup wizard | ABSENT | grep: none | Guided configuration of models, harness and deployment |
| 388 | Prompt caching and optimization | PARTIAL? | lib/llm/usage.ts (counts cached tokens); no cache_control found | Explicit prompt caching; one-click prompt rewrite |

## 12. Platform, security & deployment

| # | Capability | Status | Evidence | What is missing |
|---|---|---|---|---|
| 389 | Desktop apps | PARTIAL | apps/desktop (Tauri); .github/workflows/app-windows.yml | macOS/Linux builds of the main app; in-app updater |
| 390 | Mobile access | PRESENT | apps/android (TWA); app/manifest.ts | |
| 391 | Web, terminal and CLI surfaces | PARTIAL | web + apps/desktop | Terminal UI and CLI for the same agent |
| 392 | Headless JSON mode | ABSENT | grep: none | Single-shot/streaming JSON CLI for scripts and CI |
| 393 | HTTP API | PARTIAL | app/api/* (session-cookie internal routes) | Documented public API with API keys |
| 394 | SDKs | ABSENT | grep: none | Client SDKs |
| 395 | Embeddable library and components | ABSENT | grep: none | Core packaged as library or UI components |
| 396 | Self-hosting packages | PARTIAL | Dockerfile; docker-compose.yml; infra/zaeon-models (built for the own VPS) | Generic installer, documented env, Helm/cloud templates, LICENSE file |
| 397 | Offline and air-gapped operation | PARTIAL | app/offline/page.tsx; lib/pwa (offline page only) | Running without internet or account, assets inlined |
| 398 | Fully local models | PARTIAL | infra/zaeon-models; lib/llm/local.ts | A switch that keeps every role local (some roles call Claude) |
| 399 | N model providers / OpenAI-compatible endpoints | PARTIAL | infra/litellm.config.yaml (9 model entries via LiteLLM) | User/admin adding arbitrary providers or compatible endpoints |
| 400 | Subscription sign-in | ABSENT | grep: none | Using a Claude/ChatGPT/Copilot subscription instead of an API key |
| 401 | Storage backends | PARTIAL | prisma (MongoDB) + pgvector (lib/rag) + Redis, fixed | Selectable backends (SQLite, object storage) |
| 402 | Interface languages | PRESENT | public/locales (de en es fr ko pt zh) | |
| 403 | Authentication options | PARTIAL | src/lib/auth.ts (Google OAuth, credentials, email code); lib/invite-codes.ts | OIDC, magic link, API key, anonymous single-user, signed-token gateway |
| 404 | Per-user encrypted database | ABSENT | grep: none | Separate encrypted database per user |
| 405 | Secure credential storage | PRESENT | lib/octa/secrets.ts (AES-256-GCM); lib/projects/crypto.ts | |
| 406 | Egress and privacy modes | PARTIAL | lib/chore/catalogo.ts (route by content origin); lib/canais/noPiiExterno.ts | Per-run egress scope; user-facing privacy mode |
| 407 | No telemetry | PARTIAL? | package.json (no analytics SDK found); lib/chat/feedbackDataset.ts (stays local) | A stated, enforced no-telemetry/opt-in policy |
| 408 | Prompt-injection defence | PRESENT | lib/octa/untrusted.ts; lib/octa/guard.ts | |
| 409 | SSRF and rebinding protection | PRESENT | lib/scholar/ssrf.ts; services/leitor-proxy/guarda.mjs | |
| 410 | Credentials kept from the agent | PARTIAL | lib/octa/secrets.ts (vault + audit); Connector.authRef (env name only) | Scanning prompts for keys; blocking secret files outside Octa |
| 411 | Agent configuration security scan | ABSENT | grep: none (scripts/vet-*.mjs audit dependencies only) | Scanner over prompts, hooks, MCP config, permissions with CI gate |
| 412 | Destructive-action gating | PARTIAL | lib/octa/permissao.ts; lib/chore/permit.ts (Octa and chores only) | Confirmation gate in the main chat agent for deletions/payments |
| 413 | Supply-chain security | PARTIAL | scripts/vet-audit.mjs (npm audit gate); Dockerfile (non-root USER) | Signed images, provenance, SBOM, dependency age filter |
| 414 | Audit log and log redaction | PARTIAL | prisma OctaSecretAudit / SystemLog; lib/pentest/audit.ts; lib/octa/noPii.ts | Audit of MCP calls and agent actions across the product |
| 415 | Quotas and billing | PARTIAL | lib/plans.ts; lib/pagamentos/cobranca.ts; prisma EstudoGeracaoUso | In-app credit purchase tied to usage quotas (verify payment provider is live) |
| 416 | Themes and shortcuts | PARTIAL | lib/skins/variaveis.ts (preset skins) | Custom themes/theme files; a shortcut map |
| 417 | Editable prompts | ABSENT? | grep: none (prompts are constants in code; Hermes console only shows them) | User-visible, editable system and stage prompts |
| 418 | Cross-harness installer | ABSENT | grep: none | Installer for many agent apps with state, repair, dry run |
| 419 | Managed cloud option | PRESENT | .github/workflows/deploy.yml (hosted product) | |
| 420 | Host extension hooks and layered configuration | ABSENT | grep: none (env flags + SystemSetting only) | Extension points for tenants/auth/storage; cascading config with locks |
| 421 | Workspace migration | ABSENT | grep: none | Export/import of a workspace (sessions, memory, courses) between deployments |

## ABSENT and PARTIAL, most valuable first

### 7. Learning & teaching
1. 254 Diagnostic before teaching
2. 263 Flashcards and review export (Anki/calendar, spaced repetition)
3. 261 Quizzes with AI grading (open answers)
4. 257 Predict, explain, check loop
5. 258 Separate practice sessions
6. 267 Annotations and highlights
7. 264 Learning journal and dashboard
8. 275 Live whiteboard / 276 Streamed drawing protocol / 277 Interruption with board state / 278 Learner drawing exercises
9. 260 Question bank
10. 294 Course and lesson exports
11. 274 Ask about any lesson element
12. 272 AI teacher operates the interface
13. 273 Multi-agent classroom
14. 283 Course-building agent
15. 268 Video-based learning
16. 265 Living books
17. 281 Project-based learning / 282 Verified programming projects
18. 279 Draggable parametric widgets
19. 290 Math animation
20. 292 Teaching-effectiveness evaluation
21. 293 Marked-up visual explanations
22. 280 Lesson replay and gallery / 270 Narrated slide scenes (laser)
23. 287 Persistent tutor companions
24. 286 Learner and guardian accounts
25. 284 Teaching-style skills
26. 295 Lesson registry
27. 297 Lessons from chat apps
28. 298 Tutor model comparison

### 8. Visualization & media outputs
1. 320 Research process map
2. 306 Render self-check
3. 301 Diagrams on a real canvas / 304 Scoped and streamed edits / 305 Version history
4. 307 Academic illustration pipeline / 311 Publication figures
5. 316 Narrated video with captions (subtitle files, chapters)
6. 312 Illustrations inside reports
7. 302 Diagram types and export formats / 303 Redraw from image or document
8. 315 Code-generated video
9. 310 Infographics / 318 Posters
10. 319 Dashboards
11. 308 Parallel candidates / 309 Image refinement and upscaling

### 9. Engineering outputs
1. 326 Live viewer and CAD studio
2. 327 Circuit boards
3. 338 Fresh-context code review / 342 Security review of code
4. 340 Build repair and test agents / 337 Test-driven workflow
5. 330 Engineering drawings / 323 2D cut profiles
6. 328 Manufacturability checks / 329 Stress analysis
7. 324 Mechanisms / 325 Implicit models with sliders
8. 345 Internal web apps
9. 343 Coding-agent control centre / 344 Coding agent across surfaces
10. 346 Harness tuning agent
11. 334 Cloud architecture diagrams / 335 Infrastructure code to diagram
12. 339 Issue triage / 341 Cleanup and docs upkeep
13. 331 Photoreal renders / 332 Fabrication hand-off / 333 Robot descriptions

### 10. Collaboration & channels
1. 352 Sharing links (read-only snapshot, expiring)
2. 355 Messaging channels (beyond WhatsApp)
3. 363 Projects and notebooks (instructions + shelf)
4. 365 Notifications and escalation
5. 361 Team skill and memory sharing
6. 356 Email channel
7. 351 Admin policy console
8. 348 Scopes per person, channel and bot
9. 357 Cross-surface continuity / 358 Device pairing
10. 354 Guest pages and embeddable chat
11. 360 Assigning agents to users
12. 364 Cross-device sync options
13. 362 Agent-to-agent context drop

### 11. Automation & operations
1. 366 Scheduled tasks (user-defined) / 367 Scheduled delivery / 370 Watches
2. 386 Data backup
3. 373 Background tasks and task board
4. 378 Budget caps / 379 Cost estimate before running
5. 380 Tracing / 382 Harness step inspection
6. 385 Recycle bin and archives
7. 376 Doctor command
8. 368 Webhook-triggered agents / 369 App event triggers / 371 Outbound webhooks
9. 372 Durable workflow graphs
10. 388 Prompt caching and optimization
11. 384 Service metrics and admin CLI
12. 374 Batch runs / 375 Trajectory generation for training
13. 387 Setup wizard

### 12. Platform, security & deployment
1. 396 Self-hosting packages (incl. missing LICENSE)
2. 393 HTTP API / 394 SDKs / 392 Headless JSON mode / 391 CLI surface
3. 412 Destructive-action gating (main agent)
4. 414 Audit log and log redaction / 410 Credentials kept from the agent
5. 417 Editable prompts
6. 398 Fully local models / 399 Providers and compatible endpoints
7. 421 Workspace migration
8. 406 Egress and privacy modes / 407 No telemetry
9. 413 Supply-chain security / 411 Agent configuration security scan
10. 389 Desktop apps (macOS/Linux, updater)
11. 403 Authentication options
12. 415 Quotas and billing
13. 416 Themes and shortcuts
14. 397 Offline operation / 401 Storage backends
15. 395 Embeddable library / 420 Extension hooks and layered config
16. 400 Subscription sign-in / 404 Per-user encrypted database / 418 Cross-harness installer
