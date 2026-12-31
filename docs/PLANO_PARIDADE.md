# Plano de paridade: tudo o que os projetos de referência têm, a Zaeon passa a ter

Escrito em 31/12/2026, a partir de `docs/LACUNAS_OPEN_SOURCE.md` (421 recursos de 36 projetos abertos: 72 inteiros, 210 pela metade, 139 ausentes). Este arquivo é o plano e também o registro do andamento: cada lote tem um estado, e ele muda aqui quando o lote fecha.

## Regras do trabalho

- Tudo em dev, no ramo `claude/memoria-obras-debitos`. Nada é publicado até o dono mandar.
- Nada entra desligado: recurso novo nasce ligado, com entrada visível na tela, e a chave serve só para desligar.
- Reescrever, não copiar. Nenhum projeto de referência é clonado ou instalado, e nenhum pacote novo entra, sem um sim do dono.
- Cada lote só fecha com testes, tipos, lint e conferência no navegador (com dados de exemplo, porque a prévia local não tem login nem banco).
- O número entre parênteses é a linha do catálogo (`docs/lacunas-apoio/catalogo.md`), a mesma numeração da lista de lacunas.

## Limites que valem para o plano inteiro

- Do lado dos outros projetos só os READMEs foram lidos. "Eles têm" quer dizer "o README diz que têm".
- A prévia local não grava no banco nem chama modelo. O que depende disso é testado com dublês e fica marcado como não conferido de ponta a ponta.
- Cerca de 60 dos 349 itens abertos dependem de algo que só o dono decide: instalar programa no servidor, baixar pacote, criar conta ou chave, gastar com GPU. Eles estão no lote 12 e nos avisos de cada lote; não são feitos por conta própria.

---

## Comparativo por área

| Área | Recursos | Inteiro | Metade | Falta | Cobertura hoje | Quem mais tem (recursos na área) | Lote |
|---|---|---|---|---|---|---|---|
| Núcleo do agente | 42 | 9 | 22 | 11 | 48% | DeepCode (20), ECC (15), DeepTutor (14) | 3 |
| Ferramentas e execução | 35 | 4 | 15 | 16 | 33% | DeepTutor (13), CowAgent (12), openhuman (10) | 11 e 12 |
| Documentos e formatos | 29 | 2 | 15 | 12 | 33% | SurfSense (15), DeepTutor (9), OpenMAIC (9) | 4 |
| Memória e conhecimento | 43 | 5 | 22 | 16 | 37% | hindsight (18), OpenViking (12), hyperresearch (11) | 0 e 1 |
| Skills, plugins e MCP | 46 | 5 | 24 | 17 | 37% | scientific-agent-skills (28), ToolUniverse (15), ECC (14) | 9 |
| Fluxo de pesquisa | 58 | 13 | 23 | 22 | 42% | AutoResearchClaw (22), hyperresearch (19), scientific-agent-skills (11) | 2 |
| Aprendizado e ensino | 45 | 12 | 26 | 7 | 56% | DeepTutor (22), OpenMAIC (19), whiteboard-ai-tutor (10) | 5 |
| Visualização e mídia | 23 | 6 | 10 | 7 | 48% | scientific-agent-skills (6), next-ai-draw-io (6), SurfSense (4) | 6 |
| Engenharia | 25 | 2 | 12 | 11 | 32% | text-to-cad (12), ECC (8), scientific-agent-skills (3) | 10 |
| Colaboração e canais | 19 | 5 | 11 | 3 | 55% | qm (9), DeepTutor (6), CowAgent (6) | 8 |
| Automação e operação | 23 | 3 | 13 | 7 | 41% | deer-flow (10), DeepTutor (6), hermes-agent (5) | 7 |
| Plataforma, segurança e implantação | 33 | 6 | 17 | 10 | 44% | OpenMAIC (15), local-deep-research (15), DeepTutor (12) | 8 e 12 |

"Cobertura hoje" conta inteiro como 1 e metade como 0,5. É uma régua grosseira para ordenar o trabalho, não uma nota de qualidade.

## Comparativo projeto a projeto

Para cada projeto de referência: quantos recursos o README dele declara, quantos desses a Zaeon já tem inteiros, quantos pela metade e quantos faltam, e as linhas do catálogo que faltam.

| Projeto | Recursos | Temos inteiro | Metade | Falta | Cobertura | Linhas que faltam |
|---|---|---|---|---|---|---|
| HKUDS/DeepTutor | 107 | 34 | 58 | 15 | 59% | 18, 55, 64, 73, 80, 100, 137, 152, 163, 166, 379, 387, 392, 394, 400 |
| THU-MAIC/OpenMAIC | 72 | 18 | 38 | 16 | 51% | 18, 64, 66, 69, 81, 89, 100, 152, 166, 277, 284, 294, 394, 395, 420, 421 |
| aiming-lab/AutoResearchClaw | 68 | 17 | 26 | 25 | 44% | 29, 30, 31, 60, 61, 96, 99, 123, 132, 146, 153, 159, 186, 201, 202, 234, 238, 240, 241, 242, 243, 244, 361, 371, 417 |
| zhayujie/CowAgent | 62 | 13 | 37 | 12 | 51% | 18, 57, 69, 72, 121, 123, 125, 152, 153, 354, 386, 400 |
| K-Dense-AI/scientific-agent-skills | 60 | 10 | 31 | 19 | 42% | 60, 61, 153, 166, 173, 176, 177, 179, 180, 185, 186, 187, 190, 192, 202, 228, 310, 318, 332 |
| affaan-m/ECC | 59 | 7 | 31 | 21 | 38% | 6, 18, 20, 62, 69, 89, 123, 127, 129, 153, 159, 166, 169, 180, 337, 339, 341, 361, 387, 411, 418 |
| jordan-gibbs/hyperresearch | 57 | 17 | 28 | 12 | 54% | 16, 20, 48, 49, 121, 123, 125, 159, 166, 214, 221, 223 |
| bytedance/deer-flow | 47 | 8 | 29 | 10 | 48% | 12, 54, 64, 137, 163, 319, 372, 380, 387, 395 |
| HKUDS/DeepCode | 45 | 6 | 27 | 12 | 43% | 3, 6, 12, 16, 18, 29, 57, 111, 152, 239, 372, 392 |
| LearningCircuit/local-deep-research | 45 | 14 | 22 | 9 | 56% | 100, 142, 159, 208, 380, 394, 395, 404, 420 |
| EvoScientist/EvoScientist | 38 | 5 | 24 | 9 | 45% | 12, 96, 132, 153, 244, 392, 394, 400, 421 |
| NousResearch/hermes-agent | 37 | 7 | 24 | 6 | 51% | 54, 72, 75, 111, 145, 153 |
| tinyhumansai/openhuman | 37 | 9 | 21 | 7 | 53% | 17, 42, 64, 71, 369, 372, 395 |
| yc-software/qm | 36 | 7 | 24 | 5 | 53% | 54, 55, 71, 361, 387 |
| aipoch/open-science | 36 | 7 | 21 | 8 | 49% | 60, 159, 202, 233, 234, 392, 394, 400 |
| hindsightai/hindsight | 35 | 6 | 16 | 13 | 40% | 112, 113, 116, 121, 129, 149, 159, 166, 371, 394, 395, 400, 420 |
| MODSetter/SurfSense | 35 | 10 | 15 | 10 | 50% | 69, 80, 81, 87, 91, 92, 93, 100, 309, 310 |
| volcengine/OpenViking | 26 | 4 | 10 | 12 | 35% | 20, 83, 121, 123, 124, 149, 159, 166, 387, 394, 400, 418 |
| amosblomqvist/learnharness | 24 | 5 | 14 | 5 | 50% | 123, 152, 254, 400, 417 |
| DayuanJiang/next-ai-draw-io | 23 | 3 | 14 | 6 | 43% | 159, 163, 166, 304, 305, 335 |
| mims-harvard/ToolUniverse | 23 | 3 | 13 | 7 | 41% | 75, 159, 175, 180, 186, 187, 394 |
| assafelovic/gpt-researcher | 21 | 6 | 10 | 5 | 52% | 100, 159, 166, 219, 380 |
| HKUDS/AI-Researcher | 21 | 6 | 8 | 7 | 48% | 3, 96, 201, 238, 240, 244, 392 |
| lfnovo/open-notebook | 21 | 8 | 11 | 2 | 64% | 69, 81 |
| delibae/claude-prism | 20 | 3 | 14 | 3 | 50% | 96, 97, 318 |
| Future-House/paper-qa | 20 | 4 | 13 | 3 | 52% | 208, 250, 417 |
| khoj-ai/khoj | 19 | 8 | 11 | 0 | 71% | nenhuma |
| poco-ai/Agentero | 18 | 4 | 10 | 4 | 50% | 96, 159, 166, 386 |
| OpenHands/OpenHands | 17 | 1 | 10 | 6 | 35% | 54, 339, 369, 372, 394, 395 |
| molly554/whiteboard-ai-tutor | 16 | 5 | 7 | 4 | 53% | 276, 277, 278, 294 |
| earthtojake/text-to-cad | 16 | 1 | 7 | 8 | 28% | 166, 323, 324, 325, 329, 330, 332, 333 |
| langchain-ai/deepagents | 15 | 2 | 9 | 4 | 43% | 17, 54, 59, 380 |
| ARA-Labs/Agent-Native-Research-Artifact | 15 | 0 | 8 | 7 | 27% | 228, 229, 230, 231, 233, 236, 362 |
| PKU-DAIR/AutoSci | 13 | 2 | 5 | 6 | 35% | 60, 96, 121, 228, 244, 400 |
| dwzhu-pku/PaperBanana | 7 | 0 | 4 | 3 | 29% | 166, 308, 309 |
| showlab/Code2Video | 7 | 1 | 5 | 1 | 50% | 292 |

Leitura da tabela:

- O projeto mais largo é o DeepTutor (107 recursos). Já temos 34 inteiros e 58 pela metade; faltam 15.
- Onde estamos mais longe, em proporção: ARA (artefato de pesquisa legível por agente), text-to-cad, OpenHands, PaperBanana e OpenViking. São projetos estreitos e fundos; cada um vira um lote ou parte de um.
- Onde estamos mais perto: khoj (nada falta inteiro), open-notebook, paper-qa e claude-prism.
- A maior parte do trabalho é fechar metades: 210 itens pela metade contra 139 ausentes.

---

## Os lotes

Estados: **feito** (em dev, conferido), **em curso**, **a fazer**, **espera o dono**.

| Lote | Tema | Itens | Estado |
|---|---|---|---|
| 0 | Memória ligada a obras, Biblioteca, leitor e formas de estudar | 18 da parte 1 + (80, 119, 120, 122, 109, 265, 267) | feito, com sobras listadas abaixo |
| 1 | Memória que se cuida sozinha | 107–116, 126, 127, 132, 133, 147 | feito em dev, com metades: 107 e 108 (por dia e o que mais pesa, em lista, sem texto de resumo), 109, 110, 111 (regra de quando guardar, ligada na gravação), 112, 113 (o que sei sobre você), 116 (refletir por palavras), 126, 127, 133. Pela metade: 114 (relações com tipo calculadas; entidades e tempo por modelo não), 132 (texto e peso da lição prontos; nenhum ponto do agente grava lição ainda), 147 (resumo da sessão editável não feito) |
| 2 | Pesquisa com rigor à mostra | 202, 206–209, 213, 214, 217, 223, 228, 229, 233, 234 | feito em dev, com metades: 202 (triagem com aprovação; a resposta ainda não é refeita da lista aprovada), 208 (sinais, sem nota), 209, 213 (por palavras), 214, 217, 223, 228 e 229 (caminho guardado ao fim da pesquisa), 234 (registro com soma). Faltam: 206 e 207 completos (método, amostra, licença) e 233 (origem de figura e tabela) |
| 3 | Núcleo do agente | 1, 3, 12, 14, 16–18, 20, 31, 34, 38 | feito em dev, com metades. Feitos: 1 (passos do turno no chat da pesquisa, com o plano em palavras), 3 ("O que você faria?" nos Ajustes do chat: plano sem rodar nada), 16 (o primeiro pedido volta inteiro quando sai das mensagens relidas), 18 (aviso de conversa cheia, por estimativa), 20 (ganchos depois da ferramenta e antes de parar), 34 ("Não me faça perguntas de volta"). 14 já existia. Pela metade: 12 (conferência de fábrica no fim; sem meta escrita pela pessoa), 17 (guardar saída grande e buscar pela alça prontos e testados; nenhuma ferramenta usa ainda), 31 (avisa quando a revisão não aprovou; não pausa), 38 (esforço rápido/normal/profundo muda revisões e tamanho da resposta; não muda o quanto o modelo pensa nem mostra o raciocínio). Só no chat da pesquisa; nada conferido com conta real |
| 4 | Documentos e formatos | 78, 80, 96, 99, 100, 104, 316 | feito em dev, com metades. Feitos: 99 (Markdown para LaTeX, com fórmulas, tabelas, listas, citações [n] e referências), 100 (Baixar a conversa em Markdown, nos Ajustes do chat da pesquisa), 104 (CSV/TSV anexado chega com o resumo de cada coluna calculado pelo código). Pela metade: 78 (CSV, TSV e HTML entram como anexo; Word já entrava; Excel e PowerPoint não), 80 (EPUB entra; MOBI e AZW3 não, são formatos fechados), 96 (baixa o .tex pronto; não compila nem mostra o PDF, falta um compilador no servidor: depende do dono), 316 (SRT, VTT e capítulos prontos e testados; falta o botão no vídeo e gravar no MP4). EPUB usa o jszip que vem com o mammoth, sem declarar no package.json. Nada conferido no navegador com conta |
| 5 | Aprendizado | 254, 257, 260, 261, 263, 264, 284, 292, 294 | feito em dev, com metades. Feitos: 254 (Por onde começar: até 5 perguntas espalhadas, com a confiança de quem responde, e a lição indicada), 263 (cartões para o Anki e agenda de revisão em .ics, mais cedo onde houve erro), 292 (nota de cada lição aberta, tirada dos números da pessoa: acerto, ritmo, até onde foi). Pela metade: 260 (banco de perguntas do estudo com o que vale rever; sem marcar favorita nem citar no chat nem juntar estudos), 294 (o estudo inteiro em Markdown; sem PPTX, HTML único nem ZIP), 264 (já havia o Resumo e a sugestão de continuar; diário por dia não foi feito). Faltam 257 (prever antes de explicar), 261 (correção de resposta aberta por IA) e 284 (estilos de aula), que mexem no gerador de estudos. Visto no navegador em /zz-estudo?exatas; fórmula na pergunta do diagnóstico aparece crua |
| 6 | Visualização | 304, 305, 310, 311, 318–320 | feito em dev, com metades: **311** hastes de erro e intervalo de 95% no gráfico do chat (`erro`, `min`/`max` ou amostra em `valores`), legenda do que a haste é, figura para baixar em SVG e PNG a 300 dpi (`lib/chat/figura`); **319** painel de dados de uma planilha, com números de cima e gráficos por categoria (`lib/docs/painel`, `components/docs/PainelDeDados`), hoje só na prévia `/zz-painel`, falta a entrada no chat; **318** pôster A0 em LaTeX a partir do estudo, botão em "Levar e rever" (`lib/docs/poster`), sem PPTX e sem compilar; **320** coberto pela árvore "Caminho da pesquisa" do lote 2. Não feitos: **304**, **305** (edição e histórico de diagramas) e **310** (infográficos). De passagem: fórmulas do diagnóstico agora desenhadas. |
| 7 | Automação e operação | 366, 367, 371, 376, 378, 379, 385 | feito em dev, com metades: **385** lixeira das conversas (30 dias, neste aparelho; trazer de volta regrava no servidor) dentro dos Ajustes do chat de pesquisa (`lib/chat/lixeira`, `components/chat/LixeiraDeConversas`), falta no chat de estudos e não é lixeira no servidor; **379** estimativa de gasto junto do "O que você faria?" (`lib/llm/custo`), em tokens, sem pedir um sim antes de trabalho grande; **378** níveis de teto com avisos em 50, 80 e 100% (`estadoDoOrcamento`, `avisosCruzados`, `cabeNoTeto`), ainda não ligado ao motor; **366** agenda em palavras para regra, cron e próxima vez (`lib/chore/agendaNatural`), sem tela nem execução de tarefa da pessoa; **371** aviso assinado para fora com HMAC, endereço público só, novas tentativas (`lib/agent/avisosDeFora`), sem cadastro de endereço nem disparo (precisa de gravação no banco); **376** `npx tsx scripts/doutor.ts` (Node, pacotes, Prisma, nomes de variáveis, disco, serviços com `--servicos`). Não feito: **367** (assinaturas de assunto com resumo entregue). |
| 8 | Plataforma e colaboração | 159, 352, 354, 392, 393, 412, 416, 417 | feito em dev, com metades: **417** instruções da própria pessoa para as respostas (até 600 letras, cercadas, nunca acima das regras do sistema) nos Ajustes do chat de pesquisa; os textos internos de cada etapa continuam fixos no código; **416** atalhos de teclado com a lista nos Ajustes (`lib/chat/atalhos`, `components/chat/AtalhosDoChat`), sem tema feito pela pessoa; **352** "Baixar como página": a conversa num arquivo .html só, sem script (`lib/docs/exportarHtml`); link público que expira precisa de gravação no banco; **412** regra pura do sim antes de apagar, pagar, enviar ou rodar comando que destrói (`lib/agent/acaoQuePedeSim`); o chat principal hoje não tem ferramenta desse tipo, então não há onde ligar. Esperam o dono (chaves de acesso guardadas no banco): **159** servidor MCP da Zaeon, **354** páginas de convidado e chat embutido, **392** modo JSON de linha de comando, **393** API pública com chave. |
| 9 | Skills | 152–156, 168, domínios 171–189 | feito em dev, com metades: **184** ferramenta `estatistica` do agente (descrever, teste t de Welch com p e d de Cohen, correlação, tamanho de amostra); **171** ferramenta `sequencia` (GC, reverso complementar, transcrição, tradução, Tm de iniciador, massa de proteína); **172** ferramenta `massa_molar` (fórmulas com parênteses e hidratação, composição, mols); as três puras, sempre registradas e na base de toda agente (`lib/agent/ciencia`, `lib/agent/toolsCiencia`); **168** comandos de barra da pessoa no chat de pesquisa, com quatro de fábrica (`lib/chat/comandos`, `components/chat/ComandosDaPessoa`), sem lista de sugestões ao digitar; **154** vistoria de segurança de skill importada com veredito e trava por impressão digital (`lib/agent/skillVistoria`), ainda não ligada à importação. Não feitos: **152**, **153** (criar skill conversando ou sozinha), **155** (contrato nas 37 skills que faltam), **156** (instalar por pessoa ou projeto) e os domínios **173–183, 185–187, 189**, que pedem programas e bases de fora (downloads = dono). |
| 10 | Engenharia | 323, 324, 329, 330, 333, 335, 337 | feito em dev, com metades: **323** chapa com furos em DXF R12, com conferência de furo fora ou perto da borda (`lib/cad/perfil2d`), só chapa plana, sem planificar dobra; **330** folha de desenho A4 em SVG com cotas gerais, lista de furos, escala e legenda, uma vista só e sem PDF; **333** robô em URDF com inércia e limites (`lib/cad/robo`), sem SRDF nem MJCF; **324** juntas e cinemática direta no plano para animar, sem a animação na tela; **329** tensão, flecha e coeficiente de segurança de viga por fórmula fechada (`lib/cad/viga`), também como ferramenta `viga` do agente; não é elementos finitos nem desenha no modelo; **335** Terraform para diagrama Mermaid agrupado por função (`lib/docs/infraDiagrama`), sem CDK nem CloudFormation; **337** leitura da saída de teste e veredito vermelho, verde, arrumado com cobertura (`lib/octa/tdd`), ainda não ligado ao Octa. Na tela: prévia `/zz-engenharia` (`components/cad/BancadaDeEngenharia`); falta a entrada dentro do Eiffel e do chat. |
| 11 | Metades restantes das doze áreas | o que sobrar dos 210 | em andamento. Primeira leva feita em dev: bloco `terraform`/`hcl` numa resposta do chat vira diagrama e bloco `csv` vira painel de dados, com o texto original fechado embaixo (`components/chat/BlocoComVisao`, fecha a falta de entrada no chat dos lotes 6 e 10); sugestões de comando de barra ao digitar (`SugestoesDeComando`, lote 9); atalho de baixar a conversa ligado (lote 8). Segunda leva: parar a resposta no chat de pesquisa, por botão e por Esc, ficando na tela o que já chegou (o trecho parado não vai para a memória da conversa); vistoria de skill por comando, `npx tsx scripts/vistoriar-skill.ts <pasta> [--trava]` (**154**; a Zaeon não tem tela de importar skill). Terceira leva: botões SRT e VTT no player do vídeo do documento (**316**; gravar a legenda dentro do MP4 segue fora); o estudo como página HTML única, que imprime bem, em "Levar e rever" (**294**, `markdownEmPagina`; PPTX e ZIP seguem fora). Quarta leva: banco de perguntas do estudo aberto em "Levar e rever", com estrela de favorita guardada no aparelho, filtro e cartões só das favoritas (**260**, `lib/estudo/favoritas`, `BancoDePerguntas`; citar no chat e juntar estudos seguem fora); visto no navegador em `/zz-estudo?exatas`. Quinta leva: meta escrita pela pessoa (**12**), "O que a resposta precisa ter" nos Ajustes do chat de pesquisa, até 300 letras; entra cercada no contexto e o agente confere a própria resposta contra ela, terminando com "Ficou faltando:" quando não cumpre. É conferência feita pelo próprio modelo, não por código. Sexta leva: teto de gasto da conversa (**378**, **379**) nos Ajustes do chat de pesquisa, com avisos em 50, 80 e 100% e um sim antes de enviar quando o teto foi atingido (`components/chat/TetoDaConversa`); a conta é estimativa pelo tamanho do texto, vale neste aparelho e não trava o motor no servidor. Sétima leva: saída grande com alça em uso (**17**): a página aberta que passa do corte de 4 mil letras fica guardada inteira por 30 minutos, só para a pessoa, e a ferramenta nova `buscar_no_guardado` acha trechos do resto (`lib/agent/toolSaida`, na base de toda agente). Só `abrir_url` guarda por enquanto; o guardado fica na memória do processo e some se o servidor reinicia. Oitava leva: infográfico do estudo (**310**), uma folha em SVG com as partes, o andamento e os números da pessoa, botão em "Levar e rever" (`lib/estudo/infografico`); sai dos números do Resumo, não é infográfico livre pedido no chat. Nona leva: tela para o que estava só em código na engenharia (`components/cad/BancadaDeMecanismos`, em `/zz-engenharia`): braço de duas juntas que se move na tela e sai em URDF, e leitura da saída de uma rodada de teste (vitest, jest, pytest, go test). O braço é um só, plano; a leitura de teste ainda não está ligada ao Octa. Décima leva: a bancada ganhou endereço de verdade, `/engenharia` (sem login, só contas no aparelho), e um atalho na peça CAD aberta no estúdio (`components/studio/CadView`); ainda sem item no menu do site. Décima primeira leva: a agenda em palavras (**366**) ganhou tela e execução do lado da pessoa: "Horário de estudo" em "Levar e rever" lê a frase, mostra a próxima vez e gera um evento que se repete para o calendário dela (`lib/chore/agendaIcs`, `components/estudo/modo/HorarioDeEstudo`); a Zaeon não dispara nada sozinha no servidor. Décima segunda leva: diário do estudo por dia (**264**) em "Levar e rever", com o que foi feito em cada dia e os dias seguidos (`lib/estudo/diario`, `components/estudo/modo/DiarioDeEstudo`); nasce de retratos anotados quando a pessoa abre o Resumo, fica no aparelho e não junta os estudos numa tela só. Décima terceira e décima quarta levas: conferência no navegador do Resumo (horário, infográfico), dobra do arquivo de calendário contando bytes, e a resposta parada pelo "Parar" passa a ficar na tela e na conversa guardada com a marca de interrompida (`lib/chat/interrompida`); o servidor segue gerando até notar a conexão fechada. Décima quinta leva: o painel de dados deixou de somar o que não se soma (`naturezaDoNumero` em `lib/docs/painel`): código e numeração de linha ficam de fora, ano vira "de X a Y", taxa e preço unitário só têm média, e o gráfico de soma usa a primeira medida de verdade; a separação é por nome da coluna e forma dos valores, então coluna com nome incomum pode cair errada. Décima sexta leva: lições de falhas que perdem peso (**132**) ligadas ao motor: a mesma ferramenta falhando do mesmo jeito mais de uma vez vira um aviso curto no contexto dos próximos turnos da pessoa, com peso que cai pela metade a cada 7 dias (`lib/agent/licoesDeFalha`, gancho de depois da ferramenta, bloco em `runChatTurn`); fica na memória do processo, não no banco, e só cobre falha de ferramenta. Décima sétima leva: validação de skills nos testes (**155**): um teste acha todas as skills do repositório (50 hoje), passa cada uma pela vistoria e confere o cabeçalho com nome e descrição; nenhuma pode ser recusada (`lib/agent/skillPasta`, `lib/agent/skillsDoRepo.test.ts`); 7 seguem aprovadas com ressalvas, que o teste não barra. Décima oitava leva: resumo editável da conversa (**147**): botão "Baixar o resumo" nos ajustes do chat gera um Markdown com o que foi perguntado, o começo de cada resposta, as fontes citadas, o que ficou para depois (em caixas de marcar) e o que ficou sem resposta (`lib/docs/ataDaConversa`); é montado por regra, sem modelo, e não é guardado na memória da agente. Décima nona leva: origem de figura e tabela (**233**) no painel de dados: seção fechada "De onde vêm estes números" com o arquivo, uma impressão digital do conteúdo, como cada coluna foi lida e usada e a receita para refazer cada gráfico (`origemDoPainel` em `lib/docs/painel`), vista no navegador em /zz-painel; vale só para o painel de planilha, não para figuras do chat nem do estudo. Conferido de passagem: nenhuma outra ferramenta do agente corta texto além de `abrir_url`, então a alça de saída grande não tem mais onde entrar. Vigésima leva: diário de todos os estudos (**264**): em "Meus estudos", uma linha fechada "Seu diário" soma os dias estudados em todos os estudos, conta a sequência geral e aponta o estudo parado há mais tempo, com botão de retomar (`panoramaDosEstudos` em `lib/estudo/diario`, `components/estudo/DiarioGeral`), visto no navegador em /zz-estudos; lê só os diários deste aparelho, casados pelo título do estudo. Vigésima primeira leva: a Bancada de engenharia ganhou entrada no rodapé do site, com o rótulo nas 7 línguas, e um teste novo garante que todo link do rodapé tem rótulo preenchido em todas elas (`components/main/footer.rotulos.test.ts`); visto no navegador na página inicial; o menu de cima não mudou. Vigésima segunda leva: a lixeira de conversas chegou ao chat principal da Aura (`StudyCoworkChat`): apagar uma conversa guarda a cópia por 30 dias neste aparelho, e a linha "Lixeira" acima da caixa de texto traz de volta ou apaga de vez; conferido por teste de fonte e de biblioteca, não por clique (o chat pede login). Vigésima terceira leva: histórico de versões do diagrama (**305**) na conversa: quando a Aura refaz um diagrama com o mesmo título, o novo traz a linha fechada "Versão N de M: o que mudou", com o que entrou e saiu e um botão para ver a anterior (`lib/chat/diagramaVersoes`, `DiagramaMermaid`); a fila vive na página enquanto a conversa está aberta, não restaura a versão antiga nem tem miniaturas, e diagrama sem título não entra. Vigésima quarta leva: infográfico de uma resposta no chat (**310**): botão na linha de ações da resposta que baixa uma folha SVG com o título, até 4 números com a frase em que aparecem e até 5 tópicos, montada por regra só com o texto da própria resposta (`lib/chat/infograficoDaResposta`, `MensagemAcoes`); o botão só aparece quando há pelo menos 2 números com unidade ou 3 tópicos; não há escolha de estilo nem imagem gerada por modelo, e a unidade precisa estar na lista da regra. Vigésima quinta leva: licença de cada artigo (**207**): o código que o OpenAlex e o Crossref já devolvem nas buscas é guardado na obra (`Paper.license`, `lib/scholar/licenca`), sobrevive à união de duplicatas e aparece na ficha da fonte com o nome curto e o que permite (CC0, CC BY e variantes, domínio público); licença própria de editora não é interpretada e fica como "não informada"; o método e a amostra da ficha (206) seguem sem fazer, porque pedem leitura por modelo. Vigésima sexta leva: pacote do estudo (**294**): botão "Baixar tudo (ZIP)" no Resumo junta o estudo em Markdown, a página HTML, o infográfico, os cartões do Anki e a agenda de revisão, com um LEIA-ME que só cita o que entrou (`lib/estudo/pacote`, `LevarERever`); a página HTML única e as favoritas do banco de perguntas (260) já existiam e a linha do lote 5 estava desatualizada nesses dois pontos; segue sem PPTX. Vigésima sétima leva: vistoria de segurança ligada à entrada das skills (**154**): o catálogo da casa (`carregarSkillsDaCasa`) deixa de fora, com o motivo, a skill cujo SKILL.md tem instrução que bloqueia (baixar e rodar, apagar tudo, levar segredo, mandar ignorar as regras, esconder da pessoa); as regras saíram para `lib/agent/skillRegras`, sem dependência do Node; as 46 skills da casa seguem entrando; a trava olha só o SKILL.md no arranque (os outros arquivos da pasta ficam com o script de vistoria) e a trava por impressão digital não é gravada em lugar nenhum. Vigésima oitava leva: sim antes de comando que destrói, ligado ao motor (**412**): `runTool` passa a pedir aprovação quando os argumentos de qualquer ferramenta trazem um comando que apaga ou sobrescreve (campos `comando`, `command`, `cmd`, `sql`, `script`, `shell`), mesmo que a ferramenta se declare de leitura, e devolve a pergunta pronta ("Posso rodar?"); sem aprovador, não roda; o campo `query` fica de fora para não travar buscas; a parte por nome da ferramenta (apagar, pagar, enviar) segue só como regra, porque ligá-la mudaria ferramentas que hoje rodam sem pergunta. Vigésima nona leva: teto de gasto (**378**) e baixar a conversa (**352**) também no chat principal da Aura (`StudyCoworkChat`): linha fechada "Baixar a conversa e teto de gasto" acima do campo, só quando há mensagem; com o teto atingido o envio espera um sim, que vale até trocar de conversa; o teto já estava ligado no chat de pesquisa (a anotação "não ligado" do lote 7 estava atrasada); a conta segue sendo estimativa pelo tamanho do texto, não o gasto medido no servidor. Trigésima leva: ajustes do turno no chat principal da Aura (**34**, **12**, e a prévia "o que eu faria"): a linha fechada "Ajustes" (esforço, não me faça perguntas de volta, como responder, meta, ver o plano antes) agora existe acima do campo do `StudyCoworkChat`, com baixar a conversa e o teto dentro, e as preferências vão no pedido só quando diferem do padrão; o servidor já as aplicava em qualquer sala; os comandos da pessoa (/nome) seguem só no chat de pesquisa, para não colidir com os atalhos com barra do chat principal. Trigésima primeira leva: o robô da bancada de engenharia sai também em MJCF, o formato do MuJoCo (`roboEmMjcf` em `lib/cad/robo.ts`: peças aninhadas, caixa pela metade, junta fixa sem junta, limite e um motor de posição por junta que se move, inércia mínima para peça móvel sem massa, null quando a descrição é inválida), com o botão "Baixar para o MuJoCo (MJCF)" ao lado do URDF; conferido no navegador em `/zz-engenharia` (arquivo XML válido, 2 juntas, 2 motores); o arquivo não foi aberto no MuJoCo (não está instalado) e malhas (STL) no lugar das caixas seguem fora. Trigésima segunda leva: slides do estudo em PPTX (**294**): `lib/estudo/slides.ts` (`slidesDoEstudo` decide capa, o que o estudo cobre, as lições de cada fase, um slide por lição com até 5 pontos principais e "como você foi", no máximo 60 slides com aviso do que ficou de fora; `pptxBytes` escreve o arquivo com o jszip já instalado, sem pacote novo) e o botão "Baixar os slides (PPTX)" no Resumo; conferido no navegador em `/zz-estudo?exatas` e aberto no visualizador do macOS; só texto (sem imagem, animação ou notas), não entra no "Baixar tudo (ZIP)" e não foi aberto no PowerPoint, Keynote ou Google Slides (não estão instalados aqui). Trigésima terceira leva: os slides entram no "Baixar tudo (ZIP)" como `slides.pptx` (o pacote passou a aceitar arquivo que não é texto; se a montagem dos slides falhar, o pacote sai sem eles) e o LEIA-ME os cita. Seguem abertas as demais metades anotadas nos lotes 1 a 10. |
| 12 | O que depende do dono | lista no fim | espera o dono |
| 13 | Ausentes nunca tocadas | as 68 ausentes da recontagem que não dependem do dono | em andamento. Primeira leva: registro da resposta (**221**) e verbete de enciclopédia (**250**): nos Ajustes do turno dos dois chats, "O que a resposta faz" (livre, ensinar, dar o panorama, analisar, defender uma posição, verbete de enciclopédia), com a explicação de cada um; entra no contexto como uma instrução por registro (`blocoDoRegistro` em `lib/agent/preferenciasDoTurno`), só valores conhecidos passam do cliente, e "livre" deixa o turno igual ao de antes; "defender" avisa que é defesa e o verbete pede tom neutro e fonte; não há controle separado de profundidade de inferência nem preset de artigo longo com busca própria; não conferido com modelo real. Segunda leva: memória em arquivo aberto (**123**, metade): na tela Memória, em "Ver detalhes", "Baixar tudo em um arquivo (Markdown)" gera no aparelho um `.md` com todas as memórias por assunto, origem, data, estado da conferência, obra, lugar e trecho (`lib/obras/memoriaEmArquivo`); texto guardado é escapado para não virar título nem link; é cópia de leitura: editar o arquivo não muda a memória, não há importação nem reconstrução de índice; visto no navegador com os dados de exemplo (44 memórias, 33 obras), não com conta real. Terceira leva: pacotes de regras (**169**): nos Ajustes do turno dos dois chats, "Regras sempre ligadas" com seis pacotes da casa (citações em ABNT, unidades do SI, contas passo a passo, linguagem simples, código cuidadoso, sempre com fonte); o que a pessoa liga fica guardado no aparelho e entra no contexto de toda resposta (`blocoDosPacotes`), só chaves conhecidas passam do cliente; não há pacote escrito pela pessoa nem por projeto (as "instruções suas" cobrem o texto livre) e nada fica na conta; não conferido com modelo real. Quarta leva: levar os dados do aparelho (**421**, metade): na página de Privacidade, "Levar seus dados deste aparelho para outro" (fechado por padrão) baixa um JSON com o que a Zaeon guarda só no navegador (ajustes, skins, favoritos, diário, rascunhos) e traz de volta em outro aparelho, mostrando antes o que o arquivo tem e, por padrão, sem substituir o que já existe (`lib/aparelho/mala`, `components/aparelho/DadosDoAparelho`); credencial, carteira, presença e pendências ficam de fora pelo nome da chave e pelo formato do valor, na ida e na volta; nada vai para a rede; não leva o que está na conta (sessões, memória, agendas, cursos), que o recurso de referência leva; ida e volta vista no navegador. Quinta leva: modelos implícitos com controles (**325**): na Bancada de engenharia, "Peça por fórmula, para impressão 3D" com três formas (bloco de cantos arredondados com furo, anel, cubo de treliça giroide), um controle deslizante por parâmetro, prévia sombreada, tamanho, volume de material e "Baixar para impressão 3D (STL)" (`lib/cad/implicito`: função de distância, tetraedros marchantes, STL binário; `components/cad/PecaPorFormula`); os testes provam malha fechada, normais para fora e volume a menos de 3 a 4% da fórmula; combinação ruim de medidas é avisada em palavras; visto no navegador (giroide com 139 mil triângulos, anel com volume 0,7% abaixo da fórmula); são três formas da casa, a pessoa não escreve a própria fórmula; o STL não foi aberto num fatiador. Sexta leva: conferência para fabricação (**332**, metade): na Bancada, sob a chapa, "Dá para cortar?" (laser, plasma, jato de água ou fresadora: espessura máxima, furo mínimo, parede entre cortes, sobreposição, mesa, canto interno da fresa, mais comprimento de corte, perfurações, área e peso) e, sob a peça por fórmula, "Dá para imprimir?" (cabe na mesa, cabe deitada, medida fina, teto de material, de filamento e de custo pelo preço do quilo) (`lib/cad/fabricacao`, `components/cad/ConferirFabricacao`); os limites são valores de referência ditos como tais; não fatia, não estima tempo e não pede orçamento a serviço de fabricação (pediria rede e conta); visto no navegador. Sétima leva: análise de resultados (**244**, metade): na Bancada, "Análise de resultados de experimento": a pessoa cola a tabela (cada coluna um grupo, ou rótulo mais medida) e vê a descrição por grupo, o gráfico de médias com intervalo de 95% e os pontos, as comparações (Welch, p ajustado por Holm, tamanho do efeito) em frases, os avisos (amostra pequena, células ignoradas, medidas pareadas) e baixa o relatório em Markdown e o gráfico em SVG (`lib/docs/analiseDeResultados`, sobre as contas de `lib/agent/ciencia`; `components/ciencia/AnaliseDeResultados`); é uma análise só, feita por conta e não por vários agentes; não há teste pareado, ANOVA nem não paramétrico; visto no navegador com a tabela de exemplo. Oitava leva: conferência de LaTeX e BibTeX (**97**, metade): na Bancada, fechada por padrão, a pessoa cola o texto e a bibliografia e vê, com a linha, chave sem par, `\begin` sem `\end`, fórmula que não fecha, rótulo repetido, referência a rótulo que não existe, citação sem entrada, chave de bibliografia repetida, campo obrigatório faltando e ano mal escrito (`lib/docs/conferirLatex`, `components/docs/ConferirLatex`); não compila, não salta do PDF para a linha, não tem busca e troca nem projeto de vários arquivos (o compilador segue no lote 12, com o dono); vista no navegador numa segunda tentativa (a primeira parou por falta de disco): começa fechada e listou os 7 achados do texto de prova com a linha. Nona leva: a memória como wiki (**121**, metade): na tela Memória, sob "Ver detalhes", "Baixar como wiki (zip)" entrega um índice, uma página por assunto e uma por obra em Markdown, com links relativos entre memória e obra e "Ver também" entre assuntos que dividem obra ou têm memórias vizinhas (`lib/obras/memoriaEmWiki`, botão em `components/obras/Memoria`); a organização vem do grafo, por conta, e não de um agente que escreve e mantém as páginas; é cópia para leitura, fora do app; visto no navegador (zip com 13 páginas no exemplo). Décima leva: varredura de segurança da configuração de um agente (**411**, metade): na Bancada, fechada por padrão, a pessoa cola as instruções, os ajustes e os servidores MCP e recebe nota de A a F, "passa ou não passa" e os achados com parte, linha e o que fazer: segredo escrito (sempre mascarado), permissão que libera qualquer comando, modo que pula perguntas, gancho com rede, baixa-e-executa, servidor sem versão fixa ou em http, contêiner com acesso total, texto invisível e frases que mandam agir sem confirmação; relatório em Markdown (`lib/agent/varreduraDeConfig`, `components/agente/VarreduraDeConfig`); é triagem por padrões, sem a trava no CI nem a leitura direta dos arquivos do repositório que a referência tem; visto no navegador. Décima primeira leva: validação de método analítico (**192**, metade): na Bancada, fechada por padrão, a curva de calibração e as repetições viram reta, r², limites de detecção e de quantificação (3,3·s/S e 10·s/S), desvio padrão relativo e recuperação, com "atende ou não atende" frente a valores de referência ditos como tais, avisos e relatório em Markdown (`lib/docs/validacaoDeMetodo`, `components/ciencia/ValidacaoDeMetodo`); não cobre seletividade, robustez nem precisão intermediária, nem a preparação de evidências para auditoria ISO que a referência tem; visto no navegador com os dados de exemplo. Décima segunda leva: memória do projeto a partir do git (**129**, metade): na Bancada, fechada por padrão, a pessoa roda um `git log` dado na tela, cola a saída e recebe em Markdown como os commits são escritos (formato, tipos, escopos, idioma), onde o trabalho se concentra, os arquivos que mais mudam, os que mudam juntos (sem contar o arquivo que muda em todo commit) e o foco das duas últimas semanas, sem nomes de pessoas, para colar no CLAUDE.md ou AGENTS.md (`lib/agent/memoriaDoProjeto`, `components/agente/MemoriaDoProjeto`); a pessoa é quem cola e quem leva o texto: não lê o repositório sozinha, não usa sessões passadas e não injeta no começo da conversa, como a referência; conferido com o histórico real deste repositório (400 commits) e visto no navegador com um histórico de prova. Décima terceira leva, nos Ajustes do chat: estilo da aula (**284**, feito): com o registro "Ensinar", a pessoa escolhe aula expositiva, oficina, diálogo com perguntas ou prática de ofício, cada um com instrução própria que entra logo depois da de ensinar (`Aula`, `blocoDoRegistro(r, aula)` em `lib/agent/preferenciasDoTurno`, seletor `data-aula` em `components/chat/AjustesDoTurno`); e prever antes de concluir (**230**, metade): regra sempre ligada que pede a previsão antes de cada ação, a lista dos caminhos não tentados e a tentativa de derrubar a própria conclusão (pacote `prever`); é instrução ao modelo, não uma trava do motor que barre a conclusão, como na referência; conferido por testes (o chat pede login, não foi visto no navegador). Décima quarta leva: trazer de outro agente (**145**, metade): nos Ajustes do chat, fechado por padrão, a pessoa cola instruções personalizadas, um CLAUDE.md ou AGENTS.md, regras do editor ou memórias exportadas (texto ou JSON) e vê o plano antes de aplicar: o que entra em "Suas instruções", quais regras sempre ligadas correspondem, se marca "sem perguntas", e o que fica de fora com o motivo (do projeto ou da ferramenta, bloco de código, tenta mudar regras do sistema, repetida, não coube); linha com cara de chave nunca é trazida nem mostrada; aplicar soma ao que a pessoa já tem (`lib/agent/migrarDeOutroAgente`, `components/chat/TrazerDeOutroAgente`); traz só o jeito de responder: não importa memórias para a memória da conta, nem habilidades, nem lê a pasta do outro app, como a referência; conferido por testes (o chat pede login, não foi visto no navegador). Décima quinta leva: histórico dos ajustes com desfazer (**125**, metade): cada mudança nos ajustes do chat vira uma versão com o antes e o depois, dita em frases; mudanças seguidas no mesmo campo em menos de um minuto contam como uma; guarda as últimas 30; em Privacidade, "Seus dados neste aparelho", a lista fechada por padrão tem "Voltar a como estava antes" e "Apagar o histórico" (`lib/aparelho/historicoDeAjustes`, `components/aparelho/HistoricoDeAjustes`, gravação em `usePreferenciasDoTurno`); cobre só os ajustes do chat e só neste aparelho (o histórico viaja no arquivo de dados do aparelho): não versiona memória, conhecimento nem habilidades, e não sincroniza sozinho entre aparelhos, como a referência; visto no navegador em /privacidade com duas mudanças de prova. Décima sexta leva: caderno da pesquisa (**146**, metade): na Bancada, fechado por padrão, notas de uma linha marcadas pelo tipo (Pergunta, Leitura, Decisão, Experimento, Achado, Revisão; aceita os rótulos em inglês) ganham código (P1, E2…), ligam-se pelas citações desses códigos nos dois sentidos e saem em Markdown e em JSON; a conferência lista o que ficou solto: achado sem evidência, pergunta sem resposta, experimento sem resultado, decisão sem motivo, código que não existe (`lib/docs/cadernoDaPesquisa`, `components/ciencia/CadernoDaPesquisa`); é a pessoa que escreve e marca as notas: uma rodada do agente não arquiva sozinha o que decidiu e achou, como na referência; visto no navegador com as notas de exemplo. Décima sétima leva: editor de habilidade que valida (**152**, metade): na Bancada, fechado por padrão, cinco campos (nome, o que faz, quando usar, passos, cuidados) viram um SKILL.md com o nome no formato aceito e a descrição em bloco; o resultado é conferido pelo leitor da casa em modo estrito e pela vistoria de segurança que já existiam (`lib/agent/skills`, `lib/agent/skillRegras`), com os erros em palavras simples e conselhos de escrita; o download só libera quando está pronta; também confere um SKILL.md colado (`lib/agent/editorDeSkill`, `components/agente/EditorDeHabilidade`); não cria a habilidade conversando com o agente nem a instala: a pessoa leva o arquivo para a pasta; visto no navegador com um caso bom e um barrado. Décima oitava leva: mapa do código (**341**, metade): na Bancada, fechado por padrão, a saída de `git ls-files` vira o mapa das pastas e subpastas com contagem de arquivos e de testes, as linguagens e as pastas de código sem nenhum teste, em Markdown para a documentação (`lib/agent/mapaDoCodigo`, `components/agente/MapaDoCodigo`); só olha nomes de arquivo: não remove código morto nem atualiza a documentação sozinho, como os agentes da referência; conferido com a lista real deste repositório (5885 arquivos) e visto no navegador com uma lista de prova. Na mesma leva a Bancada passou a ter quatro grupos com título (Engenharia, Ciência, Documentos, Agentes e código), porque chegou a catorze ferramentas (`components/cad/PaginaDaBancada`, com teste da página). Décima nona leva: triagem de issues (**339**, metade): na Bancada, fechada por padrão, o JSON de `gh issue list` ou uma issue por linha vira tipo (defeito, pedido, pergunta, documentação), prioridade com o motivo, o que falta em cada uma (passos, esperado, versão) e as prováveis duplicadas agrupadas na mais antiga, com relatório em Markdown (`lib/agent/triagemDeIssues`, `components/agente/TriagemDeIssues`); é leitura de palavras: não confere a issue contra o código, não responde nem etiqueta nada no repositório, como faz o agente da referência; visto no navegador com quatro issues de prova. Vigésima leva: pacote da pesquisa (**231**, metade): o Caderno da pesquisa ganhou "Baixar o pacote (ZIP)", uma pasta para outra pessoa ou outro agente ler: uma página por achado com a evidência e a pergunta ligadas, uma por experimento com o que saiu dele, perguntas, leituras, decisões e revisões, a trilha na ordem escrita, o início com o que ficou solto e um `pacote.json` com notas e ligações; as páginas se ligam por links relativos, e um teste confere que todo link aponta para arquivo que existe (`lib/docs/pacoteDaPesquisa`); só empacota o que a pessoa escreveu no caderno: não compila um artigo nem um repositório, não inclui código e não julga se a evidência basta; visto no navegador (ZIP montado). Vigésima primeira leva: perguntar ao caderno (**236**, metade): dentro do Caderno da pesquisa, fechado até abrir, três perguntas respondidas só pelas ligações escritas: o que fazer agora (um passo por nota solta, primeiro o que mais notas dependem), por que uma nota (a cadeia de apoio até o fim, com a distância) e o que cai se ela cair (quem depende e quais achados ficam sem evidência de pé) (`lib/docs/perguntarAoCaderno`); sem modelo: não responde pergunta livre em texto nem raciocina sobre o conteúdo, como a referência; visto no navegador com as notas de exemplo. Vigésima segunda leva: seleção de repositórios e conjuntos de dados (**201**, metade): na Bancada (Ciência), fechada por padrão, o assunto vira o comando `gh search repos` para a pessoa rodar; a saída colada é ordenada por quatro notas que somam 100 (manutenção pelo último envio, uso pelas estrelas em escala de log, completude por descrição, licença, página e issues, relevância pelos termos do assunto) e o que está arquivado, desativado, é cópia ou parado há mais de quatro anos sai com o motivo; opção de exigir licença; relatório em tabela (`lib/scholar/selecaoDeRepositorios`, `components/ciencia/SelecaoDeRepositorios`); não busca sozinha, não usa citações acadêmicas, não abre nem roda o repositório, como a referência; visto no navegador com três resultados de prova. Vigésima terceira leva: conferência de código de experimento (**238**, metade): na Bancada (Ciência), fechada por padrão, o código colado é lido linha a linha e a tela barra métrica escrita à mão, resultado impresso como texto fixo e ajuste em cima dos dados de teste, e pede atenção para lista de resultados digitada, sorteio sem semente, erro engolido e treino sem teste separado; valor inicial que é recalculado ou acumulado não conta (`lib/scholar/conferirExperimento`, `components/ciencia/ConferirExperimento`); é só a validação: não gera o código do experimento a partir de um plano, como a referência, não roda nada e pode errar para os dois lados; conferida nos 128 arquivos Python do repositório (um falso alarme achado e corrigido) e vista no navegador. Vigésima quarta leva: próximo passo do experimento (**243**, metade): na Bancada (Ciência), fechado por padrão, a pessoa lista o resultado de cada tentativa (a primeira é a base; desvio opcional), diz se maior ou menor é melhor e, se quiser, a meta; a tela decide seguir, refinar, mudar de rumo ou ramificar e comparar, mostrando a regra e os números que levaram à decisão, e estima as tentativas até a meta; sem desvio usa 1% da base como ruído e avisa (`lib/scholar/proximoPasso`, `components/ciencia/ProximoPasso`); são regras fixas sobre números digitados: não analisa o experimento, não abre ramos sozinha nem compara e junta hipóteses, como a referência; visto no navegador (platô, empate e sem desvio). Seguem abertas as demais ausentes. |

### Lote 0. Memória, Biblioteca, leitor e formas de estudar (feito)

O que existe em dev: a obra como registro próprio; memória ligada à obra com trecho e página; grafo por pessoa com cada memória como neurônio; estado por cor; Biblioteca com estantes no servidor; leitor com capa que abre, três skins, tamanho de letra e barra de progresso; Memória em tela própria com filtro por origem; esquecer e desligar memória; ouvir com a voz da casa, podcast e vídeo por obra e por capítulo.

Sobras deste lote, que entram no lote 1 ou 4:

- Corrigir o texto de uma memória (hoje dá para esquecer e desligar, não editar).
- Ler EPUB e HTML dentro do leitor (hoje PDF e trechos).
- Acender o trecho dentro do PDF (hoje só pula para a página).
- Replay da lembrança (16 da parte 1) e saúde do grafo (17).

Não conferido com conta de verdade: PDF no leitor, voz lendo, geração de podcast e de vídeo.

### Lote 1. Memória que se cuida sozinha

| Linha | Eles têm | Nós hoje | O que entra |
|---|---|---|---|
| 109 | Bancada: listar, inspecionar, editar | Listar, esquecer, desligar | Editar o texto, com a versão antiga guardada como superada |
| 110, 147 | Destilação ao fim da sessão, resumo que a pessoa abre | Nada automático | Passo de destilação: junta memórias soltas da sessão em crenças; resumo da sessão editável |
| 112 | Observações com contagem de provas | Apoio por obra, sem contagem | Cada crença mostra quantas obras e quantos trechos a sustentam |
| 114 | Entidades, relações e tempo extraídos | Arestas por palavras em comum | Extração por modelo, com tipo de relação (causa, corrige, contradiz) |
| 116 | Reflexão | Não temos | Operação "refletir": o agente relê as memórias de um tema e propõe o que juntar, o que está em conflito |
| 126 | Varredura de segredos e dados pessoais ao gravar | Parcial | Filtro puro (chaves, e-mail, telefone, CPF) antes de gravar; o que cair fica de fora e é avisado |
| 127 | Memória lembrada marcada como dado | Dúvida | Moldura fixa no prompt: memória é dado, nunca ordem; teste de injeção |
| 132 | Lições de falhas que perdem peso | Não temos | Lição com peso que cai com o tempo e sobe quando volta a servir |
| 133 | Estados, duplicatas, saúde | Parcial | Painel de saúde: soltas, duplicadas, sem fonte, fonte retratada |
| 107, 108 | Camada diária e resumo central | Parcial | Resumo do dia e resumo central por pessoa |
| 111, 113 | Guardar por conta própria; modelos mentais | Não temos | Regra de quando guardar; página "o que sei sobre você" que a pessoa corrige |

Conferência: testes das funções puras (filtro, peso, saúde, junção); tela de Memória com dados de exemplo. Gravação real fica não conferida.

### Lote 2. Pesquisa com rigor à mostra

| Linha | Eles têm | Nós hoje | O que entra |
|---|---|---|---|
| 208 | Nota do periódico e alerta de predatório | Não temos | Sinais calculados dos metadados que já buscamos (editora, ISSN, DOAJ quando vier), com o aviso "não conferido" quando faltar dado |
| 209 | Retratação: sinalizar, baixar peso, reconferir | Parcial | Sinal de retratação na obra e na memória; peso zero na resposta; reconferência antes de entregar |
| 214 | Auditoria de independência das fontes | Não temos | Fontes que são a mesma origem (mesmo DOI, mesmo grupo, uma citando a outra) contam como uma |
| 223 | Matriz de cobertura | Não temos | Tabela pergunta × fonte: o que cada fonte responde e o que ficou sem resposta |
| 202 | Triagem por critérios com aprovação humana | Não temos | Critérios de inclusão e exclusão, decisão por artigo, a pessoa aprova a lista |
| 213 | Ranking de contradições | Parcial | Lista de pares de afirmações em conflito, com as obras de cada lado |
| 217 | Índice de afirmações com provas | Parcial | Busca nas afirmações conferidas pelo Conselho |
| 206, 207 | Ficha por artigo; citações e licença | Parcial | Ficha com método, amostra, achado, limite; contagem de citações e licença à mostra |
| 228, 229 | Árvore de pesquisa com becos; registro de decisões | Não temos | Cada busca vira um nó (seguiu, descartou, por quê) |
| 233, 234 | Origem de cada arquivo; manifesto de reprodutibilidade | Não temos | Arquivo de manifesto junto de cada relatório: fontes, modelos, datas, passos |

### Lote 3. Núcleo do agente

| Linha | Eles têm | Nós hoje | O que entra |
|---|---|---|---|
| 1 | Lista de tarefas que o agente mantém e a pessoa vê | Fase de plano interna | Lista visível no chat, atualizada a cada passo |
| 12 | Meta com conferência no fim | Não temos | A pessoa confirma as conferências; falha volta para outra tentativa |
| 14 | Orçamento e detector de laço | Parcial | Teto de tempo e de passos; para quando repete o mesmo passo |
| 16 | Pedido original relido após resumir | Não temos | O texto da pessoa guardado inteiro e reposto em cada passo |
| 17 | Saída grande em disco, com alça | Não temos | Resultado grande vira arquivo com resumo e alça de busca |
| 18 | Uso do contexto à mostra | Não temos | Medidor no chat |
| 3 | Prévia do fluxo sem rodar | Não temos | "O que eu faria": passos em ordem, sem executar |
| 20 | Ganchos em ferramenta, parada e resumo | Não temos | Pontos de gancho internos, com dois ganchos de fábrica (conferir antes de parar; registrar ferramenta) |
| 31 | Pausa quando a confiança é baixa | Não temos | Limiar por etapa; abaixo dele, pergunta |
| 34, 38 | Pergunta ao usuário; esforço de raciocínio | Parcial | Chave de desligar a pergunta; seletor de esforço |

### Lote 4. Documentos e formatos

| Linha | O que entra | Observação |
|---|---|---|
| 100 | Exportar conversa e relatório em Markdown | Sem dependência |
| 99, 96 | Markdown para LaTeX; escrever LaTeX | Compilar em PDF precisa de um programa de LaTeX no servidor: lote 12 |
| 80 | Ler EPUB no leitor | Leitor próprio do pacote EPUB, sem biblioteca nova; MOBI e AZW3 ficam de fora (formato fechado) |
| 78, 104 | Entrada e análise de CSV e HTML | XLSX e PPTX dependem de pacote: confere-se o que já está instalado antes de pedir |
| 316 | Legendas SRT e VTT do vídeo da obra | Sai dos tempos das frases que o vídeo já guarda |

### Lote 5. Aprendizado

| Linha | Eles têm | O que entra |
|---|---|---|
| 254 | Diagnóstico antes de ensinar | Três perguntas com grau de certeza antes do estudo; o estudo ajusta o ponto de partida |
| 257 | Prever, explicar, conferir | Passo de previsão antes de cada visualização |
| 263 | Repetição espaçada, Anki, calendário | Agenda de revisão por cartão; exportar para Anki (texto) e calendário (ICS) |
| 260 | Banco de questões entre lições | Questões guardadas por tema, reutilizadas em revisão |
| 261 | Correção de resposta aberta por IA | Correção com rubrica e a frase da fonte |
| 264 | Diário de estudo e próximo passo | Diário automático e sugestão |
| 284 | Estilos de aula trocáveis | Direto, socrático, por exemplo, por projeto |
| 292 | Avaliar se a aula ensinou | Teste depois da lição comparado com o diagnóstico |
| 294 | Exportar curso | HTML único com tudo dentro |

### Lote 6. Visualização

Histórico de versões do diagrama (305), editar só o selecionado (304), infográfico (310), pôster científico (318), painel de dados gerado pelo agente (319), figura de publicação com barras de erro e intervalo de confiança (311), mapa do processo de pesquisa (320).

### Lote 7. Automação e operação

Tarefas agendadas do usuário (366), assinaturas de tema com resumo (367), webhooks de saída com assinatura (371), comando de diagnóstico (376), orçamento por execução e por usuário (378), estimativa de custo antes de rodar (379), lixeira no servidor (385).

### Lote 8. Plataforma e colaboração

A Zaeon como servidor MCP (159), link de leitura da conversa com validade (352), chat embutível (354), modo JSON sem tela (392), API pública com chaves (393), confirmação antes de ação destrutiva (412), mapa de atalhos e temas (416), prompts visíveis (417).

### Lote 9. Skills

Criar skill conversando (152), skill proposta pelo agente para aprovação (153), porteiro de segurança ao importar (154), contrato de teste para as 37 skills que não têm (155), skill por usuário com partilha (156), comandos de barra (168). Domínios ausentes (173, 175–177, 179, 180, 185–187): entram como skill com instrução e, onde der sem pacote novo, com uma ferramenta que roda.

### Lote 10. Engenharia

Perfil de corte 2D em DXF (323), mecanismo animado (324), esforço em viga e treliça por cálculo direto (329; elementos finitos de verdade pedem programa de fora), desenho técnico cotado (330), descrição de robô em URDF (333), código de infraestrutura para diagrama (335), fluxo guiado por testes com evidência (337).

### Lote 11. Metades restantes

Depois dos lotes 1 a 10, este lote percorre as linhas ainda "metade" de cada área, na ordem da lista de lacunas, e fecha o que não dependa do dono.

### Lote 12. O que depende do dono

| Item | O que é preciso |
|---|---|
| Vídeo das obras em produção | Ligar `VIDEO_DOC` e `NEXT_PUBLIC_VIDEO_DOC` nas variáveis do repositório |
| Voz em produção | Confirmar que o motor de voz está de pé no servidor |
| Vozes por agente (66) | Escolher e baixar vozes; clonagem pede GPU |
| Compilar LaTeX (96) | Instalar um programa de LaTeX no servidor |
| OCR (79) | Ligar o OCR do leitor de PDF (mais memória no servidor) |
| Sandbox de código, navegador que clica (51, 53–57) | Imagem e serviço novos no servidor |
| GPU, vídeo por modelo, render (60–64, 331) | Gasto com GPU |
| XLSX, PPTX, Word com revisão (86–93) | Pacotes novos |
| Telegram, Discord, Slack, e-mail (355, 356) | Contas e chaves |
| Integrações por OAuth (71, 138, 200) | Cadastro de aplicativo em cada serviço |
| Mac e Linux (389), SDKs (394) | Certificado e contas de publicação |
| Backup agendado (386) | Onde guardar e quanto reter |
| Banco cifrado por usuário (404) | Decisão de arquitetura e migração de dados |
| Índice vetorial da memória | Recriar no Atlas e reembutir |

---

## Recontagem depois do merge (31/12/2026)

Feita depois de os lotes 1 a 11 (33 levas) entrarem na main pelo PR #1041. A base é a classificação de `docs/lacunas-apoio/cruzamento-a.md` e `cruzamento-b.md`; o estado novo de cada item foi dado lendo as notas dos lotes neste arquivo, com um critério estreito: **inteiro** só quando o recurso do catálogo está entregue como descrito e ligado a uma tela ou ao motor; o resto fica **metade**, mesmo que tenha melhorado.

| | Antes | Agora |
|---|---|---|
| Inteiros | 72 | 111 |
| Pela metade | 210 | 213 |
| Ausentes | 139 | 97 |
| Cobertura (inteiro 1, metade 0,5) | 42% | 52% |

Das 349 lacunas da lista, 78 foram tocadas:

- 21 saíram de ausente para inteiro e 18 de metade para inteiro: 1, 3, 12, 16, 18, 20, 34, 99, 100, 104, 109, 110, 111, 112, 113, 126, 127, 133, 168, 171, 172, 184, 209, 214, 217, 223, 228, 229, 234, 254, 263, 264, 292, 294, 311, 319, 320, 333, 376.
- 21 saíram de ausente para metade e 18 eram metade e seguem metade, melhores: 17, 31, 38, 78, 80, 96, 107, 108, 114, 116, 132, 147, 154, 155, 202, 207, 208, 213, 233, 260, 305, 310, 316, 318, 323, 324, 329, 330, 335, 337, 352, 366, 371, 378, 379, 385, 412, 416, 417.

O que não foi tocado:

- 50 esperam o dono (lote 12 e os domínios científicos que pedem download).
- 222 nunca foram tocadas, das quais 68 ausentes e 154 pela metade. É o maior pedaço que falta.

| Área | Recursos | Antes (inteiro / metade / falta) | Cobertura antes | Agora (inteiro / metade / falta) | Cobertura agora | Esperam o dono | Nunca tocadas |
|---|---|---|---|---|---|---|---|
| Núcleo do agente | 42 | 9 / 22 / 11 | 48% | 16 / 22 / 4 | 64% | 0 | 23 |
| Ferramentas e execução | 35 | 4 / 15 / 16 | 33% | 4 / 15 / 16 | 33% | 13 | 18 |
| Documentos e formatos | 29 | 2 / 15 / 12 | 33% | 5 / 16 / 8 | 45% | 9 | 13 |
| Memória e conhecimento | 43 | 5 / 22 / 16 | 37% | 13 / 20 / 10 | 53% | 1 | 23 |
| Skills, plugins e MCP | 46 | 5 / 24 / 17 | 37% | 9 / 20 / 17 | 41% | 16 | 19 |
| Fluxo de pesquisa | 58 | 13 / 23 / 22 | 42% | 20 / 24 / 14 | 55% | 1 | 32 |
| Aprendizado e ensino | 45 | 12 / 26 / 7 | 56% | 17 / 24 / 4 | 64% | 0 | 27 |
| Visualização e mídia | 23 | 6 / 10 / 7 | 48% | 9 / 11 / 3 | 63% | 0 | 10 |
| Engenharia | 25 | 2 / 12 / 11 | 32% | 3 / 18 / 4 | 48% | 1 | 15 |
| Colaboração e canais | 19 | 5 / 11 / 3 | 55% | 5 / 11 / 3 | 55% | 3 | 10 |
| Automação e operação | 23 | 3 / 13 / 7 | 41% | 4 / 14 / 5 | 48% | 1 | 13 |
| Plataforma, segurança e implantação | 33 | 6 / 17 / 10 | 44% | 6 / 18 / 9 | 45% | 5 | 19 |
| **Total** | 421 | 72 / 210 / 139 | 42% | 111 / 213 / 97 | 52% | 50 | 222 |

Leitura:

- As áreas que mais subiram são as dos lotes 1, 2, 3 e 5: núcleo do agente, memória, pesquisa e aprendizado.
- **Ferramentas e execução** e **Colaboração e canais** não saíram do lugar: quase tudo ali pede serviço novo no servidor (sandbox de código, navegador que clica) ou contas e chaves (canais).
- **Plataforma** subiu um ponto: as peças feitas ficaram todas pela metade, porque dependem de gravação no banco.

Limites desta recontagem:

- É uma leitura das notas, não uma nova varredura do código item a item.
- O lote 0 (memória ligada a obras, Biblioteca, leitor, ouvir, podcast e vídeo) não foi reclassificado, porque as notas dele não citam os números do catálogo; a área de memória pode estar contada para menos.
- Quase nada do que mudou no chat foi conferido com conta real.

## Andamento

| Data | O que fechou |
|---|---|
| 31/12/2026 | Lote 0. Plano escrito. |
| 31/12/2026 | Obra em capítulos (ouvir, podcast e vídeo por capítulo ou da obra inteira). |
| 31/12/2026 | Lote 1, primeira parte: corrigir memória (109), filtro de segredos e dados pessoais na gravação (126), saúde da memória na tela (133). Gravação real não conferida. |
| 31/12/2026 | Lote 1, segunda parte: lembrança entra no prompt como dado (127), contagem de provas por memória (112), destilação com aprovação da pessoa (110). Na tela só o estado "nada para juntar" foi visto; as propostas estão cobertas por teste. |
| 31/12/2026 | Lotes 1 a 11 (33 levas) fundidos na main pelo PR #1041 e no ar. Recontagem: 111 inteiros, 213 pela metade, 97 ausentes. |
