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
   - O menu da mensagem ganhou um botão "+" depois do 👍 ❤️ 😂 ✅ ❓. Ele abre as 21 figurinhas (5 por linha, uma linha por agente).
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
