# O que os outros projetos abertos têm e a Zaeon não tem

Levantamento de 31/12/2026. Cada recurso de 36 projetos abertos foi catalogado (421 recursos distintos) e conferido contra o código da Zaeon. Mais 21 projetos de memória em grafo, citação e biblioteca foram lidos para a parte 1.

| | Recursos | Temos inteiro | Temos pela metade | Não temos |
|---|---|---|---|---|
| Total | 421 | 72 | 210 | 139 |

Como ler: **falta** = não existe no código; **metade** = existe algo parecido, e a frase diz o que falta. O número entre parênteses é a linha do catálogo.

Limites deste levantamento:

- Do lado deles, só os READMEs foram lidos. Nenhum projeto foi instalado ou testado.
- Do nosso lado, a leitura foi do código. Muita coisa nossa fica atrás de chave, e não foi conferido o que está ligado em produção.
- Cerca de 25 linhas ficaram com dúvida depois da busca; estão marcadas com (?).

---

## 1. Grafo de memória visível, ligado a obras verificáveis, e a biblioteca

### O que existe hoje

- **Painel do cérebro**: `components/cerebro/` (CerebroCanvas, CerebroPanel). Não foi apagado. Aparece só com `MAP_HARNESS` ligada no build. Desenha regiões e sinapses reais de **uma conversa**; as cerca de 6.000 partículas são enfeite. Uma memória não é um neurônio. No celular vira lista.
- **Dois depósitos que não se falam**: a memória vetorial (`MemoryDrawer`, `lib/agent/memory.ts`) e o grafo por conversa (`MapaProbabilistico`, `lib/map`).
- **Origem da memória**: `sourceRef` aponta para a conversa, não para a obra. O grafo guarda só o título da fonte, cortado em 120 letras, sem DOI, autor ou ano.
- **Obras verificáveis espalhadas**: artigos com citação conferida (`lib/scholar`, campo `verified`), vereditos do Conselho (`EstudoAfirmacao`), referências numeradas da lição, fontes do TCC. Não há uma tabela única de obras.
- **Livros**: `buscar_livro` consulta OpenStax, Gutenberg, Open Library e Google Books, sem capa, ISBN nem número de páginas. Os salvos ficam só no navegador. Não há tela de biblioteca nem estante.
- **Escola de Anúbis**: livro e estante em CSS puro, cerca de 150 linhas (`components/biblioteca/Livro.tsx`, `Estante.tsx`, `CapaDesenhada.tsx`). Os verbetes de lá já apontam para o parágrafo exato de uma obra (`obra#1-1`): é o modelo para memória → trecho.

### O que falta construir

1. **Obra como registro próprio**: título, autores, ano, DOI, ISBN, URL, licença, capa, páginas e estado de verificação. Artigos, livros, páginas e documentos enviados entram todos aqui.
2. **Ligação memória → obra**: cada memória aponta para a obra, com o trecho citado, a página ou âncora e se o trecho foi conferido.
3. **Um grafo por pessoa e por agente**, atravessando todos os estudos, e não um por conversa.
4. **Ponte entre os dois depósitos**: cada memória vetorial vira um nó do grafo.
5. **Extração de entidades e relações** das memórias (hoje as arestas vêm de palavras em comum).
6. **Tempo no grafo**: o que era verdade antes e o que é agora, com a memória antiga marcada como superada.
7. **Cada memória como um neurônio de verdade**, com as obras como nós ligados; as partículas de enfeite saem.
8. **Estado visível por cor ou forma**: com fonte conferida, com fonte não conferida, sem fonte, contestada.
9. **Vereditos do Conselho alimentando a memória**: afirmação comprovada vira memória com obra; suposição entra marcada.
10. **Tela para listar, abrir, corrigir e apagar memórias** (hoje não existe nenhuma).
11. **Rota de biblioteca com estantes**, usando o livro da Escola de Anúbis.
12. **Biblioteca no servidor**: livros e citações salvos na conta, não no navegador; capa e páginas vindas da busca.
13. **Leitor de EPUB** e texto estruturado por parágrafo, para a memória apontar para o trecho.
14. **Ida e volta**: do neurônio para o trecho do livro; do livro para as memórias que ele sustenta.
15. **Grafo no celular.**
16. **Replay da lembrança**: ver por quais nós o agente passou para responder.
17. **Saúde do grafo**: nós soltos, memórias duplicadas, fontes retratadas.
18. **Destilação**: ao fim da sessão, o agente junta memórias soltas em crenças com contagem de provas.

### Quem já faz cada parte

| Parte | Projeto | Licença |
|---|---|---|
| Grafo temporal com a origem de cada fato | getzep/graphiti | Apache-2.0 |
| Memória em grafo com ontologia e melhoria por retorno | topoteretes/cognee | Apache-2.0 |
| Memória inspecionável e editável, correção por conversa | MemTensor/MemOS | Apache-2.0 |
| Arestas com tipo (causa, corrige, contradiz) e consolidação | doobidoo/mcp-memory-service | Apache-2.0 |
| Fatos com mudança no tempo, contradição e esquecimento | supermemoryai/supermemory | MIT |
| Crenças com provas, modelos mentais, páginas | hindsightai/hindsight | ver repositório |
| Wiki que se escreve sozinha, grafo com lacunas e conexões surpresa | nashsu/llm_wiki | ver repositório |
| Grafo 3D com citação clicável, trecho e replay da busca | fuxiaoji/novel-graph-lab | MIT |
| Grafo de citações entre documentos, com anotação | Open-Source-Legal/OpenContracts | MIT |
| Mapa visual de um campo de pesquisa | OpenKnowledgeMaps/Headstart | MIT |
| Desenho de grafo em 3D | vasturiano/3d-force-graph | MIT |
| Desenho de grafo com centenas de milhares de nós | jacomyal/sigma.js | MIT |
| Estante 3D com progresso de leitura no livro | GabrieleTrovato01/KoreShelf | MIT |
| Leitor de EPUB no navegador | johnfactotum/foliate-js | MIT |
| Conferência de citação campo a campo e sinal de retratação | wp-a/nature-academic-search | MIT |
| "Encontrado ≠ verificado ≠ fundamentado" antes de citar | JiahongXu88/PaperTeam | MIT |

Nenhum deles junta as três coisas (memória em neurônios, obras conferidas e estante de livros) numa tela só.

---

## 2. Núcleo do agente

**Falta**

- Prévia e ensaio de um fluxo antes de rodar (3)
- Subagentes em cópias separadas do repositório (6)
- Meta com conferência no fim, confirmada pelo usuário (12)
- Pedido original relido a cada passo, mesmo depois de resumir o contexto (16)
- Saída de ferramenta guardada em disco e comprimida (17)
- Mostrar quanto do contexto está em uso (18)
- Ganchos em ferramenta, parada e resumo (20)
- Aprovar um passo pendente pelo celular (29)
- Modos de intervenção por etapa (30)
- Pausar sozinho quando a confiança está baixa (31)
- Vários agentes num processo só (42)

**Metade**

- Plano: falta a lista de tarefas que o agente mantém e a pessoa vê (1)
- Plano revisável antes de rodar (?) (2)
- Restrições por subagente: falta lista de ferramentas por filho (5)
- Abrir e recuperar um subagente: a trilha existe, a tela não (7)
- Agentes de código de fora como colegas dentro do produto (9)
- Revisão independente por modelo de outro fornecedor (10)
- Rubrica por tarefa com avaliador separado no chat (13)
- Orçamento de meta com pausa e detector de laço (14)
- Resumo de contexto no chat principal (15)
- Passos de procedimento carregados sob demanda (19)
- Retomar no passo exato depois de uma queda (22)
- Tela de replay evento a evento (23)
- Busca no texto das conversas e marcadores (24)
- Ramos de conversa alternáveis (26)
- Modos de aprovação no agente principal, com editar antes de aprovar (27)
- Permissões concedidas pelo usuário e caminhos protegidos (28)
- Orientar um turno em andamento (32)
- Fila de mensagens e "responda agora" (33)
- Ferramenta de pergunta ao usuário, com chave para desligar (34)
- Ajuste de esforço de raciocínio pelo usuário, com o raciocínio visível (38)
- Laços autônomos com nome, reutilizáveis (39)
- "Pronto" só depois de teste ou build passar (40)

## 3. Ferramentas e execução

**Falta**

- Navegar em sites com o login salvo do usuário (?) (48)
- Fila de páginas bloqueadas para outra via de leitura (49)
- Vários tipos de sandbox à escolha (54)
- Uma ferramenta de execução para qualquer linguagem (55)
- Comandos em segundo plano (57)
- Vários tipos de sistema de arquivos (59)
- Enviar trabalho para computação remota (60)
- Execução ciente do hardware (61)
- Cotação de GPU (62)
- Geração de vídeo por modelo (64)
- Clonagem de voz (66)
- Entender áudio e vídeo, com transcrição e quadros-chave (69)
- Integrações com aplicativos por OAuth, com gatilhos (71)
- Portal único de ferramentas (72)
- Catálogo de aplicativos de linha de comando (73)
- Ferramentas compostas e chamadas por programa (75)

**Metade**

- Cadeia de buscadores de reserva quando o nosso cai (44)
- Leitura de páginas com JavaScript em todo turno (hoje só admin) (47)
- Transcrição do YouTube e Wayback Machine (50)
- Navegador que clica e digita (51)
- Controle de computador e celular (52)
- O agente rodar código em sandbox (53)
- Caderno de células com tabelas e figuras (56)
- Arquivos de trabalho fora do Octa (58)
- Geração e edição de imagem (desligada de propósito) (63)
- Ditado no servidor (67)
- Conversa por voz que se pode interromper (?) (68)
- Busca de imagens na web (70)
- Ferramenta longa genérica, com progresso (74)
- Cache de resultados de busca e de fontes (76)
- Respeito a robots.txt e limite por site (77)

## 4. Documentos e formatos

**Falta**

- EPUB, MOBI, AZW3 (80)
- Áudio como fonte (81)
- Leitura multimodal ampla (83)
- Planilha com fórmulas e gráficos (87)
- Importar PPTX mantendo o layout (89)
- Edição com marcas de revisão no Word (91)
- Edição de PDF (92)
- Edição no próprio arquivo de Excel e PowerPoint (93)
- Escrever e compilar LaTeX (96)
- Ajudas de editor LaTeX (97)
- Markdown para LaTeX (99)
- Exportar conversa e relatório em Markdown (?) (100)

**Metade**

- Entrada de Excel, PowerPoint, CSV e HTML (78)
- OCR: existe no leitor, mas está desligado (79)
- Escolha do leitor de documento (82)
- Figuras, tabelas e equações extraídas do PDF, com legenda (84)
- Caixa da página levada até a citação (85)
- Word a partir de modelo do usuário (86)
- Apresentação como arquivo PPTX ou HTML (88)
- Versões de arquivos enviados (94)
- Prévia de Office, SVG e ZIP (95)
- Galeria de modelos: pôster, carta, slides (98)
- Diferença visual por trecho nas mudanças propostas (?) (101)
- Recortar uma região do PDF para o chat (102)
- Citar arquivo no chat com @ (103)
- Análise de CSV e XLSX enviados (104)
- Transformações de conteúdo definidas pelo usuário (105)

## 5. Memória e conhecimento

**Falta**

- O agente se lembrar de guardar memória por conta própria (111)
- Observações com provas e contagem de provas (112)
- Modelos mentais permanentes (113)
- Operação de reflexão (116)
- Wiki que se organiza sozinha (121)
- Memória em arquivos de texto (123)
- Contexto como sistema de arquivos (124)
- Memória com versões e sincronização (125)
- Memória lembrada marcada como dado, não como ordem (?) (127)
- Memória de projeto a partir do histórico (129)
- Lições de falhas que perdem peso com o tempo (132)
- Escolha do motor de RAG (137)
- Trazer o próprio buscador (142)
- Migrar de outros agentes (145)
- Base de conhecimento estruturada por execução (146)
- Benchmark de memória (149)

**Metade**

- Camadas: falta a diária e o resumo central (107)
- Resumo curto e visão geral por fonte e por memória (108)
- Bancada de memória: listar, inspecionar, editar (109)
- Destilação noturna ou ao fim da sessão (110)
- Extração de fatos, entidades, relações e tempo (114)
- Lembrança por vetor + grafo + tempo, com teto de tokens (115)
- Grafo feito das memórias, fontes e entidades (119)
- Navegar pelo grafo de memórias e fontes (120)
- Origem da memória: ligação com a obra conferida (122)
- Varredura de segredos e dados pessoais ao gravar memória (126)
- Memória compartilhada com agentes de fora (128)
- Modelo do usuário que evolui a cada sessão (?) (130)
- Padrões de comportamento aprendidos, com confiança (131)
- Ciclo de vida da nota: estados, duplicatas, saúde (133)
- Outro banco de memória além do Atlas (134)
- Modelo pequeno para reordenar e decidir (136)
- Conectar Obsidian, Zotero, Notion ou repositório do usuário (138)
- Índices que se atualizam sozinhos (139)
- Ligar e desligar cada fonte no que o modelo recebe (?) (143)
- Importar uma pasta de notas (144)
- Resumo da sessão que a pessoa abre e edita (147)
- Compilar fontes em wiki, grafo ou relatório num passo (148)

## 6. Skills, plugins e MCP

**Falta**

- Criar skill conversando (152)
- O agente criar skill sozinho, para aprovação (153)
- A Zaeon como servidor MCP (159)
- Servidores MCP como base de conhecimento e com imagem (?) (163)
- Pacote para vários aplicativos de agente (166)
- Pacotes de regras (169)
- Domínios sem nada: proteômica (173), raciocínio terapêutico (175), IA em saúde e biossinais (176), bem-estar animal pré-clínico (177), neurociência e eletrofisiologia (179), métodos de aprendizado de máquina (180), automação de laboratório (185), multi-ômica (186), engenharia de proteínas (187), infraestrutura de pesquisa (190), normas regulatórias e de qualidade (192)

**Metade**

- Loja de skills com instalação por GitHub ou link (151)
- Porteiro de segurança ao importar skill (154)
- Testes de skill: só 9 das 46 têm contrato (155)
- Skill por usuário ou projeto, com partilha (156)
- Usuário adicionar servidor MCP (158)
- OAuth e recarga sem reinício no MCP (160)
- Detectar mudança de ferramenta e testar servidor (162)
- Busca de ferramentas em vez de listar todas (164)
- Plugins de terceiros (165)
- Comandos de barra do usuário (?) (168)
- Registro de ferramentas de fora (170)
- Domínios só com instrução, sem ferramenta que roda: bioinformática (171), quimioinformática (172), pesquisa clínica (?) (174), imagem médica (178), materiais, física, astronomia e quântica (181), simulação de engenharia (182), ciências da terra (183), estatística (184), bancos científicos (189), metodologia e editais (191), modelos científicos locais (193), pacotes de engenharia de software (194), pacotes de negócio (195)

Observação: as 46 skills são só texto de instrução; nenhuma traz código.

## 7. Fluxo de pesquisa

**Falta**

- Coletar código e conjuntos de dados (201)
- Triagem de literatura por critérios, com aprovação humana (202)
- Nota de qualidade do periódico e alerta de predatório (208)
- Auditoria de independência das fontes (214)
- Pesquisa recursiva com profundidade e largura (219)
- Controle de registro do relatório (221)
- Matriz de cobertura (223)
- Árvore de pesquisa com becos sem saída (228)
- Registro automático de decisões enquanto se trabalha (229)
- Prever antes de agir (230)
- Artefato de pesquisa legível por agente (231)
- Origem de cada arquivo gerado (233)
- Manifesto de reprodutibilidade (234)
- Perguntar ao artefato (236)
- Gerar código de experimento (238)
- Artigo → código (239)
- Experimento que se conserta sozinho (240)
- Executores de experimento por área (241)
- Experimentos incrementais (242)
- Seguir, refinar, mudar de rumo ou ramificar (243)
- Análise estatística de resultados (244)
- Artigo em estilo de enciclopédia (250)

**Metade**

- Fontes citáveis além de artigo: registros de ensaios, documentos regulatórios, séries econômicas (198)
- Sugestões diárias de artigos e caminhada pelo grafo de citações (199)
- Importar do Zotero (200)
- Resumo por trecho com nota frente à pergunta (204)
- Ficha estruturada por artigo (206)
- Contagem de citações e licença à mostra (207)
- Retratação: sinalizar, baixar o peso e reconferir antes de entregar (209)
- Conferir afirmações e números em documentos e respostas do chat (212)
- Ranking de contradições entre fontes (213)
- Nota de qualidade permanente por fonte (?) (215)
- Índice de afirmações com provas, pesquisável (217)
- Níveis de profundidade com orçamento (220)
- Vários críticos em paralelo e editor que só aplica remendos (222)
- Escolha adaptativa das fontes acadêmicas (224)
- Oficina de hipóteses com a pessoa (227)
- Pacote de pesquisa num arquivo só, com evidências, que se importa e ramifica (232)
- Revisão de rigor antes de publicar (235)
- Linhas de base e conferência de reprodutibilidade no desenho do experimento (237)
- Vigia de qualidade durante a pesquisa (?) (245)
- Carta de resposta aos revisores (249)
- Versões rotuladas do manuscrito e diferença completa (251)
- Benchmark público e reprodutível (252)
- Filme narrado da trajetória da pesquisa (253)

## 8. Aprendizado e ensino

**Falta**

- Diagnóstico antes de ensinar (254)
- Protocolo de narração + desenho transmitidos juntos (276)
- Interromper o tutor levando o estado do quadro (277)
- O aluno desenha e o tutor corrige no lugar (?) (278)
- Estilos de aula trocáveis (284)
- Avaliar se a aula ensinou (292)
- Exportar curso em PPTX, HTML único, pacote de recursos (294)

**Metade**

- Prever, explicar, conferir (257)
- Sessões de prática separadas, com dicas adaptativas (258)
- Banco de questões entre lições (260)
- Correção de resposta aberta por IA (hoje é manual) (261)
- Anki, calendário e repetição espaçada por cartão (263)
- Diário de estudo e sugestão do próximo passo (264)
- Livro vivo compilado das fontes (265)
- Destaques, notas de margem, traduzir e ouvir a seleção (267)
- Estudo sobre vídeo com transcrição e pergunta no minuto (268)
- Apontador a laser nas cenas narradas (270)
- O professor de IA operar a simulação (272)
- Colegas de IA que debatem e chamam o aluno (273)
- Perguntar sobre um elemento da lição (274)
- Quadro ao vivo com o tutor desenhando (275)
- Widgets de arrastar com prever e conferir (279)
- Replay da lição com velocidade e galeria (280)
- Aprendizado por projeto com papéis e marcos (281)
- Projeto de programação conferido em sandbox (282)
- Agente que monta e conserta cursos (283)
- Conta de responsável ligada ao aluno (286)
- Companheiro tutor com biblioteca própria e mais canais (287)
- Animação matemática renderizada (290)
- Setas e rótulos sobre qualquer imagem (293)
- Registro comunitário de lições (295)
- Gerar estudo a partir de mensagem em aplicativo de chat (?) (297)
- Comparar o mesmo estudo em dois modelos (298)

## 9. Visualização e mídia

**Falta**

- Editar só as formas selecionadas do diagrama (304)
- Histórico de versões do diagrama (305)
- Várias figuras candidatas em paralelo (308)
- Refinar e ampliar imagem (309)
- Infográficos (?) (310)
- Pôster científico (318)
- Painéis de dados gerados pelo agente (319)

**Metade**

- Diagrama num quadro editável (301)
- BPMN, mapa de jornada, várias páginas, exportar .drawio (302)
- Redesenhar a partir de imagem ou documento (?) (303)
- Olhar e corrigir o próprio desenho em diagramas, figuras, 3D e vídeo (306)
- Ilustração acadêmica em etapas (307)
- Figura de publicação: barras de erro, intervalo de confiança, resolução de impressão (311)
- Imagens inseridas sozinhas nos relatórios (312)
- Vídeo a partir de código de animação (315)
- Legendas (SRT/VTT) e capítulos no vídeo (316)
- Mapa do processo de pesquisa (320)

## 10. Engenharia

**Falta**

- Perfis de corte 2D (DXF) (323)
- Mecanismos e montagens animadas (324)
- Modelos implícitos com controles (325)
- Análise de esforço por elementos finitos (329)
- Desenho técnico cotado em PDF (330)
- Entrega para fabricação: fatiamento e orçamento (332)
- Descrição de robô (URDF, MJCF) (333)
- Código de infraestrutura → diagrama (335)
- Fluxo guiado por testes com evidência (337)
- Triagem de issues (339)
- Agente de limpeza de código e de documentação (341)

**Metade**

- Estúdio de CAD ao vivo, com versões e edição à mão (326)
- Placa de circuito: esquema, roteamento, conferência de regras, arquivos de fábrica (327)
- Conferência de fabricabilidade (328)
- Render fotorrealista (331)
- Ícones de nuvem nos diagramas de arquitetura (334)
- Revisão de código em contexto limpo (338)
- Agente que roda build e testes e escreve teste de ponta a ponta (340)
- Revisão de segurança do código do aluno (342)
- Central de vários agentes de código (343)
- Agente de código no terminal e no CI (344)
- Aplicativos internos para pessoas escolhidas (345)
- Agente que afina o próprio harness (346)

Observação: KiCad, FreeCAD e Blender são só instrução; CAD de verdade é só o SolidCraft.

## 11. Colaboração e canais

**Falta**

- Páginas de visitante e chat embutível (354)
- Partilhar skills e memórias revisadas com a equipe (361)
- Passar arquivo ou pasta para outro agente por um link (362)

**Metade**

- Escopo próprio por pessoa, canal e robô (348)
- Console de políticas do administrador (351)
- Link de leitura da conversa, com validade, sem login (352)
- Telegram, Discord, Slack e outros (355)
- Canal de e-mail (356)
- Mesma conversa no aplicativo de chat e na web (?) (357)
- Parear um segundo aparelho (358)
- Atribuir companheiros a usuários (360)
- Projetos com instruções e estante de documentos (363)
- Sincronização entre aparelhos (364)
- Avisos de tarefa concluída e escalada (365)

## 12. Automação e operação

**Falta**

- Eventos de aplicativos ligados disparando o agente (369)
- Webhooks de saída (371)
- Fluxos duráveis desenhados em grafo (372)
- Estimativa de custo antes de rodar (379)
- Exportar execuções para um sistema de rastreio (380)
- Backup agendado dos bancos e arquivos (386)
- Assistente de configuração (387)

**Metade**

- Tarefas agendadas do usuário (366)
- Assinaturas de tema com resumo entregue (367)
- Webhook de entrada genérico (368)
- Vigias permanentes do usuário (370)
- Quadro de tarefas em segundo plano (373)
- Execução em lote (374)
- Geração de trajetórias para treino (375)
- Comando de diagnóstico da instalação (376)
- Orçamento em dinheiro por execução e por usuário (378)
- Replay de passos que falharam (382)
- Métricas do aplicativo principal e linha de comando de admin (384)
- Lixeira no servidor (hoje é só no navegador) (385)
- Cache de prompt explícito (?) (388)

## 13. Plataforma, segurança e implantação

**Falta**

- Modo JSON sem tela, para scripts e CI (392)
- SDKs (394)
- Núcleo como biblioteca ou componentes embutíveis (395)
- Entrar com assinatura de outro serviço em vez de chave (400)
- Banco cifrado por usuário (404)
- Varredura de segurança da configuração do agente (411)
- Prompts visíveis e editáveis (?) (417)
- Instalador para vários aplicativos de agente (418)
- Pontos de extensão e configuração em camadas (420)
- Migração de espaço de trabalho (421)

**Metade**

- Aplicativo de Mac e Linux e atualização embutida (389)
- Terminal e linha de comando para o mesmo agente (391)
- API pública documentada, com chaves (393)
- Pacote de auto-hospedagem (396)
- Rodar sem internet (397)
- Chave que mantém todos os papéis em modelo local (398)
- Usuário adicionar provedor de modelo (399)
- Escolha do banco de armazenamento (401)
- Mais formas de login (403)
- Modo de privacidade e escopo de saída por execução (406)
- Política declarada de telemetria (?) (407)
- Segredos fora do alcance do agente fora do Octa (410)
- Confirmação antes de ação destrutiva no chat (412)
- Imagens assinadas, origem e lista de componentes (413)
- Auditoria das ações do agente no produto todo (414)
- Compra de crédito ligada à cota (415)
- Temas próprios e mapa de atalhos (416)

---

## Arquivos de apoio

Em inglês, na pasta `docs/lacunas-apoio/`:

- `catalogo.md`: os 421 recursos, com o projeto que tem cada um.
- `cruzamento-a.md` e `cruzamento-b.md`: cada linha com o estado e o arquivo do nosso código que serve de evidência.
