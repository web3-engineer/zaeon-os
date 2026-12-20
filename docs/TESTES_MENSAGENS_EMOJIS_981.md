# Testes — #981 Mensagens: emojis dos agentes da Zaeon (reações e texto)

Card: #981.
Branch: `981-emojis-agentes`, a partir da main do upstream (69e2d8bb, depois da #980).

## O que mudou

1. **21 figurinhas com a cara dos agentes.**
   - São Aura, Nina, Caio, Téo e Zaeon × "adorei", "não entendi", "pensando" e "mandou bem", mais a Zaeon brava.
   - Saem das caras que já estavam no projeto (`public/avatars/<agente>/happy`, `confused`, `think`, `smile` e `zaeon/angry`). Não precisou de arte nova.
   - O script `scripts/emojis-agentes.mjs` tira o fundo em degradê, recorta o rosto, arredonda os ombros e põe o contorno branco de figurinha com uma sombra leve.
   - Cada uma fica em `public/emojis/agentes/<agente>-<cara>.webp`: 96×96, fundo transparente, de 3,3 a 4,8 KB (77,7 KB as 21 juntas).
   - O script roda uma vez só, à mão (`node scripts/emojis-agentes.mjs`), e as imagens vão para o repositório. Usa só o `sharp`, que o projeto já tinha.
2. **Nas reações.**
   - O menu da mensagem ganhou um botão "+" depois do 👍 ❤️ 😂 ✅ ❓. Ele abre as 21 figurinhas (5 por linha, em sequência: as linhas misturam agentes, ver achado F).
   - O chip embaixo da bolha mostra a figurinha e o número; o leitor de tela lê "Zaeon: brava 1, você reagiu".
   - Continua uma reação por pessoa: a figurinha troca o 👍 e vice-versa.
   - O servidor só aceita os 21 códigos da lista (`aura-adorei`, sem os dois-pontos). Qualquer outro dá 400.
   - **Sem mudança no banco:** as reações já ficavam num campo livre (`reacoes`).
3. **Dentro do texto.**
   - A janelinha do 🙂 tem duas abas: **Emojis** (os 24 de sempre) e **Agentes** (as 21, uma linha por agente, com o nome).
   - Escolher uma figurinha põe o código `:aura-adorei:` onde está o cursor.
   - Na bolha, o código vira a figurinha do tamanho da letra (22px). Mensagem só com 1 a 3 figurinhas mostra as figurinhas grandes (64px), como no WhatsApp.
   - No trecho respondido (citação), a figurinha aparece pequena (16px).
   - Só os 21 códigos da lista viram imagem: `:pizza:` ou `10:30:` continuam texto.
   - As imagens só baixam quando aparecem na tela (`loading="lazy"`).
4. **Onde só cabe texto, o código vira "[Aura: adorei]":**
   - na prévia da lista (e no "Rascunho: …");
   - no aviso "Respondendo a…" / "Editando mensagem" acima do campo;
   - no "Copiar texto";
   - na notificação do Escritório;
   - no que o agente lê (o histórico e o pedido vão para a IA com "[Aura: adorei]", não com o código).
5. **No Escritório** (o chat do coworking mostra as mesmas conversas): as figurinhas também aparecem no texto, junto com as @menções.
6. **Tamanhos (responsivo):**
   - a janelinha tem 308px, e no máximo a largura da tela menos 24px;
   - a aba Agentes rola sozinha quando passa de 300px ou de 45% da altura da tela;
   - o menu de reações continua com 248px (as 5 de sempre + o "+" cabem numa linha, e as 21 em 5 colunas).
   - Nas janelinhas de chat da Sala de Estudos (320px), o botão 🙂 continua sem aparecer, como antes.

## Para o `@web3-engineer`
- **Sem mudança no banco e sem rota nova.**
- **21 imagens novas**, 77,7 KB no total, em `public/emojis/agentes/`. Elas só baixam quando aparecem na tela.
- **Rota de reação:** passa a aceitar também os 21 códigos das figurinhas.
- **IA:** o agente recebe "[Aura: adorei]" no lugar do código.
- Para refazer as figurinhas (por exemplo, se a arte de um agente mudar): `node scripts/emojis-agentes.mjs`.

## Testes automáticos
- **Novos:**
  - `lib/mensagens/emojisAgentes.test.ts`: 6 testes.
    - São 21, a Zaeon com a brava.
    - As 21 imagens existem, são 96×96, têm fundo transparente (VP8X com o bit de transparência) e menos de 8 KB.
    - Só os códigos da lista viram figurinha; até 3 sozinhas ficam grandes.
    - O texto legível sai "[Aura: adorei]".
    - A reação aceita a figurinha e continua uma por pessoa.
  - `components/mensagens/Mensagens.981.test.tsx`: 6 testes da tela.
    - As abas da janelinha; a figurinha entra onde está o cursor.
    - O código vira imagem de 22px; o desconhecido continua texto.
    - Só figurinhas: 64px.
    - A citação com a figurinha de 16px.
    - O "+" do menu abre as 21, o chip mostra a figurinha e o servidor recebe `zaeon-brava`.
    - A prévia da lista e o "Copiar texto" com "[Aura: adorei]".
  - `app/api/canal/[id]/mensagem/[mid]/route.test.ts`: +1 teste. A reação com `zaeon-brava` é aceita; `:aura-adorei:` e `aura-xyz` dão 400.
  - `lib/canal/agent-turn.test.ts`: +1 teste. O agente lê "Ana: passei [Aura: adorei]".
- **Rodadas:**
  - 12/12 nos dois arquivos novos.
  - 55/55 em `agent-turn` + rota da mensagem.
  - tsc: sem erro.
  - **Área, arquivo por arquivo** (21 arquivos, nenhum travou), todos passaram:
    - `Mensagens.963` 17, `963pr2` 14, `968pr1` 19, `968pr2` 18, `972` 21, `978` 13, `978pr2` 8, `978pr2b` 12, `Mensagens.test` 8;
    - `agent-turn` 43;
    - `lib/mensagens`: `abrirConversa` 2, `abrirDmAgente` 1, `acoes` 10, `agrupar` 3, `aoVivo` 4, `dmAgente` 3, `dmPessoa` 5, `flags` 3, `leitura` 10, `lista` 7;
    - rota da mensagem (`[mid]`) 11.
  - **Suíte completa** (388 s): 1095 arquivos passaram, 28 falharam e 4 foram pulados. Nos testes: 10731 passaram, 70 falharam e 132 foram pulados.
    - Nenhum arquivo que falhou usa código desta PR (Mensagens, Escritório, `agent-turn` ou as figurinhas).
    - São as falhas conhecidas do Windows: as skills e o docker-compose lidos com CRLF (vitrine, `vitrineSkills`, `moduloDoItem`, `desbloqueioEstudo`, recibo, `papelDoProcesso`, `skills-dir`, `noether`, figuras, geometria, `agenteCompose`, `leitor/compose`), o caminho com `/` no `conselho/c3` e o tempo estourado em agent/octa/forja sob carga.
    - Rodei sozinhos 4 que não estavam na lista da #978 PR 2 (`moduloDoItem`, `desbloqueioEstudo`, `papelDoProcesso` e `studio/storage`): falham igual, pelo mesmo motivo (lista de skills vazia, compose vazio, ambiente de storage). Nada a ver com esta PR.
    - Os testes do Escritório (`components/office`) passaram todos.
    - O snapshot da `ArvoreNeuronal` foi devolvido como estava.

## Não coberto aqui
- Sem prévia local: o visual (o recorte, o contorno nos dois temas, a janelinha e o menu no notebook e no celular) só vai ser conferido em produção.
- O menu da mensagem ainda abre embaixo da bolha e empurra as de baixo (achado D da #978 PR 2, fora deste card).

## PR
- **Fork:** giu8550/zaeon-os#111 (commit d51a8139), aberta em 16/12 com Auto-fix ligado. CI do fork: passou (sem conflito com a main).
- **Upstream:** web3-engineer/zaeon-os#982, aberta em 16/12 com Auto-fix ligado. CI: passou (sem conflito). O Sourcery não revisou (cota grátis do mês acabou).
- **Merge:** a #982 foi mesclada às 13:59 UTC de 16/12 (merge 14cc66f6). A PR do fork (#111) foi fechada com o comentário de sempre.
- **Deploy:** o guard passou às 13:59. O deploy (VPS) parou às 14:24 com "Run Command Timeout" (25 min).
  - O build do Next terminou certo (o build levou 791 s, bem mais lento que o normal) e a imagem foi gerada.
  - O tempo acabou enquanto a imagem ainda era descompactada no servidor.
  - Às 14:51 o site estava no ar (200), mas ainda na versão antiga: `/emojis/agentes/zaeon-brava.webp` dava 404.
  - Não é erro do código desta PR.
  - A Giulia mandou rodar de novo: o deploy foi repetido (mesma execução, tentativa 2) e terminou com sucesso às 14:55 UTC. Foi rápido porque a imagem já estava pronta no servidor.
  - Às 15:06, `/emojis/agentes/zaeon-brava.webp` dava 200 (image/webp, 3854 bytes).
  - Por que estourou na primeira vez: comparando com o deploy da #980, todas as etapas levaram o dobro do tempo (build 397 s → 791 s, gerar a imagem 144 s → 270 s). O servidor estava lento; a PR só acrescenta 78 KB de imagens.

## Testes em produção (16/12, conta de teste, conversa com a Giulia)
- **Notebook 1366×768, tema escuro:**
  1. Recebidas da Giulia: 3 figurinhas sozinhas (Aura: pensando, Caio: não entendi, Zaeon: brava). Apareceram grandes (64px), cada uma no seu balão. ✅
  2. A prévia da lista mostrou "[Zaeon: brava]" e, depois de enviar, "Você: [Aura: adorei] teste de figuri…". ✅
  3. A janelinha do 🙂 abre nas abas Emojis e Agentes; a aba Agentes mostra uma linha por agente, com o nome. ✅
  4. Escolher "Aura: adorei" pôs `:aura-adorei:` no campo. Enviei "teste de figurinha no meio do texto": na bolha, a figurinha ficou com 22px, do tamanho da letra, e a imagem carregou (96px reais). ✅
  5. O menu da mensagem mostra 👍 ❤️ 😂 ✅ ❓ e o "+". O "+" abre as 21, e o ícone vira "×". ✅
  6. Reagi com "Zaeon: adorei" na Zaeon brava. O chip mostra a figurinha, e o leitor de tela lê "Zaeon: adorei 1, você reagiu (tocar tira)". ✅
  7. Ao vivo: a Giulia reagiu com a mesma figurinha e o chip foi para "Zaeon: adorei 2" sem recarregar. A mensagem com figurinha no texto ficou "lida". ✅
- **Notebook, tema claro:** a janelinha e as figurinhas ficaram legíveis, com o contorno branco aparecendo bem no fundo claro. ✅
- **Celular 375px, tema claro:** a janelinha cabe na tela (de 19 a 327px, numa tela de 375px), as 5 linhas aparecem sem rolar, e as figurinhas grandes e a do texto aparecem certas. ✅
- No fim, a conta voltou para o tema escuro.

- **Segunda rodada (16/12, notebook, tema escuro):**
  8. Respondi a figurinha "Caio: não entendi". O aviso acima do campo mostrou "[Caio: não entendi]" e, na bolha enviada, a citação mostra a figurinha com 16px. ✅
  9. Escritório (sala "zaeon explica"): mandei "teste no Escritório :caio-mandou-bem: figurinha no texto" sem @. A figurinha apareceu no meio do texto, e nenhum agente foi chamado. ✅
  10. IA: no "Meu escritório" (você e a Aura), mandei a figurinha da Aura pensando + "@Aura teste: qual figurinha eu te mandei agora?". A prévia da lista mostrou "Você: [Aura: pensando] @Aura tes…". A Aura respondeu, mas **não reconheceu a figurinha** (achado J). ❌

### Achados (anotados, sem mudar código)
- **E. Barra de rolagem de lado na aba Agentes:** a linha da Zaeon tem 5 figurinhas e fica 2px mais larga que a janelinha (292px numa área de 290px). Aparece uma barrinha de rolagem embaixo das figurinhas, nos dois temas, no notebook e no celular. Corrige com um espaço menor entre as figurinhas ou uma coluna de nome mais estreita.
- **F. No "+" das reações, as linhas misturam agentes:** são 5 colunas, mas cada agente tem 4 caras (a Zaeon tem 5). Então a 1ª linha tem 4 da Aura + 1 da Nina, e assim por diante. Fica mais claro com uma linha por agente, como na aba Agentes.
- **G. O "+" das reações abre embaixo da mensagem e passa por trás do campo de texto:** no notebook, foi preciso rolar para chegar na linha da Zaeon. É o mesmo problema do achado D da #978 PR 2 (o menu abre embutido e empurra as mensagens). Fica mais visível agora porque o menu ficou mais alto.
- **H. No campo, a figurinha aparece como código** (`:aura-adorei:`) até enviar. O WhatsApp mostra a imagem já no campo. Foi a escolha desta PR, porque o campo é texto simples; dá para melhorar depois.
- **I. As figurinhas grandes ficam dentro do balão:** no WhatsApp e no Telegram, a figurinha sozinha aparece sem balão, só a imagem com a hora por cima.
- **J. A IA não entende que "[Aura: pensando]" é uma figurinha:** no "Meu escritório", mandei a figurinha + "@Aura teste: qual figurinha eu te mandei agora?". A Aura respondeu que não tinha como saber qual figurinha foi enviada.
  - O código faz a parte dele: `montarObjetivo` e `montarHistorico` trocam o código por "[Aura: pensando]".
  - O problema é o texto: a IA lê isso como um rótulo qualquer.
  - Sugestão: para a IA, mandar explícito, por exemplo "(figurinha da Aura: pensando)".
- Visto de passagem, sem relação com esta PR: no celular, o selo "Hoje" fica por cima da primeira mensagem ao rolar.

