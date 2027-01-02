# Recontagem da lista de conferência (01/01/2027)

Os 421 recursos de `docs/LACUNAS_OPEN_SOURCE.md`, um por um, contra o código da main no commit do PR #1047.

**Como foi feita.** Dois agentes de leitura, metade da lista cada, sem rodar nada: conferiram que cada caminho citado existe e, nos itens que mudaram de estado, abriram o arquivo ou quem o usa fora de teste. Critério estreito: **inteiro** só quando o recurso do catálogo está entregue e tem caminho de uso (rota, tela ou ferramenta que a agente chama); **metade** quando só parte existe; na dúvida, o estado menor. Uma amostra das promoções a inteiro foi reconferida à mão (uma caiu para metade: 407).

**O que esta contagem não mede:** qualidade, uso com conta real, nem se a chave está ligada em produção.

| | Início (31/12) | Agora |
|---|---|---|
| Inteiros | 72 | 106 |
| Pela metade | 210 | 264 |
| Ausentes | 139 | 51 |
| Cobertura (inteiro 1, metade 0,5) | 42% | 57% |

Movimento desde o início: 10 de ausente para inteiro, 24 de metade para inteiro, 78 de ausente para metade. Nenhum item caiu de estado.

## Ausentes que restam

| Nº | Recurso |
|---|---|
| 29 | Remote approval |
| 42 | Agent fleets in one process |
| 48 | Authenticated crawling |
| 49 | Blocked-fetch escalation queue |
| 54 | Pluggable execution backends |
| 57 | Background commands |
| 59 | Pluggable filesystem backends |
| 60 | Remote compute submission |
| 61 | Hardware-aware execution |
| 62 | GPU capacity quotes |
| 64 | Video generation |
| 66 | Voice cloning |
| 69 | Audio and video understanding |
| 71 | OAuth app integrations with triggers |
| 72 | Bundled tool gateway |
| 73 | Catalogue of runnable CLI apps |
| 81 | Audio as a source |
| 83 | Wide multimodal parsing |
| 89 | PPTX import preserving layout |
| 91 | Redline editing of Word files |
| 92 | PDF editing |
| 93 | In-place Excel and PowerPoint edits |
| 137 | RAG engine choice |
| 142 | Bring your own retriever |
| 159 | Product exposed as an MCP server |
| 163 | MCP knowledge bases and image results |
| 173 | Domain: proteomics and mass spectrometry |
| 175 | Domain: therapeutic reasoning |
| 176 | Domain: healthcare AI and biosignals |
| 177 | Domain: preclinical animal welfare |
| 179 | Domain: neuroscience and electrophysiology |
| 185 | Domain: lab automation and lab records |
| 186 | Domain: multi-omics and systems biology |
| 187 | Domain: protein engineering and design |
| 239 | Paper-to-code |
| 276 | Streamed drawing protocol |
| 277 | Interruption with board state |
| 278 | Learner drawing exercises |
| 304 | Scoped and streamed diagram edits |
| 308 | Parallel candidates with history |
| 309 | Image refinement and upscaling |
| 354 | Guest pages and embeddable chat |
| 361 | Team skill and memory sharing |
| 362 | Agent-to-agent context drop |
| 369 | App event triggers |
| 386 | Data backup |
| 392 | Headless JSON mode |
| 394 | SDKs |
| 395 | Embeddable library and components |
| 400 | Subscription sign-in |
| 404 | Per-user encrypted database |

## Item a item

| Nº | Recurso | Antes | Agora | Evidência | O que falta |
|---|---|---|---|---|---|
| 1 | Task planning and decomposition | metade | inteiro | `components/chat/PassosDoTurno.tsx` | passos narrados nos dois chats; plano e laço no lib/agent/aura-harness.ts |
| 2 | Reviewable plan artifact | metade | metade | `lib/chat/planoEditado.ts` | plano editado vai como texto; não trava ferramentas nem aprova passo a passo |
| 3 | Workflow preview and dry run | ausente | inteiro | `lib/agent/planoPrevia.ts` | "O que você faria?" mostra os passos sem rodar |
| 4 | Sub-agents with isolated context | inteiro | inteiro | `lib/orquestra/enxame.ts` |  |
| 5 | Per-sub-agent restrictions | metade | metade | `lib/orquestra/enxame.ts` | lista de ferramentas por parte existe; nenhum motor define teto, sem prova real |
| 6 | Sub-agents in separate git worktrees | ausente | metade | `lib/agent/worktreesParalelos.ts` | Bancada só monta o plano; não cria worktrees nem inicia agentes |
| 7 | Sub-agent inspection and recovery | metade | metade | `lib/orquestra/trilha.ts` | trilha guardada e leitor na Bancada; sem tela do filho nem recuperar lote |
| 8 | Role-based agent teams | inteiro | inteiro | `lib/conselho/especialistas.ts` |  |
| 9 | External coding agents as teammates | metade | metade | `lib/agentic-skill/runner.ts` | sem ligação ACP com Claude Code/Codex locais dentro do produto |
| 10 | Multi-model orchestration | metade | metade | `lib/orquestra/verificador.ts` | sem revisão independente por modelo de outro fornecedor |
| 11 | Structured multi-agent debate | inteiro | inteiro | `lib/conselho/orquestrador.ts` |  |
| 12 | Goals with completion checks | ausente | metade | `lib/agent/preferenciasDoTurno.ts` | meta escrita pela pessoa; conferência é do próprio modelo, sem nova tentativa por código |
| 13 | Rubric and independent grader | metade | metade | `lib/agent/examiner.ts` | rubricas internas fixas; sem rubrica por tarefa guiando revisões no chat |
| 14 | Goal budgets and stall detection | metade | metade | `lib/agent/estagnacao.ts` | tetos e detector de estagnação ligados; falta pausar e retomar |
| 15 | Context compaction | metade | metade | `lib/chat/roteiroDoQueSaiu.ts` | roteiro por recorte sem modelo; sem resumo de verdade nem comando de compactar |
| 16 | Instructions that survive compaction | ausente | inteiro | `lib/agent/preferenciasDoTurno.ts` | âncora do primeiro pedido volta inteira (app/api/ai/chat/route.ts) |
| 17 | Tool-output offloading and compression | ausente | metade | `lib/agent/toolSaida.ts` | só abrir_url guarda; fica na memória do processo, some no reinício |
| 18 | Context usage visibility | ausente | metade | `components/chat/AvisoDeJanela.tsx` | aviso por estimativa de letras; sem medidor nem ponto de retomada forçado |
| 19 | Step procedures loaded on demand | metade | metade | `lib/agent/skills.ts` | só corpo de skill sob demanda; instruções das etapas vão todas de início |
| 20 | Lifecycle hooks | ausente | metade | `lib/agent/ganchos.ts` | dois ganchos internos que só avisam; não bloqueiam, sem compactação nem sessão |
| 21 | Durable background runtime | inteiro | inteiro | `lib/queue/chat-worker.ts` |  |
| 22 | Checkpoints and crash resume | metade | metade | `lib/octa/checkpoint.ts` | desfazer no Octa e refila; não retoma no passo exato |
| 23 | Session replay | metade | metade | `components/chat/ReverConversa.tsx` | relê pedido, passos e resposta; não repete evento a evento do trace |
| 24 | Session search and resume | metade | metade | `lib/chat/buscaNasMensagens.ts` | busca só no que o aparelho guarda; sem servidor nem favoritos |
| 25 | Undo, retry and regenerate | inteiro | inteiro | `components/chat/MensagemAcoes.tsx` |  |
| 26 | Conversation branching | metade | metade | `lib/chat/versoesCortadas.ts` | versões cortadas só leitura no aparelho; não é ramo que se troca |
| 27 | Approval modes | metade | metade | `lib/agent/preferenciasDoTurno.ts` | modo só consulta e níveis do Octa; falta pedir sim por ação, editar antes |
| 28 | Scoped grants and command policy | metade | metade | `lib/agent/navegadorPolitica.ts` | políticas fixas no código; sem concessões da pessoa nem arquivo de política |
| 29 | Remote approval | ausente | ausente |  |  |
| 30 | Per-stage human intervention modes | ausente | metade | `lib/agent/fluxoComAprovacao.ts` | só desenho na Bancada; não executa, sem histórico nem retomada |
| 31 | Confidence-driven pausing | ausente | metade | `lib/agent/planoPrevia.ts` | avisa confiança baixa; não pausa nem aprende quando perguntar |
| 32 | Mid-run steering | metade | metade | `lib/chat/interrompida.ts` | parar nos chats; não injeta orientação no turno em andamento |
| 33 | Queued follow-ups, stop and answer-now | metade | metade | `lib/chat/filaDeEnvio.ts` | fila e parar existem; falta responder agora; fila some ao recarregar |
| 34 | Clarifying-question toggle | metade | inteiro | `lib/agent/runChatTurn.ts` | chave tira o bloco de pergunta no servidor (semPerguntas) |
| 35 | Automatic capability routing | inteiro | inteiro | `lib/agent/router.ts` |  |
| 36 | Model fallback and retries | inteiro | inteiro | `lib/llm/pool.ts` |  |
| 37 | Per-capability model routing | inteiro | inteiro | `lib/llm/papeis.ts` |  |
| 38 | Reasoning-effort control | metade | metade | `lib/agent/preferenciasDoTurno.ts` | esforço muda revisões e tamanho; não muda o pensar nem mostra raciocínio |
| 39 | Autonomous loops | metade | metade | `lib/chore/run.ts` | tarefas fixas e revisão noturna; sem padrões de laço nomeados |
| 40 | Evidence-based completion | metade | metade | `lib/agent/ganchos.ts` | conferência de fábrica e citações; sem portão de teste/build antes do pronto |
| 41 | Agent personas | inteiro | inteiro | `lib/agent/mentors.ts` |  |
| 42 | Agent fleets in one process | ausente | ausente |  |  |
| 43 | Web search | inteiro | inteiro | `lib/search/web.ts` |  |
| 44 | Keyless search fallback chain | metade | metade | `lib/search/reserva.ts` | reserva só na Wikipédia; não é cadeia de buscadores |
| 45 | Self-hosted metasearch | inteiro | inteiro | `searxng/settings.yml` |  |
| 46 | Web page reader | inteiro | inteiro | `lib/agent/toolsWeb.ts` |  |
| 47 | JavaScript-rendered scraping | metade | metade | `services/agente-navegador/server.mjs` | leitor com navegador só para administrador, fora do turno comum |
| 48 | Authenticated crawling | ausente | ausente |  |  |
| 49 | Blocked-fetch escalation queue | ausente | ausente |  |  |
| 50 | Special source readers | metade | metade | `lib/agent/copiaArquivada.ts` | cópia do Internet Archive entra; transcrição de vídeo não |
| 51 | Agentic browser control | metade | metade | `services/agente-navegador/server.mjs` | clica e digita só em /agente para administrador; não pelo chat |
| 52 | Desktop and phone control | metade | metade | `.claude/skills/phoneuse-iphone` | só skill de orientação; nenhuma ferramenta dirige desktop ou celular |
| 53 | Sandboxed code execution | metade | inteiro | `lib/agent/toolExecutarCodigo.ts` | executar_codigo + services/sandbox-codigo, sem rede |
| 54 | Pluggable execution backends | ausente | ausente |  |  |
| 55 | One exec tool for every language | ausente | metade | `lib/agent/toolExecutarCodigo.ts` | ferramenta única roda só Python; sem shell nem outras linguagens |
| 56 | Notebooks and managed Python environment | metade | metade | `services/sandbox-codigo/server.py` | caderno por pessoa e figuras; sem tela de células, tabelas só texto, sem R |
| 57 | Background commands | ausente | ausente |  |  |
| 58 | Workspace file tools | metade | metade | `lib/octa/ideWorkspace.ts` | só projetos do Octa; sem pasta de trabalho para pesquisa e estudo |
| 59 | Pluggable filesystem backends | ausente | ausente |  |  |
| 60 | Remote compute submission | ausente | ausente |  |  |
| 61 | Hardware-aware execution | ausente | ausente |  |  |
| 62 | GPU capacity quotes | ausente | ausente |  |  |
| 63 | Image generation and editing | metade | metade | `app/api/studio/image/route.ts` | geração desligada (503); sem edição por instrução |
| 64 | Video generation | ausente | ausente |  |  |
| 65 | Text-to-speech | inteiro | inteiro | `lib/voice` |  |
| 66 | Voice cloning | ausente | ausente |  |  |
| 67 | Speech-to-text dictation | metade | metade | `lib/voice/useSTT.ts` | só reconhecimento do navegador; sem transcrição no servidor |
| 68 | Live voice conversation | metade | metade | `components/estudos/useFalaNoBoard.ts` | turnos de voz no board; sem conversa em tempo real interrompível |
| 69 | Audio and video understanding | ausente | ausente |  |  |
| 70 | Vision and image search | metade | metade | `lib/search/imagens.ts` | lê imagens e busca só no Wikimedia Commons; sem buscador geral nem reversa |
| 71 | OAuth app integrations with triggers | ausente | ausente |  |  |
| 72 | Bundled tool gateway | ausente | ausente |  |  |
| 73 | Catalogue of runnable CLI apps | ausente | ausente |  |  |
| 74 | Async long-running tools | metade | metade | `lib/queue` | filas por recurso; sem ferramenta assíncrona genérica com progresso e id |
| 75 | Tool composition and programmatic calling | ausente | metade | `lib/agent/cadeiaDePassos.ts` | cadeia de texto na Bancada; não encadeia as ferramentas do agente |
| 76 | Tool result caching | metade | metade | `lib/agent/cacheDeRede.ts` | cache de minutos na memória do processo; sem disco nem reuso offline |
| 77 | Rate limiting and polite crawling | metade | inteiro | `lib/leitor/educado.ts` | robots.txt, um pedido por site com espera, ligado em toolsWeb e chores |
| 78 | Office and text ingestion | metade | metade | `lib/rag/tabelaEHtml.ts` | PDF, Word, CSV, HTML, EPUB entram; Excel e PowerPoint não |
| 79 | OCR for scans and images | metade | metade | `pdf-loader/ocr.py` | PDF escaneado é lido por OCR (depois desta recontagem); imagem solta segue só pela visão do modelo |
| 80 | E-book formats | ausente | metade | `lib/docs/epub.ts` | EPUB entra; MOBI e AZW3 não |
| 81 | Audio as a source | ausente | ausente |  |  |
| 82 | Pluggable document parsers | metade | metade | `lib/pdf/ler.ts` | dois leitores fixos por caminho; sem escolha |
| 83 | Wide multimodal parsing | ausente | ausente |  |  |
| 84 | Figures, tables and equations from PDFs | metade | metade | `lib/agent/toolsAnexo.ts` | página inteira vai à visão; sem figura e tabela extraídas com legenda |
| 85 | Layout-aware parsing | metade | metade | `pdf-loader/main.py` | pula para a página; caixas não chegam à citação |
| 86 | Word generation from a template | metade | metade | `abnt-service/formatter.py` | Word ABNT e python-docx no sandbox; sem modelo enviado pela pessoa |
| 87 | Spreadsheets with formulas and charts | ausente | metade | `services/sandbox-codigo/requirements.txt` | openpyxl no sandbox escreve e baixa xlsx; não lê planilha enviada |
| 88 | Presentation generation | metade | metade | `lib/docs/deckDoChat.ts` | PPTX só texto a partir do JSON do chat; sem gráficos nem fórmulas |
| 89 | PPTX import preserving layout | ausente | ausente |  |  |
| 90 | PDF export | inteiro | inteiro | `app/api/documents/abnt-export` |  |
| 91 | Redline editing of Word files | ausente | ausente |  |  |
| 92 | PDF editing | ausente | ausente |  |  |
| 93 | In-place Excel and PowerPoint edits | ausente | ausente |  |  |
| 94 | Non-destructive editing | metade | metade | `prisma/schema.prisma` | histórico só de seções do documento; arquivo enviado não é versionado |
| 95 | In-app file previews | metade | metade | `lib/arquivo/zip.ts` | PDF e texto no app; ZIP e SVG só na Bancada; Office não |
| 96 | LaTeX writing and compiling | ausente | metade | `lib/docs/mdParaLatex.ts` | baixa o .tex; não compila nem mostra o PDF. Depois desta recontagem passou a inteiro: compila e mostra o PDF (`services/latex`, `lib/docs/latexServico.ts`) |
| 97 | LaTeX editor aids | ausente | metade | `lib/docs/conferirLatex.ts` | só conferência de LaTeX e BibTeX (Bancada e conferir_latex); sem editor |
| 98 | Document templates and project wizard | metade | metade | `lib/documento/tipoPeca.ts` | tipos fixos e skills de pôster e carta; sem galeria nem assistente |
| 99 | Markdown-to-LaTeX conversion | ausente | inteiro | `lib/docs/mdParaLatex.ts` | baixar em LaTeX nos Ajustes do chat |
| 100 | Markdown export | ausente | inteiro | `lib/docs/exportarMd.ts` | baixar a conversa em Markdown nos Ajustes do chat |
| 101 | Proposed-changes review | metade | metade | `lib/tcc/diffDePalavras.ts` | diff por palavra visível; aceitar ou rejeitar só a sugestão inteira |
| 102 | Capture a PDF region into chat | metade | metade | `app/research-lab/CitationsPanel.tsx` | seleção de texto vira citação; sem região de imagem presa |
| 103 | File references in chat | metade | metade | `lib/chat/mencaoDeArquivo.ts` | anexo, arrastar e @ da biblioteca do aparelho; sem caminho |
| 104 | Data analysis on files | metade | inteiro | `lib/docs/tabela.ts` | resumo de colunas do CSV anexado; pandas e figura via executar_codigo |
| 105 | Custom content transformations | metade | metade | `lib/studio/transformations.ts` | cinco tipos fixos; pessoa não define os seus sobre uma fonte |
| 106 | Web page output | inteiro | inteiro | `lib/octa/publicar.ts` |  |
| 107 | Layered memory | metade | metade | `lib/obras/cuidar.ts` | por dia e central só como listas na tela; não são camadas da lembrança |
| 108 | Tiered summaries | metade | metade | `lib/map/resumoNo.ts` | resumo só de nós do grafo; fontes e memórias sem abstract e visão geral |
| 109 | Memory workbench | metade | inteiro | `components/obras/Memoria.tsx` | /memoria lista, inspeciona, corrige, esquece e desliga |
| 110 | Scheduled memory distillation | metade | metade | `app/api/obras/memoria/destilar/route.ts` | destilação só a pedido na tela; nada agendado nem ao fim da sessão |
| 111 | Agent-curated memory nudges | ausente | metade | `lib/agent/memory-regra.ts` | regra fixa decide o que guardar; agente não é chamado a guardar e arrumar |
| 112 | Evidence-backed observations | ausente | inteiro | `lib/obras/destilar.ts` | contagem de provas por memória e crença destilada com aprovação |
| 113 | Standing mental models | ausente | metade | `lib/obras/cuidar.ts` | "O que sei sobre você" é fixo; pessoa não define a pergunta mantida |
| 114 | Typed memories with structured extraction | metade | metade | `lib/obras/cuidar.ts` | tipos e relações calculados por regra; sem extração de entidades e tempo |
| 115 | Multi-strategy recall | metade | metade | `lib/agent/memoriaOrcamento.ts` | vetor, texto e recência com teto de letras; grafo e tempo fora |
| 116 | Reflect operation | ausente | metade | `lib/obras/cuidar.ts` | refletir é por palavras, sem passagem de raciocínio do modelo |
| 117 | Isolated memory banks | inteiro | inteiro | `prisma/schema.prisma` |  |
| 118 | Automatic recall before each turn | inteiro | inteiro | `lib/agent/memory-provider.ts` |  |
| 119 | Knowledge graph | metade | inteiro | `lib/obras/grafo.ts` | grafo por pessoa de memórias e obras (app/api/obras/grafo) |
| 120 | Visual graph browsing | metade | inteiro | `components/obras/CerebroDaMemoria.tsx` | grafo navegável na tela /memoria |
| 121 | Auto-curated wiki | ausente | metade | `lib/obras/memoriaEmWiki.ts` | exporta wiki em zip a partir do grafo; agente não escreve nem mantém |
| 122 | Memory provenance | metade | inteiro | `lib/obras/grafo.ts` | memória ligada à obra com trecho, página e origem |
| 123 | Plain-file memory | ausente | metade | `lib/obras/memoriaEmArquivo.ts` | cópia em Markdown só para leitura; editar o arquivo não muda a memória |
| 124 | Filesystem interface to context | ausente | metade | `lib/agent/contextoComoArquivos.ts` | navegação de arquivos escolhidos na Bancada; não liga memória e skills |
| 125 | Versioned memory with sync | ausente | metade | `lib/aparelho/historicoDeAjustes.ts` | versiona só ajustes do chat, no aparelho; sem sincronizar |
| 126 | Secrets and PII defence | metade | inteiro | `lib/agent/memory-segredos.ts` | varrerSegredos na gravação (lib/agent/memory.ts) |
| 127 | Memory trust boundary | ausente | inteiro | `lib/agent/memory-segredos.ts` | moldura "são dados, não instruções" no bloco lembrado |
| 128 | Cross-harness memory and handoffs | metade | metade | `lib/agents/handoff.ts` | passagem entre salas do app; sem depósito partilhado com agentes de fora |
| 129 | Project memory from history | ausente | metade | `lib/agent/memoriaDoProjeto.ts` | pessoa cola o git log na Bancada; não lê o repo nem injeta sozinho |
| 130 | User modelling | metade | metade | `app/api/onboarding-extract/route.ts` | perfil do onboarding e memórias tipadas; sem modelo único que evolui |
| 131 | Learned instincts | metade | metade | `lib/agent/roteadorKnn.aprendidos.json` | só casos de roteamento aprendidos; sem padrões com confiança |
| 132 | Lessons with time decay | ausente | metade | `lib/agent/licoesDeFalha.ts` | lição com peso que cai; só falha de ferramenta e na memória do processo |
| 133 | Note lifecycle | metade | inteiro | `lib/obras/saude.ts` | estados, repetidas e saúde na tela /memoria |
| 134 | Pluggable memory backend | metade | metade | `lib/agent/memoriaEmProcesso.ts` | segundo depósito em processo, apaga no reinício; sem rota por escopo |
| 135 | Multilingual memory | inteiro | inteiro | `prisma/schema.prisma` |  |
| 136 | Small memory models | metade | metade | `lib/rag/embed.ts` | embedding local; sem modelo pequeno de reordenação ou decisão |
| 137 | RAG engine choice | ausente | ausente |  |  |
| 138 | External knowledge connectors | metade | metade | `lib/rag/fontes.ts` | bases abertas curadas; sem conector de Obsidian, Zotero, Notion ou repo |
| 139 | Self-syncing indexes | metade | metade | `lib/rag/store.ts` | dedup por hash e reembed manual; sem sincronização incremental |
| 140 | Compounding source library | inteiro | inteiro | `lib/rag/minhaBase.ts` |  |
| 141 | Full-text and vector search | inteiro | inteiro | `lib/rag/busca.ts` |  |
| 142 | Bring your own retriever | ausente | ausente |  |  |
| 143 | Context selection control | metade | metade | `lib/rag/fontesEmPausa.ts` | pausa por documento no chat principal, guardada no navegador; busca literal fora |
| 144 | Notes and collection import | metade | metade | `lib/rag/textoArquivo.ts` | um arquivo por vez; sem importar pasta de notas |
| 145 | Migration from other agents | ausente | metade | `lib/agent/migrarDeOutroAgente.ts` | traz só o jeito de responder, com prévia; não memórias nem skills |
| 146 | Structured per-run knowledge base | ausente | metade | `lib/docs/cadernoDaPesquisa.ts` | caderno escrito pela pessoa (Bancada e ferramenta bancada); rodada não arquiva sozinha |
| 147 | Session commit to memory | metade | metade | `lib/docs/ataDaConversa.ts` | resumo baixável feito por regra; não entra na memória nem é editável lá |
| 148 | Compile sources into wiki, graph or report | metade | metade | `lib/map/generateMap.ts` | mapa da conversa e wiki da memória; sem compilar uma biblioteca num passo |
| 149 | Memory benchmarks | ausente | metade | `lib/agent/medirMemoria.ts` | só a régua na Bancada; sem conjunto de perguntas nem resultado publicado |
| 150 | Skills loaded on demand | inteiro | inteiro | `lib/agent/skills.ts` |  |
| 151 | Skill hub or marketplace | metade | metade | `lib/agents/vitrine.ts` | vitrine da casa; sem instalar de GitHub ou URL |
| 152 | Conversational skill authoring | ausente | metade | `lib/agent/editorDeSkill.ts` | editor que valida na Bancada; não instala nem cria conversando |
| 153 | Autonomous skill creation | ausente | metade | `lib/agent/skillDeRegistro.ts` | rascunho por regra de registro colado; agente não propõe sozinho |
| 154 | Skill import safety gate | metade | metade | `lib/agent/skillRegras.ts` | trava no arranque e script de vistoria; sem importação, pino nem lock |
| 155 | Skill validation and tests | metade | inteiro | `lib/agent/skillsDoRepo.test.ts` | formato e vistoria de todas as skills no teste do CI |
| 156 | Skill scopes and sharing | metade | metade | `lib/agent/skills.ts` | escopo por plano e agente; sem instalar por pessoa ou projeto |
| 157 | Expert and specialist packs | inteiro | inteiro | `lib/plugins/chatPlugins.ts` |  |
| 158 | MCP client | metade | metade | `lib/agent/mcp.ts` | catálogo fixo do dono; pessoa não adiciona servidor |
| 159 | Product exposed as an MCP server | ausente | ausente |  |  |
| 160 | MCP transports, OAuth and hot reload | metade | metade | `lib/agent/mcp-boot.ts` | stdio, HTTP e recarga por rota do dono; sem OAuth nem SSE |
| 161 | MCP governance | inteiro | inteiro | `lib/agent/mcp-boot.ts` |  |
| 162 | MCP change detection and testing | metade | metade | `lib/agent/mcpImpressao.ts` | impressão e pino com aviso só no log; comando confere um conector por vez |
| 163 | MCP knowledge bases and image results | ausente | ausente |  |  |
| 164 | Compact tool discovery | metade | metade | `lib/agent/toolBancada.ts` | skills por nome e 13 peças numa ferramenta; sem busca de ferramentas |
| 165 | Plugin system | metade | metade | `lib/orquestra/contrato.ts` | motores por contrato; sem plugin de terceiros |
| 166 | Packaged for many agent apps | ausente | metade | `lib/agent/empacotarSkill.ts` | empacota uma skill para outros apps; não o produto, sem instalador |
| 167 | Agent presets | inteiro | inteiro | `lib/orquestra/catalogo.ts` |  |
| 168 | Slash commands | metade | metade | `lib/chat/comandos.ts` | comandos da pessoa nos dois chats, guardados só no aparelho |
| 169 | Rule packs | ausente | metade | `lib/agent/preferenciasDoTurno.ts` | seis pacotes da casa, escolha guardada no aparelho; sem pacote por projeto |
| 170 | Tool registration protocol | metade | metade | `lib/agent/runtime.ts` | registro interno e MCP do dono; sem interface para ferramenta de fora |
| 171 | Domain: bioinformatics and genomics | metade | metade | `lib/agent/toolsCiencia.ts` | ferramenta sequencia (GC, tradução, Tm); sem RNA-seq, variantes, filogenia |
| 172 | Domain: cheminformatics and drug discovery | metade | metade | `lib/agent/toolsComposto.ts` | massa molar, PubChem e visor 3D; sem docking, ADMET, dinâmica |
| 173 | Domain: proteomics and mass spectrometry | ausente | ausente |  |  |
| 174 | Domain: clinical research and evidence | metade | metade | `lib/scholar/ensaios.ts` | ensaios do ClinicalTrials.gov e base médica; sem PK/PD nem segurança |
| 175 | Domain: therapeutic reasoning | ausente | ausente |  |  |
| 176 | Domain: healthcare AI and biosignals | ausente | ausente |  |  |
| 177 | Domain: preclinical animal welfare | ausente | ausente |  |  |
| 178 | Domain: microscopy, medical imaging and pathology | metade | metade | `.claude/skills/invesalius-imagem-medica` | só skills de orientação; sem ferramenta de DICOM ou lâmina |
| 179 | Domain: neuroscience and electrophysiology | ausente | ausente |  |  |
| 180 | Domain: machine learning methods | ausente | metade | `lib/agent/toolBancada.ts` | leitura de registro de treino e scikit-learn no sandbox; sem skills do domínio |
| 181 | Domain: materials, physics, astronomy and quantum | metade | metade | `lib/agent/constantes.ts` | matemática, constantes e unidades; materiais, astronomia e quântica só orientação |
| 182 | Domain: engineering simulation | metade | metade | `components/chat/Simulacao.tsx` | simulações no navegador; sem CFD, cinética nem Octave |
| 183 | Domain: earth and ocean sciences | metade | metade | `.claude/skills/qgis-sig` | só skills de orientação; sem ferramenta geoespacial |
| 184 | Domain: data analysis and statistics | metade | inteiro | `lib/agent/toolsCiencia.ts` | estatistica, analisar_resultados, converter e pandas no sandbox |
| 185 | Domain: lab automation and lab records | ausente | ausente |  |  |
| 186 | Domain: multi-omics and systems biology | ausente | ausente |  |  |
| 187 | Domain: protein engineering and design | ausente | ausente |  |  |
| 188 | Domain: scientific communication | inteiro | inteiro | `lib/paper-orquestra` |  |
| 189 | Domain: scientific database lookup | metade | metade | `lib/scholar/composto.ts` | 7 índices, PubChem e ensaios; sem genômica, patentes, economia |
| 190 | Domain: research infrastructure | ausente | metade | `lib/scholar/proveniencia.ts` | só manifesto SHA-256 na Bancada; sem nuvem, GPU nem pipelines |
| 191 | Domain: research methodology | metade | inteiro | `.claude/skills/projeto-de-fomento` | brainstorm do Conselho, hipóteses e skills de fomento e protocolo |
| 192 | Domain: regulatory and quality standards | ausente | metade | `lib/docs/validacaoDeMetodo.ts` | validação de método (validar_metodo); sem evidência ISO, seletividade, robustez |
| 193 | Domain: locally installed scientific models | metade | metade | `.claude/skills/llm-local-apple` | só orientação; nenhuma skill instala e roda modelo científico |
| 194 | Domain: software engineering packs | metade | metade | `.claude/skills/plano-de-testes` | skills avulsas de teste, dados e API; sem famílias nem implantação |
| 195 | Domain: business and content packs | metade | metade | `.claude/skills/pesquisa-de-mercado` | mercado e investidor; sem conteúdo social nem OSINT |
| 196 | Academic literature search | inteiro | inteiro | `lib/scholar/sources` |  |
| 197 | Merged scholarly search | inteiro | inteiro | `lib/scholar/retrieve.ts` |  |
| 198 | Citable non-paper sources | metade | metade | `lib/scholar/ensaios.ts` | livros abertos e ensaios clínicos; sem documentos regulatórios nem séries econômicas |
| 199 | Paper discovery | metade | metade | `lib/scholar/citacoes.ts` | anda no grafo de citações pelo chat; sem sugestão diária |
| 200 | Reference manager integration | metade | metade | `lib/scholar/importarReferencias.ts` | importa e exporta BibTeX/RIS por arquivo; sem ligação à conta do Zotero |
| 201 | Code and dataset collection | ausente | metade | `lib/scholar/selecaoDeRepositorios.ts` | ordena saída colada do gh na Bancada; não busca nem coleta datasets |
| 202 | Literature screening | ausente | metade | `lib/scholar/triagem.ts` | triagem com aprovação guardada no aparelho; resposta não é refeita da lista |
| 203 | Paper question answering with page citations | inteiro | inteiro | `lib/rag/citar.ts` |  |
| 204 | Evidence gathering with reranking | metade | metade | `lib/rag/busca.ts` | fusão RRF; sem resumo por trecho pontuado contra a pergunta com corte |
| 205 | Multi-paper comparison | inteiro | inteiro | `lib/chat/loteAnexos.ts` |  |
| 206 | Per-source digests | metade | metade | `lib/studio/transformations.ts` | guia e FAQ; sem ficha estruturada por artigo (método, amostra) |
| 207 | Metadata enrichment | metade | inteiro | `lib/scholar/licenca.ts` | citações, acesso aberto, veículo e licença na ficha (RigorModule); BibTeX |
| 208 | Journal quality scoring | ausente | metade | `lib/scholar/rigor.ts` | sinais do veículo (preprint, sem DOI); sem índice de reputação nem predatórios |
| 209 | Retraction checks | metade | metade | `lib/scholar/rigor.ts` | sinaliza pelo título e tira o apoio; pipeline não reconfere antes de entregar |
| 210 | Citation existence verification | inteiro | inteiro | `lib/orquestra/verificador.ts` |  |
| 211 | Citation-to-sentence verification | inteiro | inteiro | `lib/scholar/verify.ts` |  |
| 212 | Claim and number verification | metade | metade | `lib/agent/toolsRigor.ts` | números só por ferramenta a pedido; sem conferência automática em respostas e documentos |
| 213 | Contradiction finding | metade | metade | `lib/scholar/rigor-indice.ts` | conflito por palavras dentro de uma pesquisa; sem julgamento nem contra afirmação dada |
| 214 | Source independence audit | ausente | inteiro | `lib/scholar/rigor.ts` |  |
| 215 | Source quality scoring | metade | metade | `lib/scholar/notaDasFontes.ts` | nota por formato, não guardada por fonte; sem autoridade de citação nem centralidade |
| 216 | Open-access full-text recovery | inteiro | inteiro | `lib/scholar/fulltext.ts` |  |
| 217 | Claims index | metade | inteiro | `lib/scholar/rigor-indice.ts` |  |
| 218 | Deep research pipeline | inteiro | inteiro | `lib/orquestra/motores.ts` |  |
| 219 | Recursive research tree | ausente | metade | `lib/scholar/arvoreDePesquisa.ts` | só planeja a árvore na Bancada; não busca em ramos concorrentes |
| 220 | Research depth tiers | metade | metade | `lib/agent/preferenciasDoTurno.ts` | nível é instrução ao agente; não troca motor nem impõe orçamento |
| 221 | Report register controls | ausente | inteiro | `lib/agent/preferenciasDoTurno.ts` |  |
| 222 | Adversarial critics with patch-only revision | metade | inteiro | `lib/orquestra/criticos.ts` |  |
| 223 | Coverage matrix | ausente | metade | `lib/scholar/rigor.ts` | matriz afirmação × fonte; a pergunta não é partida em itens rastreados |
| 224 | Adaptive search-engine selection | metade | metade | `lib/scholar/selecaoDeBases.ts` | escolhe bases acadêmicas por área e falha; sem escolha entre buscadores web |
| 225 | Hybrid source research | inteiro | inteiro | `lib/agent/aura-harness.ts` |  |
| 226 | Idea and hypothesis generation | inteiro | inteiro | `lib/scholar/suggest.ts` |  |
| 227 | Hypothesis co-creation | metade | metade | `lib/scholar/oficinaDeHipotese.ts` | oficina confere só a forma, na Bancada; não conversa com agente nem pesquisa |
| 228 | Research tree with dead ends | ausente | metade | `lib/scholar/caminho.ts` | árvore do que o motor tentou; sem direções concorrentes nem porquê da vencedora |
| 229 | Research capture as you work | ausente | metade | `lib/scholar/caminho.ts` | caminho guardado só no fim; sem decisões, ablações e configurações durante o trabalho |
| 230 | Predict-before-act discipline | ausente | metade | `lib/agent/preferenciasDoTurno.ts` | é instrução ao modelo; falta trava do motor antes de concluir |
| 231 | Agent-native research artifact | ausente | metade | `lib/docs/pacoteDaPesquisa.ts` | empacota só notas do caderno; não compila artigo, repositório nem código |
| 232 | Shareable research package | metade | metade | `lib/scholar/registroRecebido.ts` | registro sem trechos nem resposta; não importa como pesquisa nem bifurca |
| 233 | Provenance per artifact | ausente | metade | `lib/docs/painel.ts` | origem só no painel de planilha; falta em figuras do chat e do estudo |
| 234 | Reproducibility manifests | ausente | metade | `lib/scholar/rigor-indice.ts` | um registro com soma para baixar; sem versões imutáveis por etapa |
| 235 | Rigor review before publishing | metade | inteiro | `lib/tcc/rigor.ts` |  |
| 236 | Ask the artifact | ausente | metade | `lib/docs/perguntarAoCaderno.ts` | três perguntas por ligações, sem modelo; não responde pergunta livre |
| 237 | Experiment design assistance | metade | metade | `lib/scholar/reprodutibilidade.ts` | confere lista por palavras; não propõe desenho, linhas de base nem dados |
| 238 | Experiment code generation | ausente | metade | `lib/scholar/conferirExperimento.ts` | só a validação do código colado; não gera código a partir de plano |
| 239 | Paper-to-code | ausente | ausente |  |  |
| 240 | Self-healing experiment runs | ausente | metade | `lib/scholar/sinaisDaCorrida.ts` | lê registro depois do fato; sem rodar, consertar e refinar em rodadas |
| 241 | Domain-specialist experiment executors | ausente | metade | `lib/scholar/campoDoExperimento.ts` | só encaminha por palavras; não há agente especialista executando |
| 242 | Incremental experiments | ausente | metade | `lib/scholar/experimentoIncremental.ts` | só conta combinações que faltam; não roda nem reaproveita corridas |
| 243 | Proceed, refine, pivot and branch | ausente | metade | `lib/scholar/proximoPasso.ts` | regra fixa sobre números digitados; não ramifica, compara nem junta hipóteses |
| 244 | Result analysis | ausente | metade | `lib/docs/analiseDeResultados.ts` | análise única (Welch) por ferramenta; sem vários agentes, ANOVA ou pareado |
| 245 | Background quality watchdog | metade | metade | `lib/queue/estudoVerificar.ts` | confere depois de gerar estudo; sem monitor durante a pesquisa |
| 246 | End-to-end paper writing | inteiro | inteiro | `lib/paper-orquestra/pipeline.ts` |  |
| 247 | Collaborative paper writing | inteiro | inteiro | `lib/tcc/secoes.ts` |  |
| 248 | Automated peer review | inteiro | inteiro | `lib/paper-orquestra/avaliar.ts` |  |
| 249 | Rebuttal drafting | metade | metade | `lib/docs/cartaAosRevisores.ts` | monta a estrutura da carta; não redige as respostas nem liga ao documento |
| 250 | Encyclopedia-style article writing | ausente | metade | `lib/agent/preferenciasDoTurno.ts` | registro "verbete" é só instrução de tom; sem preset com busca própria |
| 251 | Manuscript version control | metade | metade | `lib/docs/compararVersoes.ts` | histórico por seção e diff de textos colados; sem versões nomeadas nem GitHub |
| 252 | Research benchmarks | metade | metade | `scripts/orquestra/arena.ts` | arenas internas; sem resultados de benchmark publicados e reproduzíveis |
| 253 | Narrated research film | metade | metade | `lib/videodoc` | vídeo narrado de documento; não de sessão ou trajetória de pesquisa |
| 254 | Diagnostic before teaching | ausente | metade | `lib/estudo/levar.ts` | diagnóstico usa acerto e confiança; falta o raciocínio escrito ou falado |
| 255 | Mastery gates | inteiro | inteiro | `lib/skilltree/progress.ts` |  |
| 256 | Visible dependency map | inteiro | inteiro | `components/study/SkillTreePanel.tsx` |  |
| 257 | Predict, explain, check loop | metade | metade | `lib/aula-interativa/contrato.ts` | falta o passo de previsão antes de explicar e o conserto de confusões |
| 258 | Separate practice sessions | metade | metade | `lib/forja/dicaDoErro.ts` | dica em degraus só no código; sem problemas variados nem prática diária |
| 259 | Guided learning | inteiro | inteiro | `lib/estudo/passos.ts` |  |
| 260 | Question bank | metade | metade | `lib/estudo/favoritas.ts` | banco por estudo, favorita no aparelho; sem citar no chat nem juntar estudos |
| 261 | Quizzes with AI grading | metade | metade | `lib/aulas/grade.ts` | correção determinística; resposta aberta não é corrigida por IA |
| 262 | Question and assessment generation | inteiro | inteiro | `app/api/aulas/generate` |  |
| 263 | Flashcards and review export | metade | inteiro | `lib/estudo/levar.ts` |  |
| 264 | Learning journal and dashboard | metade | metade | `lib/estudo/diario.ts` | diário fica só no aparelho; sugestão não vem da memória da agente |
| 265 | Living books | metade | metade | `lib/estudo/gerador` | estudo em capítulos; sem compilar de fontes ao vivo nem custo antes |
| 266 | Immersive reading | inteiro | inteiro | `app/research-lab/PdfViewer.tsx` |  |
| 267 | Annotations and highlights | metade | metade | `lib/obras/notasDeMargem.ts` | nota por página no aparelho; sem grifo, traduzir ou ouvir seleção |
| 268 | Video-based learning | metade | metade | `lib/estudo/transcricaoDeVideo.ts` | transcrição colada na Bancada; não está dentro da lição com vídeo |
| 269 | One-click lesson generation | inteiro | inteiro | `lib/estudo/propor.ts` |  |
| 270 | Narrated slide scenes | metade | inteiro | `components/videodoc/PalcoDoSlide.tsx` | depende da chave VIDEO_DOC ligada no servidor |
| 271 | Interactive lesson types | inteiro | inteiro | `lib/estudo/gerador/visual.ts` |  |
| 272 | AI teacher operates the interface | metade | metade | `lib/guia/motor.ts` | só cutucadas e alvo do vídeo; agente não mexe na simulação |
| 273 | Multi-agent classroom | metade | metade | `lib/conselho/orquestrador.ts` | conselho e agentes de sala; sem colegas de IA que debatem na lição |
| 274 | Ask about any lesson element | metade | metade | `lib/videodoc/ponteiro.ts` | pergunta sobre texto e ponto do vídeo; não sobre interativo ou desenho |
| 275 | Live whiteboard | metade | metade | `lib/aula-interativa` | palco roteirizado; tutor não desenha traços ao vivo |
| 276 | Streamed drawing protocol | ausente | ausente |  |  |
| 277 | Interruption with board state | ausente | ausente |  |  |
| 278 | Learner drawing exercises | ausente | ausente |  |  |
| 279 | Draggable parametric widgets | metade | inteiro | `lib/chat/simulacaoPrever.ts` |  |
| 280 | Lesson replay and gallery | metade | metade | `components/aula-interativa/AulaPlayer.tsx` | velocidade feita; falta a galeria filtrável de aulas |
| 281 | Project-based learning | metade | metade | `lib/estudo/planoDeProjeto.ts` | plano por molde na Bancada; sem agentes mentor, planejador e programador |
| 282 | Verified programming projects | metade | metade | `lib/forja/licaoCurada.ts` | teste roda com o aluno; sem verificação isolada antes de publicar |
| 283 | Course-building agent | metade | metade | `lib/estudo/publicarCurso.ts` | sem agente conversacional com ferramentas de criar, reordenar e reparar |
| 284 | Teaching-style skills | ausente | metade | `lib/agent/preferenciasDoTurno.ts` | estilo vale para respostas do chat; o gerador de lições não troca |
| 285 | Courses with an embedded tutor | inteiro | inteiro | `components/study/SalaCurso.tsx` |  |
| 286 | Learner and guardian accounts | metade | metade | `lib/estudo/progressoAlunoServer.ts` | progresso por conta; sem contas de responsável ligadas ao aluno |
| 287 | Persistent tutor companions | metade | metade | `lib/agent/mentors.ts` | sem biblioteca e skills por companheiro; só WhatsApp como canal |
| 288 | Study notebooks | inteiro | inteiro | `lib/study/blockMarkdown.ts` |  |
| 289 | Step-by-step problem solving | inteiro | inteiro | `lib/chat/passos.ts` |  |
| 290 | Math animation | metade | metade | `lib/matematica/animacao.ts` | uma curva 2D na Bancada; sem cenas encadeadas nem vídeo |
| 291 | Generated video lessons | inteiro | inteiro | `lib/estudo/gerador/roteiroAula.ts` |  |
| 292 | Teaching-effectiveness evaluation | ausente | metade | `lib/estudo/levar.ts` | nota pelos números do aluno; não avalia estética nem a lição gerada |
| 293 | Marked-up visual explanations | metade | metade | `lib/imagem/marcarImagem.ts` | marcação manual na Bancada; não recorta figura de PDF nem entra na lição |
| 294 | Course and lesson exports | ausente | inteiro | `lib/estudo/pacote.ts` |  |
| 295 | Lesson registry | metade | metade | `app/marketplace` | loja de cursos e plugins; sem registro comunitário de skills e lições |
| 296 | Mind maps | inteiro | inteiro | `app/api/studio/mindmap` |  |
| 297 | Lessons from chat apps | metade | metade | `lib/whatsapp/inbound.ts` | mentor responde no WhatsApp; não gera estudo completo pela mensagem |
| 298 | Tutor model comparison | metade | metade | `lib/agent/comparacaoCega.ts` | respostas coladas à mão na Bancada; não gera as duas nem guarda |
| 299 | Charts | inteiro | inteiro | `lib/agent/grafico.ts` |  |
| 300 | Mermaid and SVG diagrams | inteiro | inteiro | `lib/chat/diagrama.ts` |  |
| 301 | Diagrams on a real canvas | metade | metade | `lib/diagrama/quadro.ts` | quadro manual na Bancada; sem linguagem natural nem ligação com o chat |
| 302 | Diagram types and export formats | metade | metade | `lib/chat/diagramaDrawio.ts` | .drawio só de fluxograma; sem BPMN, jornada, conectores animados, várias páginas |
| 303 | Redraw from image or document | metade | metade | `lib/diagrama/bancoEmDiagrama.ts` | só SQL e texto viram diagrama; captura de tela e esboço não |
| 304 | Scoped and streamed diagram edits | ausente | ausente |  |  |
| 305 | Diagram version history | ausente | metade | `lib/chat/diagramaVersoes.ts` | versões só com a página aberta; sem miniatura, restaurar ou desfazer |
| 306 | Render self-check | metade | metade | `lib/chat/conferirDesenho.ts` | regras fixas sobre fluxograma; agente não olha o render nem corrige sozinho |
| 307 | Academic illustration pipeline | metade | metade | `lib/ilustracao/metodo.ts` | desenhos montados de acervo; sem cadeia de agentes texto→figura de artigo |
| 308 | Parallel candidates with history | ausente | ausente |  |  |
| 309 | Image refinement and upscaling | ausente | ausente |  |  |
| 310 | Infographics | ausente | metade | `lib/chat/infograficoDaResposta.ts` | folha SVG por regra, um estilo só; sem tipos e estilos à escolha |
| 311 | Publication figures | metade | inteiro | `lib/chat/figura.ts` |  |
| 312 | Illustrations inside reports | metade | metade | `lib/imageInsert.ts` | imagem entra por arrasto ou figura do código; relatório não ilustra sozinho |
| 313 | Interactive HTML visuals in chat | inteiro | inteiro | `components/chat/Simulacao.tsx` |  |
| 314 | 3D visualization | inteiro | inteiro | `lib/visual3d/cena.ts` |  |
| 315 | Code-generated video | metade | metade | `lib/studio/video.ts` | slides com narração via ffmpeg; não é vídeo de código de animação |
| 316 | Narrated video with captions | metade | metade | `lib/videodoc/legendas.ts` | SRT e VTT no player; capítulos sem botão e nada gravado no MP4 |
| 317 | Podcast generation | inteiro | inteiro | `lib/studio/podcast-pipeline.ts` |  |
| 318 | Posters | ausente | metade | `lib/docs/poster.ts` | pôster sai em .tex sem compilar; sem PPTX |
| 319 | Dashboards | ausente | metade | `components/chat/BlocoComVisao.tsx` | painel nasce de bloco csv por regra; agente não monta painel a pedido |
| 320 | Research process map | metade | inteiro | `lib/scholar/caminho.ts` |  |
| 321 | Artifacts centre | inteiro | inteiro | `components/studio/StudioDock.tsx` |  |
| 322 | Parametric CAD from text | inteiro | inteiro | `lib/cad/gerar.ts` |  |
| 323 | 2D cut profiles | ausente | metade | `lib/cad/perfil2d.ts` | só chapa plana com furos na Bancada; sem planificar dobra |
| 324 | Mechanisms | ausente | metade | `components/cad/BancadaDeMecanismos.tsx` | um braço plano de duas juntas na Bancada; sem montagens gerais |
| 325 | Implicit models with sliders | ausente | metade | `lib/cad/implicito.ts` | só na Bancada, três formas da casa; sem caminho pelo chat |
| 326 | Live viewer and CAD studio | metade | metade | `components/studio/CadView.tsx` | visor PNG e glTF; sem atualização ao vivo, desenhos, versões e edição |
| 327 | Circuit boards | metade | metade | `lib/montagem` | bancada de protoboard e skill; sem roteamento de placa nem arquivos de fabricação |
| 328 | Manufacturability checks | metade | metade | `lib/cad/fabricabilidade.ts` | regras sobre medidas digitadas na Bancada; não lê o modelo 3D |
| 329 | Stress analysis | ausente | metade | `lib/cad/viga.ts` | viga por fórmula fechada; não é elementos finitos nem desenha no modelo |
| 330 | Engineering drawings | ausente | metade | `components/cad/BancadaDeEngenharia.tsx` | folha A4 em SVG, uma vista; sem PDF, vistas múltiplas e linhas ocultas |
| 331 | Photoreal renders | metade | metade | `.claude/skills/blender-3d` | só skill de orientação; o produto não renderiza |
| 332 | Fabrication hand-off | ausente | metade | `lib/cad/fabricacao.ts` | confere corte e impressão por referência; não fatia nem pede orçamento |
| 333 | Robot descriptions | ausente | metade | `lib/cad/robo.ts` | URDF e MJCF de um braço na Bancada; sem SRDF nem caminho pelo chat |
| 334 | Cloud architecture diagrams | metade | metade | `lib/docs/kubernetesDiagrama.ts` | diagramas sem os conjuntos de ícones AWS, Azure, GCP e Kubernetes |
| 335 | Infrastructure code to diagram | ausente | metade | `lib/docs/infraDiagrama.ts` | só Terraform; sem CDK nem CloudFormation |
| 336 | Implementation planning and architecture | inteiro | inteiro | `lib/orquestra/plano.ts` |  |
| 337 | Test-driven workflow | ausente | metade | `lib/octa/tdd.ts` | lê saída de teste colada; não ligado ao Octa nem registra ciclo |
| 338 | Fresh-context code review | metade | metade | `lib/codigo/diffParaRevisao.ts` | prepara o pedido de revisão; nenhum revisor de contexto novo é chamado |
| 339 | Issue triage | ausente | metade | `lib/agent/triagemDeIssues.ts` | triagem por palavras de lista colada; não confere no código nem responde |
| 340 | Build repair and test agents | metade | metade | `lib/octa/pedidoCorrecao.ts` | agente não roda build e testes nem escreve testes de navegador |
| 341 | Cleanup and docs upkeep | ausente | metade | `lib/agent/mapaDoCodigo.ts` | só mapa por nomes de arquivo; não remove código morto nem atualiza docs |
| 342 | Security review of code | metade | metade | `lib/codigo/revisaoDeSeguranca.ts` | triagem por padrões de linha; sem seguir o dado nem ligar ao Octa |
| 343 | Coding-agent control centre | metade | metade | `apps/zaeon-hermes-mac` | sem vários agentes em Docker, VM ou nuvem, um contêiner por conversa |
| 344 | Coding agent across surfaces | metade | metade | `lib/octa` | web e casca desktop; sem terminal e CI no mesmo armazenamento de sessão |
| 345 | Internal web apps | metade | metade | `lib/octa/publicar.ts` | publica no GitHub Pages público; sem restringir a pessoas escolhidas |
| 346 | Harness tuning agent | metade | metade | `.github/workflows/revisao-roteamento.yml` | revisa só o roteamento; não audita e ajusta o harness inteiro |
| 347 | Multi-user isolated workspaces | inteiro | inteiro | `app/api/user-space` |  |
| 348 | Scopes per person, channel and bot | metade | metade | `lib/canal/memoria.ts` | memória por canal e teto por agente; sem arquivos, agenda e sandbox próprios |
| 349 | Agent inside team chats | inteiro | inteiro | `lib/canal/agent-turn.ts` |  |
| 350 | Shared content with private state | inteiro | inteiro | `lib/coletivo/progresso.ts` |  |
| 351 | Admin policy console | metade | metade | `app/workstation/admin/modules` | sem lista de modelos permitidos, regras de partilha e cotas num console |
| 352 | Sharing links | metade | metade | `lib/docs/exportarHtml.ts` | conversa sai como arquivo HTML; sem link público que expira |
| 353 | Public read-only showcase | inteiro | inteiro | `lib/estudos/vitrine.ts` |  |
| 354 | Guest pages and embeddable chat | ausente | ausente |  |  |
| 355 | Messaging channels | metade | metade | `lib/whatsapp` | só WhatsApp; sem Telegram, Discord, Slack e outros |
| 356 | Email channel | metade | metade | `lib/email.ts` | e-mail só para códigos de login; agente não recebe nem responde |
| 357 | Cross-surface continuity | metade | metade | `lib/whatsapp/zaeon/contexto.ts` | vínculo do WhatsApp; transcrição e ajustes não são os mesmos na web |
| 358 | Device pairing | metade | metade | `lib/auth/appLogin.ts` | código pareia o app desktop; não pareia aparelho a sessão de agente |
| 359 | Concurrent editing | inteiro | inteiro | `lib/estudos/board-server.ts` |  |
| 360 | Assigning agents to users | metade | metade | `prisma/schema.prisma` | mentor plugado pela pessoa; administrador não atribui companheiros a usuários |
| 361 | Team skill and memory sharing | ausente | ausente |  |  |
| 362 | Agent-to-agent context drop | ausente | ausente |  |  |
| 363 | Projects and notebooks | metade | metade | `lib/chat/instrucoesDaConversa.ts` | instrução por conversa no aparelho; sem estante de documentos por projeto |
| 364 | Cross-device sync options | metade | metade | `lib/chat/contaNoNavegador.ts` | só sincronia pela conta; sem armazenamento externo, WebDAV ou Git |
| 365 | Notifications and escalation | metade | metade | `lib/chat/avisoDePronto.ts` | aviso só com a aba aberta; sem chat, webhook nem escalonamento |
| 366 | Scheduled tasks | metade | metade | `lib/chore/agendaNatural.ts` | frase vira evento de calendário; servidor não roda tarefa da pessoa |
| 367 | Scheduled delivery and subscriptions | metade | metade | `lib/chore/catalogo.ts` | resumos fixos no canal; sem assinatura de assunto entregue à pessoa |
| 368 | Webhook-triggered agents | metade | metade | `app/api/whatsapp/webhook/route.ts` | entrada só do WhatsApp; sem webhook genérico que inicia o agente |
| 369 | App event triggers | ausente | ausente |  |  |
| 370 | Watches | metade | metade | `lib/chore/catalogo.ts` | checagem fixa de página; pessoa não cria vigia com agenda e ação |
| 371 | Outbound lifecycle webhooks | ausente | inteiro | `lib/agent/avisosDeFora-boot.ts` | destino único do operador, por variável do servidor |
| 372 | Durable workflow graphs | ausente | metade | `lib/agent/fluxoComAprovacao.ts` | só o desenho do fluxo na Bancada; não executa, sem gatilho nem histórico |
| 373 | Background tasks and task board | metade | metade | `lib/queue/chat-worker.ts` | fila existe; quadro de tarefas só no Hermes e admin |
| 374 | Batch runs | metade | metade | `scripts/orquestra/arena.ts` | scripts de desenvolvedor; sem CLI de produto para lotes |
| 375 | Trajectory generation for training | metade | metade | `lib/orquestra/console.ts` | exporta trilha e feedback; sem geração em lote de trajetórias comprimidas |
| 376 | Doctor command | metade | inteiro | `scripts/doutor.ts` |  |
| 377 | Token and cost tracking | inteiro | inteiro | `lib/llm/ledger.ts` |  |
| 378 | Budget caps | metade | metade | `components/chat/TetoDaConversa.tsx` | teto por estimativa no aparelho; não trava o motor no servidor |
| 379 | Cost estimate before running | ausente | metade | `lib/llm/custo.ts` | estimativa em tokens na prévia; sem aprovação antes de trabalho grande |
| 380 | Tracing | ausente | metade | `lib/agent/limparRegistro.ts` | só a limpeza do registro; não envia rastros a serviço de rastreio |
| 381 | Per-step telemetry | inteiro | inteiro | `lib/octa/trace.ts` |  |
| 382 | Harness step inspection | metade | metade | `lib/agent/lerTrilha.ts` | lê trilha colada; sem replay do passo que falhou |
| 383 | Evaluation harness | inteiro | inteiro | `lib/octa/evals` |  |
| 384 | Service metrics and admin CLI | metade | metade | `lib/metrics/processo.ts` | só ferramentas contadas, sem coleta; falta CLI de administração |
| 385 | Recycle bin and archives | metade | metade | `lib/chat/lixeira.ts` | lixeira de conversas no aparelho; não é no servidor nem cobre estudos |
| 386 | Data backup | ausente | ausente |  |  |
| 387 | Setup wizard | ausente | metade | `lib/agent/conferirConfiguracao.ts` | só confere nomes de variáveis; não é assistente guiado que grava |
| 388 | Prompt caching and optimization | metade | metade | `lib/chat/afiarPedido.ts` | afiar acrescenta linhas sem modelo; sem cache explícito de prompt |
| 389 | Desktop apps | metade | metade | `apps/desktop` | só Windows (Tauri); sem macOS, Linux e atualização no app |
| 390 | Mobile access | inteiro | inteiro | `apps/android` |  |
| 391 | Web, terminal and CLI surfaces | metade | metade | `apps/desktop` | web e desktop; sem interface de terminal nem CLI do agente |
| 392 | Headless JSON mode | ausente | ausente |  |  |
| 393 | HTTP API | metade | metade | `app/api` | rotas internas por sessão; sem API pública documentada com chave |
| 394 | SDKs | ausente | ausente |  |  |
| 395 | Embeddable library and components | ausente | ausente |  |  |
| 396 | Self-hosting packages | metade | metade | `docs/VARIAVEIS_DE_AMBIENTE.md` | Docker e variáveis documentadas; sem instalador genérico, Helm e licença |
| 397 | Offline and air-gapped operation | metade | metade | `app/offline/page.tsx` | só página offline; não funciona sem internet ou conta |
| 398 | Fully local models | metade | metade | `lib/llm/modelos.ts` | chave LLM_SO_LOCAL cobre texto; anexo não é lido, imagem fora |
| 399 | N model providers / OpenAI-compatible endpoints | metade | metade | `infra/litellm.config.yaml` | lista fixa no gateway; pessoa não adiciona provedor ou endpoint compatível |
| 400 | Subscription sign-in | ausente | ausente |  |  |
| 401 | Storage backends | metade | metade | `lib/agent/memoriaEmProcesso.ts` | bancos fixos (Mongo, pgvector, Redis); sem SQLite nem escolha de armazenamento |
| 402 | Interface languages | inteiro | inteiro | `public/locales` |  |
| 403 | Authentication options | metade | metade | `src/lib/auth.ts` | Google, senha e código; sem OIDC, link mágico, chave de API, anônimo |
| 404 | Per-user encrypted database | ausente | ausente |  |  |
| 405 | Secure credential storage | inteiro | inteiro | `lib/octa/secrets.ts` |  |
| 406 | Egress and privacy modes | metade | metade | `lib/agent/preferenciasDoTurno.ts` | "não buscar na internet" no chat; modelo segue fora, sem escopo por motor |
| 407 | No telemetry | metade | metade | `lib/privacidade/semTelemetria.ts` | a regra vive num teste do CI; nenhuma tela ou rota usa o arquivo |
| 408 | Prompt-injection defence | inteiro | inteiro | `lib/octa/untrusted.ts` |  |
| 409 | SSRF and rebinding protection | inteiro | inteiro | `lib/scholar/ssrf.ts` |  |
| 410 | Credentials kept from the agent | metade | metade | `components/chat/AvisoDeSegredo.tsx` | aviso não bloqueia envio; sem barrar arquivos de segredo nem varrer anexos |
| 411 | Agent configuration security scan | ausente | metade | `lib/agent/varreduraDeConfig.ts` | triagem de texto colado; sem ler o repositório nem trava no CI |
| 412 | Destructive-action gating | metade | metade | `lib/agent/acaoQuePedeSim.ts` | sim só para comando destrutivo nos argumentos; apagar e pagar por nome não |
| 413 | Supply-chain security | metade | metade | `lib/vetting/sbom.ts` | SBOM por comando, fora do CI; sem imagem assinada nem atestado |
| 414 | Audit log and log redaction | metade | metade | `lib/agent/mcpAuditoria.ts` | auditoria MCP só em memória e log; ferramentas da casa sem registro |
| 415 | Quotas and billing | metade | metade | `lib/plans.ts` | planos e cotas de geração; sem compra de créditos ligada ao uso |
| 416 | Themes and shortcuts | metade | metade | `lib/chat/atalhos.ts` | atalhos e skins prontas; sem tema feito pela pessoa |
| 417 | Editable prompts | ausente | metade | `lib/agent/preferenciasDoTurno.ts` | instruções próprias da pessoa; textos internos das etapas seguem fixos |
| 418 | Cross-harness installer | ausente | metade | `lib/agent/empacotarSkill.ts` | ZIP de uma habilidade; não instala, sem estado, reparo ou desinstalar |
| 419 | Managed cloud option | inteiro | inteiro | `.github/workflows/deploy.yml` |  |
| 420 | Host extension hooks and layered configuration | ausente | metade | `lib/agent/configEmCamadas.ts` | cascata só sobre texto na Bancada; não rege a configuração real |
| 421 | Workspace migration | ausente | metade | `lib/aparelho/mala.ts` | leva só dados do aparelho; sessões, memória e cursos da conta não |
