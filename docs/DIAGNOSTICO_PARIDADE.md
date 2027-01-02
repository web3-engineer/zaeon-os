# Diagnóstico de paridade (gerado)

Gerado por `scripts/paridade-diagnostico.ts` em 2027-01-02, no commit `45ca54d`. Não edite à mão: rode o script de novo.

## Como repetir

```bash
npx tsx scripts/paridade-diagnostico.ts            # escreve este arquivo
npx tsx scripts/paridade-diagnostico.ts --conferir # só confere; sai com erro se um pilar cair ou um caminho citado sumir
npx vitest run lib/paridade lib/inventario          # a mesma conferência, como teste
```

## O que este diagnóstico mede e o que não mede

- Mede: se os arquivos que sustentam cada capacidade existem, se têm teste ao lado, se alguém que não é teste os usa, e quantas ferramentas e skills o agente pode chamar de verdade.
- Lê só o que está versionado no git (`git ls-files`): um arquivo novo ainda sem commit aparece como ausente.
- Não mede: qualidade, profundidade, nem se o recurso está ligado em produção. A comparação linha a linha com os 36 projetos (inteiro, metade, falta) está em `docs/PLANO_PARIDADE.md` e é leitura humana.

## Resumo

- Pilares de pé (arquivos existem e há teste): **16 de 16**.
- Caminhos citados no plano: 272. Ausentes: 0. Código sem teste de mesmo nome ao lado: 38 (pode estar coberto por outro teste). Código que nenhum arquivo fora de teste usa: 2.
- Arquivos no repositório: 6268, dos quais 1462 são de teste.
- O agente pode chamar: 58 ferramentas e 55 skills registradas; 90 no ar neste ambiente, 23 dependem de configuração do servidor, 0 desligadas, 0 presas (existem e não podem ser chamadas). Cardápio de ferramentas: 11568 letras.

## Pilares

| Capacidade | Área | Equivale a | De pé | Arquivos |
|---|---|---|---|---|
| Busca em oito bases acadêmicas (OpenAlex, Crossref, Semantic Scholar, arXiv, PubMed, Europe PMC, CORE, Unpaywall) com remoção de duplicatas e escolha de base pelo assunto | Pesquisa | gpt-researcher, local-deep-research, paper-qa | sim | `lib/scholar/retrieve.ts`, `lib/scholar/sources`, `lib/scholar/dedup.ts`, `lib/scholar/selecaoDeBases.ts` |
| Verificação de citações e rigor: artigo retratado fica de fora, preprint é marcado, frase que afirma mais do que o estudo sustenta é apontada | Pesquisa | paper-qa, AutoResearchClaw, hyperresearch | sim | `lib/scholar/verify.ts`, `lib/scholar/rigor.ts`, `lib/scholar/rigorDosResultados.ts`, `lib/tcc/rigor.ts` |
| Escrita de trabalho acadêmico por orquestra de agentes, com formatação ABNT e correção por sugestões com fonte | Pesquisa | AI-Researcher, AutoSci, claude-prism | sim | `lib/paper-orquestra`, `lib/abntFormat.ts`, `lib/tcc` |
| Conferências de ciência por regra fixa: estatística dos resultados, validação de método, reprodutibilidade, números contra a fonte, nota das fontes | Pesquisa | scientific-agent-skills, open-science, ToolUniverse | sim | `lib/agent/toolsRigor.ts`, `lib/agent/toolsCiencia.ts`, `lib/docs/analiseDeResultados.ts`, `lib/docs/validacaoDeMetodo.ts`, `lib/scholar/reprodutibilidade.ts`, `lib/scholar/conferirNumeros.ts`, `lib/scholar/notaDasFontes.ts` |
| Laço agêntico próprio (observar, agir, observar) com portão de permissão por agente, crítica que pede evidência e preferências por turno | Agente | deer-flow, deepagents, hermes-agent | sim | `lib/agent/aura-harness.ts`, `lib/agent/runtime.ts`, `lib/agent/acao.ts`, `lib/agents/capacidades.ts`, `lib/agent/preferenciasDoTurno.ts` |
| Skills em arquivo (SKILL.md) lidas do disco, com cardápio e ativação sob demanda | Agente | ECC, scientific-agent-skills, learnharness | sim | `lib/agent/skills-dir.ts`, `lib/agent/skills-boot.ts`, `.claude/skills` |
| Conectores MCP com auditoria de chamadas e recarga sem reiniciar | Agente | CowAgent, deer-flow, ToolUniverse | sim | `lib/agent/mcp.ts`, `lib/agent/mcp-boot.ts`, `lib/agent/mcpAuditoria.ts` |
| Memória de longo prazo por pessoa com busca vetorial, ligada às obras de onde cada lembrança veio | Memória | hindsight, OpenViking, khoj | sim | `lib/agent/memory.ts`, `lib/obras`, `lib/rag` |
| Biblioteca com leitor de obra inteira, dividida em capítulos, e formas de estudar a mesma obra (ouvir, podcast, vídeo) | Memória | open-notebook, SurfSense, Code2Video | sim | `lib/livros`, `lib/leitor`, `lib/videodoc`, `app/biblioteca` |
| Estudo gerado por IA em lições com verificação dos fatos por um conselho de modelos antes de chegar ao aluno | Ensino | DeepTutor, OpenMAIC, whiteboard-ai-tutor | sim | `lib/estudo`, `lib/estudo/verificar`, `lib/conselho` |
| Toda lição mostra: cena 3D descrita em dados, ilustração em camadas, montagem de eletrônica, diagramas e matemática desenhada | Ensino | OpenMAIC, next-ai-draw-io, PaperBanana | sim | `lib/visual3d`, `lib/ilustracao`, `lib/montagem`, `lib/diagrama`, `lib/matematica` |
| Estudo coletivo em sala, árvore de habilidades e cursos | Ensino | DeepTutor, OpenMAIC | sim | `lib/coletivo`, `lib/skilltree`, `lib/curso` |
| Bancada de engenharia e código: CAD por texto, fabricabilidade, conta de viga, diagramas de infraestrutura, triagem de segurança e engenharia reversa | Engenharia | text-to-cad, DeepCode, OpenHands | sim | `lib/cad`, `components/cad/PaginaDaBancada.tsx`, `lib/codigo/revisaoDeSeguranca.ts`, `lib/rea`, `lib/octa` |
| Inventário do que o agente pode chamar, com as três portas à vista, peso no cardápio, chave de emergência e métricas | Operação | hermes-agent, Agentero, qm | sim | `lib/inventario/componentes.ts`, `lib/inventario/doServidor.ts`, `lib/agent/desligadas.ts`, `lib/metrics`, `components/inventario/PainelDosComponentes.tsx` |
| Leitura da web só por um leitor intermediário, com bloqueio de endereço interno e lista de domínios proibidos | Operação | local-deep-research, khoj | sim | `lib/leitor/cliente.ts`, `lib/scholar/ssrf.ts`, `lib/scholar/buscaSegura.ts` |
| Credencial acadêmica verificável em rede pública (Solana), coisa que nenhum dos projetos de referência tem | Plataforma | sem equivalente na lista | sim | `lib/solana` |

## Provas citadas no plano

- Ausentes (0): nenhum.
- Código sem teste de mesmo nome ao lado (38; pode estar coberto por outro teste): `components/docs/PainelDeDados`, `lib/chat/lixeira`, `lib/llm/custo`, `lib/chore/agendaNatural`, `lib/agent/avisosDeFora`, `lib/chat/atalhos`, `lib/docs/exportarHtml`, `lib/agent/acaoQuePedeSim`, `lib/agent/toolsCiencia`, `lib/agent/skillVistoria`, `lib/cad/perfil2d`, `lib/cad/robo`, `lib/cad/viga`, `lib/docs/infraDiagrama`, `lib/octa/tdd`, `components/cad/BancadaDeEngenharia`, `lib/estudo/favoritas`, `lib/agent/toolSaida`, `lib/agent/skillPasta`, `lib/agent/skillRegras`, `lib/cad/robo.ts`, `lib/agent/preferenciasDoTurno`, `components/obras/Memoria`, `components/chat/DiagramaMermaid`, `lib/agent/memory-segredos`, `components/study/PraticaDaLicao`, `components/obras/Leitura`, `lib/orquestra/trilha`, `components/chat/SugestoesDeComando`, `lib/orquestra/react`, `lib/orquestra/enxame`, `lib/orquestra/criticos`, `lib/agent/toolsComposto`, `lib/arquivo/zipDeTeste`, `lib/agent/figurasDoCodigo-server`, `lib/chat/figuraDoCodigo`, `lib/agent/arquivosDoCodigo-server`, `lib/chat/arquivoDoCodigo`.
- Código que nenhum arquivo fora de teste usa (2): `lib/privacidade/semTelemetria`, `lib/arquivo/zipDeTeste`.

“Uso” é medido pelos imports estáticos (`from`, `import()`, `require`) com caminho relativo ou `@/`: um arquivo carregado por nome montado em tempo de execução aparece aqui como sem uso.
