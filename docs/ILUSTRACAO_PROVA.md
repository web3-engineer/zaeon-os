# Ilustração viva: prova técnica (Etapa 0)

30/12/2026. Plano: `docs/superpowers/plans/2026-12-30-ilustracao-viva.md`. Material da prova: `docs/ilustracao-prova/`.

## Resultado

**Dá para seguir para a Etapa 1.** A skill monta desenhos sem rede, os desenhos abrem dentro do isolamento que a Sala de Estudos já usa, obedecem a comandos de fora, e um assunto novo (o rim, em português) foi escrito em quatro camadas que só crescem. A troca de uma camada pela seguinte acontece sem a tela piscar.

Seis coisas saíram diferentes do que o plano supunha e mudam as Etapas 1 e 2. Estão em "O que muda no plano".

O que **não** foi medido: o custo pelo gateway (a chave da Anthropic só carrega no servidor quando o #1028 for implantado), o desempenho em celular fraco, e a correção anatômica por um profissional.

## O que foi testado

Skill `boraiks/illustrate` no commit `6f4b1f7` (29/12/2026), cópia em `~/Documents/Projects.nosync/illustrate`. Nada foi escrito dentro dela.

### 1. Auditoria dos scripts

Lidos os 40 arquivos de `scripts/`. Só biblioteca padrão do Python.

| O que procurei | Onde aparece |
|---|---|
| Executar texto como código (`eval`, `exec`, `pickle`, `ctypes`, importação dinâmica) | Em nenhum lugar |
| Rede | Só `quotes.py` (abre as páginas das fontes) |
| Abrir outros programas | `look.py` (abre o Chrome para tirar foto) e uma linha de `start.py` |
| Escrita em disco | `build.py` grava o HTML pedido; `start.py` grava o ponto de partida e dois guias |

Com `--unopened`, `build.py` não usa rede nem abre programa. O título e os textos entram no HTML escapados.

### 2. Montagem sem rede

O plano falava em contêiner. Usei o isolamento do próprio macOS (`sandbox-exec`, perfil em `docs/ilustracao-prova/sem-rede.sb`), porque o Docker deste Mac não tem imagem com Python e baixar uma seria um download a mais. Antes de rodar a skill, provei o perfil: rede bloqueada, outro programa bloqueado, escrita fora da pasta de trabalho bloqueada.

Os 12 exemplos montaram, todos sem erro e sem aviso:

| Exemplo | Tempo | Memória (pico) | Página |
|---|---|---|---|
| blender | 3,0 s | 223 MB | 1,6 MB |
| ducted-fan | 4,9 s | 215 MB | 1,6 MB |
| electric-drill | 9,5 s | 273 MB | 1,7 MB |
| eye | 13,6 s | 331 MB | 1,7 MB |
| hair-dryer | 3,2 s | 193 MB | 1,6 MB |
| heart | 55,1 s | 189 MB | 1,8 MB |
| jet-engine | 4,8 s | 321 MB | 1,6 MB |
| kettle | 3,5 s | 213 MB | 1,6 MB |
| petrol-engine | 12,5 s | 288 MB | 1,7 MB |
| submarine | 4,5 s | 232 MB | 1,7 MB |
| vacuum-cleaner | 5,3 s | 270 MB | 1,7 MB |
| water-pump | 5,4 s | 343 MB | 1,7 MB |

Um processador só, sem placa de vídeo. O coração é o caso lento (55 s); o resto fica abaixo de 15 s.

### 3. Abrir em iframe isolado

Servidor de teste (`docs/ilustracao-prova/prova-servidor.mjs`) que entrega cada página com a mesma política de `lib/estudo/csp.ts` (`CSP_HTML`), dentro de um iframe `sandbox="allow-scripts"`.

Os 12 exemplos e as 4 camadas do rim desenharam. A política não bloqueou nada: nenhuma mensagem no console. Com a janela visível, cada desenho ficou pronto entre 0,3 e 1,2 s depois de pedido (servidor local).

### 4. A ponte de comandos

Trinta e poucas linhas injetadas na página, que só obedecem à janela que a enquadra. Provado no coração e no rim:

| Comando | Funcionou |
|---|---|
| Fechar o desenho | sim |
| Abrir o corte (todo ou pela metade) | sim |
| Ir a um passo | sim |
| Destacar uma peça (o resto esmaece) | sim |
| Esconder e devolver os nomes | sim |
| Ler a vista e aplicá-la em outra página | sim |
| Comando vindo de outra janela | ignorado, como deve |

**Troca de camada:** a camada 1 do rim carregou escondida por cima da camada 0, avisou que estava pronta em 0,3 s, e a troca levou a mesma vista (−9°, 10°) e o mesmo estado (corte aberto, passo 2). Imagens: `docs/ilustracao-prova/rim-camada-0.jpg` e `rim-camada-3.jpg`.

### 5. Um assunto novo em quatro camadas

O rim, em português, a partir do ponto de partida `solid-organ` da skill. Arquivos em `docs/ilustracao-prova/rim-c0.json` a `rim-c3.json`; `gera.py` é o que os escreveu.

| Camada | O que tem | Rodadas até montar | Montagem | Dados do desenho |
|---|---|---|---|---|
| C0 arte inicial | 4 peças, 4 passos, corte, pirâmides, pelve, ureter, artéria | 3 | 3,6 s | 29 KB |
| C1 por dentro | + veia, ramos entre as pirâmides, glomérulos; 5 passos | 2 | 10,6 s | 111 KB |
| C2 funcionando | + túbulos, um filtro ampliado, gotejamento; 6 passos | 2 | 8,4 s | 147 KB |
| C3 completa | + 2 caixas laterais e 1 fato, com fonte | 2 | 7,6 s | 148 KB |

- Cada camada mantém todas as peças, formas e fluxos da anterior (conferido por script).
- **Do guia aberto até a C3 montada: 8 minutos** (476 s de relógio), 9 rodadas no total.
- A skill conferiu a proporção contra medidas publicadas: largura pelo comprimento 0,47, dentro da faixa 0,39 a 0,62.
- As 4 frases citadas na C3 foram conferidas à mão contra o texto das páginas (NIDDK e National Kidney Foundation): as quatro estão lá, palavra por palavra.
- Os erros da skill vêm com o conserto ("esconda tal peça nesta lupa: testei, assim lê"). Foi isso que manteve as rodadas em 2 ou 3.

**Ressalvas desta medida.** Quem escreveu fui eu nesta sessão (Claude Fable 5.2), não o Claude pelo gateway. O rim é o caso favorável: o ponto de partida `solid-organ` é quase um rim e a tabela de medidas da skill já o tem. Uma máquina sem ponto de partida parecido deve custar mais; o autor da skill fala em 10 a 25 minutos por página. Olhei o desenho no navegador em três momentos, não a cada rodada.

**Custo estimado, não medido.** Os guias somam uns 25 mil tokens de entrada; as quatro camadas, uns 20 mil de saída, mais o raciocínio. Pela tabela de preços, isso dá na ordem de US$ 1,5 a 2,5 por assunto no Opus 5.6 e metade no Sonnet 5.6. Cada assunto é desenhado uma vez e serve a todos os estudos. O número de verdade sai na Etapa 2, com o gateway.

## O que muda no plano

1. **A página não avisa quando terminou de desenhar.** O aviso `drawn` existe, mas só é enviado no modo de foto (`#at`), que congela a animação. A ponte passa a conferir por fora: depois de cada quadro inteiro, lê 15 linhas finas da tela e conta a tinta, com o mesmo limite da página (0,4%). Provado nos 16 desenhos. Fica em `lib/ilustracao/ponte.ts`.

2. **A camada escondida tem de carregar dentro do palco, com opacidade zero.** Fora da tela, ou com a aba em segundo plano, o navegador para de dar quadros ao iframe e a camada nunca fica pronta. Consequência: a troca só acontece com a Sala aberta e visível, o que é o caso de uso.

3. **O passo não pode ser um número.** Na C1 entrou um passo novo antes do último, e o "passo 4" mudou de sentido. O estado do desenho deve apontar a **peça** (`foco: "rind"`), e a ponte acha, na camada carregada, o passo cuja zona começa por essa peça (uma peça pode aparecer em mais de um passo). Em `lib/ilustracao/tipos.ts`, `passo?: number` vira `foco?: string`.

4. **A vista é contada a partir da vista de abertura.** `setView` soma ao ângulo inicial; `view` devolve o ângulo absoluto. A ponte guarda a vista de abertura e converte.

5. **O enquadramento muda um pouco entre camadas.** A C0 saiu 40 px à esquerda, as outras 19 px: na troca o desenho dá um pequeno passo para o lado. A skill aceita um `view` fixo. Na Etapa 2, `camadas.ts` copia o enquadramento resolvido da camada mais rica para as anteriores, e `continua()` passa a comparar isso também. Ainda não testado.

6. **A página é uma folha deitada de 1280 × 800.** Num palco estreito ela encolhe (escala 0,43 num palco de 556 px) e o desenho fica pequeno. Duas coisas resolvem, ambas provadas: esconder por CSS tudo que não é o desenho (título, textos, caixas, controles) e ampliar a folha dentro do palco (170 a 230%). O CSS depende dos nomes dos elementos da página, então a cópia da skill tem de ficar travada numa versão.

Mais três pontos que não mudam o desenho do plano, mas entram nele:

- **Peso.** Cada página tem 1,6 a 1,8 MB (cerca de 500 KB comprimida), e 1.606 KB disso é o motor, igual em todas. Os dados de uma camada são 29 a 190 KB (5 a 42 KB comprimidos). Separar o motor num arquivo próprio exigiria abrir uma exceção na política do iframe; decidir na Etapa 1. Sem separar: cache permanente por camada e carregar a próxima enquanto o aluno lê, que é o próprio mecanismo.
- **Português.** As palavras fixas da página saem em português e os textos também. As conferências da skill que leem frases em inglês (caixa sem graça, figura que não mostra o que o texto diz) ficam mudas em português. Essa leitura passa a ser nossa.
- **Fontes.** A montagem não confere as citações (isso é o `quotes.py`, que precisa de rede). Quem confere é a nossa `conferencia.ts`, como o plano já previa.

## Limites para o serviço

| Item | Valor | De onde vem |
|---|---|---|
| Memória do contêiner | 512 MB | pico medido: 343 MB |
| Tempo por montagem | 120 s | pior caso medido: 55 s |
| Processador | 1, uma montagem por vez | a montagem usa um só |
| Rodadas por camada | até 6 | medido: 2 a 3 |
| Rede | nenhuma | a montagem não precisa |
| Scripts permitidos | `start.py`, `build.py --unopened`, `measures.py` | `quotes.py` e `look.py` ficam de fora |

Detalhes de uso que apareceram: `start.py` precisa da pasta `scripts/` no caminho de importação (o `build.py` já faz isso sozinho); os guias que ele gera mandam rodar `look.py` e `quotes.py`, e o autor tem de ser instruído a não seguir essa parte.

## Decisões do dono

1. **Servidor do ilustrador.** Recomendo o mesmo da engenharia reversa, que já tem o molde (`infra/rea-engine`) e só fala pela rede privada. O serviço é leve: 512 MB e um processador.
2. **Cópia da skill.** Recomendo uma cópia travada no commit `6f4b1f7` dentro de `infra/ilustrador/`, com os avisos de licença (MIT; three.js MIT; fonte Cabin OFL). O repositório tem uma semana e muda todo dia; a ponte e o modo palco dependem dos nomes internos da página.
3. **Teto de gasto por dia** com o desenho de assuntos novos. Sugestão até haver medida real: 10 assuntos por dia.
4. **Primeiros assuntos.** O rim já existe em quatro camadas e pode ser o exemplo da Etapa 1 em `/zz-estudo`.

## O que ficou sem prova

- Custo e tempo com o Claude pelo gateway.
- Contêiner de verdade (foi o isolamento do macOS).
- O autoexame da própria página (`#check`) e a folha de fotos do `look.py`, que precisa de um navegador no servidor. Ideia para a Etapa 2: o primeiro navegador que carregar a camada escondida roda o autoexame e devolve o resultado, antes de a camada ser liberada.
- Quadros por segundo em celular fraco.
- Um assunto difícil (uma máquina sem ponto de partida parecido).
- Revisão do conteúdo por alguém da área. O rim da prova tem nove pirâmides e proporções conferidas, mas ninguém da saúde o viu.

## Como repetir

```bash
node docs/ilustracao-prova/prova-servidor.mjs
```

O servidor espera as páginas montadas numa pasta `out/` ao lado dele e abre em `http://127.0.0.1:3177`. Para montar uma camada, de dentro da cópia da skill:

```bash
python3 -I scripts/build.py /caminho/rim-c0.json -o /caminho/out/rim-c0.html --unopened
```

## Assuntos variados (30/12/2026, segunda rodada)

Pedido do dono: testar a skill fora do corpo humano (criptografia, hardware, peças, ciclos biológicos, animais, plantas) e tirar daí um método para o estudo saber quando desenhar e quando usar diagrama.

### O que a própria skill responde (40 assuntos, `start.py "<coisa>"`, sem rede)

| Resposta da skill | Assuntos |
|---|---|
| Tem receita própria | bomba centrífuga e motor elétrico (`round`), ventoinha (`open-blades`), pulmão, dente, neurônio e brânquia (`solid-organ`), joelho (`joint`), vulcão e semente (`still`), cadeado e fechadura de pinos (`free`, com instrução própria) |
| "Comece do zero" (`free`, sem receita) | disco rígido, CPU, transistor, placa de vídeo, fonte, rolamento, válvula, redutor, microscópio, folha, flor, árvore, célula vegetal, DNA, asa de ave, ponte, sistema solar |
| Recusa: "é uma ideia" | fotossíntese |
| Recusa: "não desenho bicho inteiro" | cachorro, abelha |
| **Aceitou errado** (`free`, como se fosse uma coisa) | criptografia AES, chave pública, função hash, ciclo de Krebs, ciclo da água, ciclo celular, ciclo de vida da borboleta |

A triagem da skill é uma lista de palavras: ela barra "fotossíntese" e deixa passar "AES" e "ciclo de Krebs". **Quem decide se o assunto é desenho somos nós, antes de pedir.**

### Quatro desenhos montados às cegas (quem escreve não vê a figura)

| Assunto | Quem escreveu | Montagens até passar | O que saiu |
|---|---|---|---|
| Rolamento de esferas (sem receita) | modelo mais forte | 2 | Certo e bonito: anéis, esferas, gaiola, eixo, girando. Entrou no acervo. |
| Dente molar (`solid-organ`) | modelo intermediário | 9 | Reconhecível, com defeitos (gengiva em dois blocos, vasos passando por baixo das raízes) e medidas de memória. Fora do acervo até uma rodada de correção. |
| Ventoinha de PC (`open-blades`) | modelo intermediário | 4 | Montou sem erro e **ficou ruim**: moldura parece caixa, pás escondidas. Fora do acervo. |
| Rim em 4 camadas (`solid-organ`) | nesta sessão | 3+2+2+2 | Certo. No acervo. |

Três conclusões: (1) montar sem erro não garante figura parecida, então **alguém tem de olhar** antes de o desenho ir para uma lição; (2) o modelo mais forte acerta com poucas montagens até sem receita, o intermediário não; (3) o guia da skill não diz alguns limites (14 palavras no `simplified`, formato da fonte de uma proporção) e cada um custa uma montagem: eles entram no nosso pedido ao autor.

### Material de hardware (pedido do dono: usar o que já existe)

No Mac não há biblioteca de peças (nenhum `.ino`, `.kicad_*`, `.scad`, `.step`, `.stl` fora de dependências). O que há é nosso: as skills do laboratório `arduino-ide`, `kicad-eletronica` e `freecad-cad` (roteiros, sem peças), os cadernos de campo de hardware (`sensor-irrigacao`, `monitor-energia`, `horta-comunitaria`: ESP32, sensor capacitivo, protoboard, bomba) e o motor de CAD (`lib/cad`). Em `Documents/Craft Anything` há três recriações de sites de terceiros (buildpcb.tech, esp-labs, flux.ai): servem de referência de produto, não de biblioteca para copiar.

Na internet, o que serve e com que licença:

| Biblioteca | O que tem | Licença | Para quê |
|---|---|---|---|
| Wokwi Elements | placas e peças de Arduino/ESP32 desenhadas (LED, botão, sensores, servo, display), como componentes web | MIT | a **montagem** de eletrônica no palco: a IA só escolhe peças de um catálogo fechado e as ligações |
| Fritzing parts | milhares de peças em vista de protoboard (SVG) | CC-BY-SA (conferir no repositório) | alternativa à anterior; exige atribuição e mesma licença |
| KiCad packages3D | modelos 3D de componentes | CC-BY-SA 4.0 com exceção | 3D de componente, se um dia precisarmos |
| Adafruit CAD Parts | placas e sensores em STEP/STL | conferir | referência de medidas |
| BOSL2 (OpenSCAD) | engrenagens, roscas, peças paramétricas | BSD-2 | peças mecânicas paramétricas |
| NopSCADlib | peças de impressora 3D e eletrônica | GPL-3 | só referência (não embutir) |

Encaixe sem bagunça: **um visual por forma do assunto**. Peça mecânica e órgão → a ilustração em corte (esta skill). Circuito e montagem de placa → um visual próprio de montagem, com peças de catálogo (próxima fatia; pede aprovação para a dependência). Enquanto ele não existe, a lição de eletrônica usa fluxo para as ligações e código para o programa.

### O método (está em `lib/ilustracao/metodo.ts` e no pedido do gerador)

1. Coisa física com peças → o desenho vem primeiro e acompanha a lição inteira (`ilustracao` do acervo; sem ela, o 3D do atlas ou do CAD).
2. Processo, ciclo, protocolo → `fluxo`; se acontece dentro de uma coisa do acervo, os dois juntos.
3. Ideia sem corpo (criptografia, hash, teorema) → nunca desenho de coisa: `fluxo`, `codigo`, `conta`, `grafico`.
4. Grandezas que variam → `simulacao`, `grafico`, `geometria`. Substância → `molecula`. Datas → `linha`.
5. Bicho, planta ou pessoa inteiros → um órgão ou parte, e o ciclo em `fluxo`.

Travas no código: a ilustração só vem do **acervo** (desenho já visto); só entra se a lição fala da coisa (no título ou citada 3 vezes); se a lição fala e o modelo não escolheu, ela entra na frente assim mesmo; nas perguntas o desenho aparece **sem nomes**; na engenharia reversa nunca; tudo atrás de `ESTUDO_ILUSTRAR` (desligada).

## O que já está no código (30/12/2026, branch `claude/ilustracao-viva`, sem commit)

| Peça | Onde | Conferido |
|---|---|---|
| Página em motor + folha (o motor de 1,6 MB é um só; cada camada pesa 30–160 KB) | `lib/ilustracao/pagina.ts`, `acervo.ts`, `scripts/ilustracao-acervo.ts` | teste: toda ficha abre em todas as camadas |
| Estado do desenho por card (fechado, corte, peça em foco, sem nomes na pergunta, camada pelo avanço) | `lib/ilustracao/estado.ts` | teste e prévia |
| Ponte dentro do iframe isolado | `lib/ilustracao/ponte.ts` | prévia |
| Rota da camada, com a política de HTML de terceiros | `app/api/ilustracao/[chave]/[camada]` | prévia |
| O desenho no palco, com a camada seguinte carregando escondida | `components/estudo/Ilustracao.tsx` | prévia: 0 → 2 → 3 sem piscar |
| Espera: fita de DNA girando, que se abre quando o desenho fica pronto | idem | prévia |
| O gerador escolhe a ilustração (método + travas), atrás de `ESTUDO_ILUSTRAR=1` | `lib/estudo/gerador/visual.ts`, `lib/ilustracao/metodo.ts` | testes (modelo de mentira) |
| Exemplo sem login | `/zz-estudo?rim` (`lib/estudo/exemploRim.ts`) | prévia |

Na mesma leva, a pedido do dono: a janela da Aura, no modo de estudo, fica embaixo à esquerda (o visualizador fica livre) e o Play do anel deixou de ser âmbar.

**Não conferido ainda:** o gerador com modelo de verdade (a chave está desligada e o gateway novo não está no ar); a rota em produção; telas estreitas (palco em cima); o desenho do rolamento dentro de uma lição. **Não feito:** o serviço que desenha camadas novas em segundo plano. O visual de montagem de eletrônica está na seção seguinte.

## Montagem de eletrônica (30/12/2026, mesmo branch, sem commit)

O dono aprovou instalar o Wokwi Elements. A lição que monta um circuito com placa ganha um visual próprio: a **bancada**, com as peças de verdade e os fios entre os pinos.

| Peça | Onde | Conferido |
|---|---|---|
| Dependência `@wokwi/elements` 1.9.2 (MIT) e a família `lit` (BSD-3), versão travada | `package.json`, `package-lock.json`, avisos em `lib/montagem/AVISOS.md` | integridade de cada pacote conferida contra o lock; nenhum script de instalação |
| Catálogo fechado de 30 peças (4 placas, LED, resistor, botão, sensores, telas, motores) | `lib/montagem/pecas.ts`, `catalogo.ts`, `catalogo.gerado.json` (pinos e tamanhos tirados do pacote por `scripts/montagem-catalogo.ts`) | teste: o arquivo gerado é da versão instalada |
| Validação do que a IA propõe: só peça do catálogo, só pino que existe, uma placa, nada solto; o erro volta com a lista de pinos | `lib/montagem/validar.ts` | 22 testes |
| Arrumação automática: placa embaixo, peças em cima na ordem dos pinos, cada LED ao lado do seu resistor, nome em cima de cada peça | `lib/montagem/arranjo.ts` | testes e prévia |
| A bancada no palco: acende as peças do passo que o card lê; na pergunta, sem nomes; com o mouse, os fios da peça | `components/estudo/Montagem.tsx` (`ref.kind "montagem"`) | 3 testes e prévia |
| O gerador oferece a montagem só em lição que monta circuito com placa, atrás de `ESTUDO_MONTAGEM=1` (desligada) | `lib/estudo/gerador/visual.ts` | testes (modelo de mentira) |
| Exemplo sem login | `/zz-estudo?led` (`lib/estudo/exemploLed.ts`) | prévia: `docs/ilustracao-prova/montagem-passo.jpg` e `montagem-pergunta.jpg` |

A IA não desenha nada: diz quais peças e o que liga em quê. O lugar de cada peça e o caminho dos fios são nossos. Não é um simulador: a validação garante que o que aparece existe e está ligado, não que o circuito funciona.

**Não conferido ainda:** o gerador com modelo de verdade; telas estreitas; as 24 peças que não estão no exemplo (só foram medidas, ninguém olhou cada uma na bancada); fios que chegam na fileira de baixo da placa passam por cima dela. **Não feito:** protoboard, simulação do circuito (LED aceso, leitura de sensor) e fonte externa.
