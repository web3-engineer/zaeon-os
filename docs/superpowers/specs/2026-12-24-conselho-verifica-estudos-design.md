# O Conselho verifica os estudos, em segundo plano

Pedido do dono em 24/12/2026. Estado: **aprovado pelo dono em 24/12/2026**. A fatia V1 (o motor) está construída atrás de `ESTUDO_VERIFICAR`, desligada; o que mudou em relação a este desenho durante a medição está em `docs/SALA_DE_ESTUDOS.md` §3.2.

## O que o dono quer

O estudo nasce rápido e vai ficando mais confiável. Assim que ele é gerado, os agentes do Conselho analisam em segundo plano cada afirmação e cada pergunta e comparam com as referências. Sem consenso sobre ser verdade, a afirmação ganha a etiqueta **Suposição**. Suposição faz parte da ciência e deve existir nos estudos, mas só no nível alto, nunca no básico.

## O que já existe

| Peça | Onde | O que falta |
|---|---|---|
| Conferência rápida, antes de a lição aparecer | `lib/estudo/gerador/conferencia.ts` (PR 1000) | só corrige; não classifica nem guarda o que foi provado |
| Conselho com debate e voto (aprova, ressalva, bloqueia) | `lib/conselho`, `lib/reuniao`; ligado em produção | decide o **projeto** da pessoa; não lê as lições |
| Fila com tentativas e limites de gasto | `lib/queue/estudoConselho.ts` | novo tipo de trabalho |
| Relógio de 15 min no servidor | `server.js` (acompanhante) | reaproveitar o molde |
| Grafo do cérebro | `lib/map` | as lições geradas não entram nele |

O Conselho veio do `andrewvaughan/agent-council` (MIT): poucos especialistas, com papéis, que votam. Não são milhares de agentes, e não precisa ser: o ganho vem de provas boas e de modelos **diferentes**, não da quantidade.

## Caminhos considerados

1. **Só um relógio** que varre os estudos de tempos em tempos. Simples, mas o estudo novo espera.
2. **Disparo na hora + relógio de reserva (escolhido).** A lição salva põe um trabalho na fila. O relógio só recolhe o que falhou, o que ficou esperando limite e os estudos antigos, aos poucos.
3. **Verificar tudo antes de mostrar.** Mais seguro, mas a pessoa esperaria minutos por lição.

## Como funciona

1. **Separar.** Cada lição vira uma lista de afirmações curtas, uma ideia em cada: fato, número, conta, definição, resposta do quiz ou proposta. Opinião e analogia ficam de fora.
2. **Reaproveitar.** Afirmação já verificada em outro estudo usa o mesmo veredito (só fatos públicos; nada de texto escrito por pessoas).
3. **Buscar provas.** Referências da lição, artigos (`lib/scholar/retrieve`), enciclopédia e busca da web. Conta é refeita, não pesquisada.
4. **Primeiro juiz.** A maioria se resolve aqui. Só segue para o debate o que ficou em dúvida ou é central para a lição.
5. **Debate do Conselho.** Três membros em **modelos de famílias diferentes** votam sem ver o voto dos outros e têm de citar a prova. Um membro tem a tarefa de tentar derrubar a afirmação.
6. **Veredito.** Vai para a tela e para o grafo.

## Os vereditos

| Veredito | Quando | O que acontece |
|---|---|---|
| **Comprovado** | há fonte que sustenta, e os membros concordam | selo discreto; o toque abre a fonte |
| **Corrigido** | a prova mostra que está errado | o trecho é trocado pelo mesmo caminho da conferência; fica o registro |
| **Suposição** | plausível, sem prova suficiente ou sem consenso | etiqueta visível, com os três itens abaixo |
| **Em revisão** | verificação ainda não terminou ou faltou busca | nada na tela além do progresso do estudo |

**"Não achei prova" não é o mesmo que "é suposição".** Se a busca falhou, o caso volta para a fila; não vira etiqueta.

### Suposição por nível

- **Fundamento:** proibida. O que não se comprova sai ou é reescrito de forma geral e verdadeira.
- **Prova de conceito, Produto e Final:** permitida e incentivada, sempre com: (a) o que já é conhecido, com referências; (b) o ponto exato em que começa a suposição; (c) o teste que a confirmaria ou derrubaria.
- **Quiz:** nunca cobra uma suposição como resposta certa. Pode perguntar "o que ainda falta provar?".
- Suposição testada pela pessoa pode mudar de veredito. A prova dela fica ligada ao estudo **dela**, não vira verdade geral.

Exemplo do dono, uma máquina de edição de DNA: as referências cobrem o que as ferramentas atuais fazem; a etiqueta entra na frase em que o projeto supõe algo que ninguém mostrou ainda.

## Modelos diferentes na mesa

Hoje todos os membros acabam no mesmo modelo (`gpt-oss-120b`), então tendem a errar juntos. A proposta é usar três famílias pelo Hugging Face, que já está ligado: `gpt-oss-120b`, GLM e Kimi (os dois últimos já constam como testados em `infra/litellm.config.yaml`). Gemini fica de reserva. **O custo por lição será medido no laboratório antes de ligar.**

## Limites e segurança

- Chave `ESTUDO_VERIFICAR`, desligada até o dono ligar. Teto por lição, por estudo e por dia, como no Conselho.
- Texto de páginas e artigos é dado, nunca instrução.
- A troca de texto respeita quem editou: lição mexida por pessoa recebe sugestão, não troca automática.
- Se a troca muda uma pergunta já respondida, o acerto da pessoa não é apagado.
- Nenhum dado da pessoa vai na busca.

## Grafo e memória

Cada afirmação verificada entra no grafo do estudo como evidência ligada à fonte. Suposição vira um tipo novo de nó, `hipotese`, ligado às referências de que parte e ao teste proposto. O veredito guarda **data e fonte**: quando um fato muda, o antigo é aposentado, não apagado.

## Fatias

1. **V1, motor:** separar, buscar, julgar, guardar (`EstudoAfirmacao`), fila e relógio. Medido no laboratório com erros plantados e suposições plantadas. Sem mudança na tela.
2. **V2, tela:** etiqueta, fonte no toque, progresso da verificação, regra por nível e quiz.
3. **V3, grafo e memória:** nós de evidência e `hipotese`, contradição e validade no tempo, e uma prova própria da memória.
4. **V4, coworking (outra sessão, com o Fable):** mesa do Conselho debatendo ao vivo, estudos dentro do espaço e reforma geral. Recebe da V1 os eventos de fala, voto e veredito que a mesa vai mostrar.

## Como saber que deu certo

No laboratório, em lições de áreas diferentes: achar pelo menos 11 de 13 erros plantados (o que a conferência rápida já faz), não marcar fato básico conhecido como suposição, reconhecer as suposições plantadas e não alterar perguntas certas.
