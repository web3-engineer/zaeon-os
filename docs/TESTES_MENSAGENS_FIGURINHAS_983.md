# Testes — #983 PR 1: figurinhas dos agentes (no lugar dos emojis)

Card: #983 ("Mensagens: figurinhas dos agentes, menu da mensagem flutuando e acabamentos").
Esta PR cobre os itens 1 a 5 do card. A PR 2 vai trazer o menu flutuando e os acabamentos (itens 6 e 7).
Branch: `983-figurinhas`, a partir da main do upstream (14cc66f6, depois da #982).

## O que mudou
1. **Os agentes saíram dos emojis.**
   - A janelinha do 🙂 passa a ter as abas **Emojis | Figurinhas** (sai a aba Agentes).
   - O menu da mensagem volta a ter só 👍 ❤️ 😂 ✅ ❓ (sai o "+" e a grade das 21).
2. **Aba Figurinhas.**
   - Tem as 21 figurinhas, agrupadas por agente, com o nome em cima: 4 por linha, 68px cada; a Zaeon tem 5.
   - **Tocou, enviou:** a janelinha fecha, e o que estava escrito no campo continua lá.
   - Se você estava respondendo uma mensagem, a figurinha vai como resposta.
   - Editando uma mensagem, a aba mostra "Termine de editar a mensagem para mandar uma figurinha.".
   - Cabe em 308px (no máximo a largura da tela menos 24px). Rola na vertical a partir de 340px ou de 50% da altura da tela. Nunca rola de lado (o achado E da #981 some).
3. **Figurinha na conversa.**
   - A mensagem que é só figurinha aparece **solta e sem balão**: 110px no celular e 130px no computador.
   - Mensagens antigas com 2 ou 3 figurinhas juntas ficam com 80/96px.
   - A hora (e o ✓✓ nas minhas) fica num selinho no canto, legível nos dois temas.
   - Responder, reagir, apagar e copiar funcionam como numa mensagem comum. **Editar não aparece** numa figurinha.
   - O trecho respondido em cima da figurinha ganha um fundo de vidro, para não ficar solto no fundo da conversa.
4. **A IA entende a figurinha** (achado J da #981).
   - O que o agente lê passou de "[Aura: adorei]" para **"[figurinha da Aura: adorei]"**, com o artigo certo ("do Caio", "do Téo").
   - Vale para o histórico e para o pedido (`montarHistorico` e `montarObjetivo`, em `lib/canal/agent-turn.ts`).
   - A prévia da lista, o aviso de resposta, a notificação e o "Copiar texto" continuam com "[Aura: adorei]".
5. **Arte maior.**
   - `scripts/emojis-agentes.mjs` passou a gerar dois tamanhos:
     - as de 96px de antes, sem nenhuma mudança (os arquivos são idênticos);
     - as novas em `public/emojis/agentes/grande/`: 192×192, com rosto e ombros e um contorno branco mais grosso (7px).
   - As 21 grandes somam uns 200 KB e só baixam quando aparecem na tela (`loading="lazy"`).
6. **Nada quebra com o que já foi mandado.**
   - Mensagens antigas com `:aura-adorei:` no meio do texto continuam com a figurinha pequena.
   - As reações antigas com a cara de um agente continuam no chip e podem ser tiradas (o servidor ainda aceita os códigos).
   - **Sem mudança no banco e sem rota nova.**

## Para o `@web3-engineer`
- **Sem mudança no banco e sem rota nova.** A figurinha é uma mensagem comum, cujo texto é só o código (`:aura-adorei:`).
- **21 imagens novas** em `public/emojis/agentes/grande/` (~200 KB, carregamento preguiçoso).
- **IA:** o agente passa a ler "[figurinha da Aura: adorei]".

## Testes automáticos
- **Novos: `components/mensagens/Mensagens.983.test.tsx`** (5 testes)
  1. A janelinha tem Emojis e Figurinhas, com 21 figurinhas (5 da Zaeon) na arte grande. Tocar envia `{texto: ":aura-adorei:"}` na hora, fecha a janelinha e não mexe no campo. A figurinha aparece solta, com 110px e a hora.
  2. Respondendo uma mensagem, a figurinha vai com `respondeA`, e o aviso "Respondendo a" some.
  3. A figurinha não tem Editar. O menu de reações tem só os 5 emojis, sem o "+".
  4. A reação antiga "zaeon-adorei" continua no chip, com a imagem, e tocar nela tira a reação.
  5. Editando, a aba Figurinhas pede para terminar a edição.
- **`lib/mensagens/emojisAgentes.test.ts`:** +3 testes (agora são 9).
  - As 21 grandes existem: 192×192, fundo transparente, menos de 16 KB.
  - `figurinhasSoltas`.
  - `textoParaIA`, com o artigo certo.
- **`lib/canal/agent-turn.test.ts`:** o teste da #981 agora espera "[figurinha da Aura: adorei]" e "[figurinha do Caio: pensando]". Ele também cobre "figurinha + @Aura pergunta".
- **`components/mensagens/Mensagens.981.test.tsx`:** saíram os 2 testes da aba Agentes e do "+" (que agora estão na 983). O teste da mensagem só com figurinhas agora espera a figurinha solta, com a arte grande.
- **Rodadas:**
  - 5/5 na 983.
  - 4/4 na 981.
  - 9/9 em `emojisAgentes`.
  - 44/44 em `agent-turn`.
  - tsc: sem erro.
  - **Área, arquivo por arquivo** (24 arquivos), todos passaram:
    - `Mensagens.963` 17, `963pr2` 14, `968pr1` 19, `968pr2` 18, `972` 21, `978` 13, `978pr2` 8, `978pr2b` 12, `981` 4, `983` 5, `Mensagens.test` 8;
    - `lib/mensagens`: `abrirConversa` 2, `abrirDmAgente` 1, `acoes` 10, `agrupar` 3, `aoVivo` 4, `dmAgente` 3, `dmPessoa` 5, `emojisAgentes` 9, `flags` 3, `leitura` 10, `lista` 7;
    - `agent-turn` 44;
    - rota da mensagem (`[mid]`) 11.
  - **Suíte completa** (381 s): 1096 arquivos passaram, 28 falharam e 4 foram pulados. Nos testes: 10737 passaram, 70 falharam e 132 foram pulados.
    - São **os mesmos 28 arquivos** que falharam na #981, um por um: as falhas conhecidas do Windows (CRLF nas skills e no docker-compose, o caminho do `conselho/c3` e o tempo estourado sob carga).
    - Nenhum deles usa código desta PR.
    - Os testes do Escritório (`components/office`) passaram.
    - O snapshot da `ArvoreNeuronal` foi devolvido como estava.

## Não coberto aqui
- Sem prévia local: o visual (a figurinha solta e o selinho da hora nos dois temas, a aba no notebook e no celular) só vai ser conferido em produção.
- O menu da mensagem ainda abre embaixo da bolha (itens 6 e 7 do card ficam na PR 2).

## Merge, deploy e teste em produção (16/12)
- **Merge:**
  - upstream web3-engineer/zaeon-os#984, merge `de31d311`, às 01:15 UTC;
  - o PR do fork (giu8550/zaeon-os#112) foi fechado.
- **Deploy (VPS):** run 49948957149 terminou com **sucesso** às 01:35 UTC. `/emojis/agentes/grande/aura-adorei.webp` responde 200.
- **Teste em produção** (conta de teste, conversa com a Aura):

| O que | Resultado |
| --- | --- |
| Aba **Emojis \| Figurinhas**, sem a aba Agentes | OK |
| Figurinhas separadas por agente (Aura, Nina, Caio, Téo, Zaeon), 4 por linha, 21 no total | OK |
| Sem rolagem para o lado (largura 280 = 280) | OK (achado E resolvido) |
| Tocar na figurinha envia na hora | OK |
| Figurinha **solta, sem balão**, arte grande (`grande/aura-adorei.webp`) | OK (achado I resolvido) |
| Tamanho: 130px no notebook (1366×768) e 110px no celular (375px) | OK |
| Hora no selinho do canto, legível nos dois temas | OK |
| A **Aura entendeu**: respondeu "Fico muito feliz que tenha gostado da figurinha!" | OK (achado J resolvido) |
| Menu de reações só com 👍 ❤️ 😂 ✅ ❓ (sem o "+") | OK (achado F resolvido) |
| Figurinha não tem "Editar" | OK |

- **Achados novos** (anotados, sem correção):
  - **K.** Na lista de conversas, a prévia da última mensagem mostra "Você: [Aura: adorei]". Seria melhor mostrar algo como "Você: Figurinha".
  - **L.** No menu da figurinha, "Copiar texto" copia "[Aura: adorei]". Talvez seja melhor esconder o "Copiar texto" em figurinha.
- Prints locais (não vão para o GitHub): `prints-teste-983-producao/`.

### Fluxo inteiro no modo celular (375×812, simulado no navegador)
- **Janelinha das figurinhas:** abre por cima da conversa e acima do campo (de 324 a 664px), dentro da tela (de 28 a 318px, numa tela de 375). Não rola para o lado. Rola só para baixo até a Zaeon. OK.
- **Zaeon brava:** aparece no grupo da Zaeon (5 figurinhas). Ao tocar, ela é enviada solta, com 110px. OK.
- A **Aura entendeu**: "Entendo a figurinha da Zaeon como um sinal de que algo está te incomodando…". OK.
- **Achado M (novo, sem correção):** na mesma resposta, a Aura colou um trecho de **busca na web sem relação nenhuma** (um vídeo, "Sticker, An animated yellow left hand…"). Parece que a figurinha disparou a busca da IA e o resultado entrou na resposta. Isso não aconteceu com a "Aura: adorei".
- Não foi testado num celular de verdade: toque real, teclado abrindo, Safari do iPhone.

### Toque no modo celular (sinais de toque simulados)
O teste mandou para a página os mesmos sinais de toque de um celular, porque o navegador simulado aceita toque (5 pontos). Não foi um dedo de verdade.

| O que | Resultado |
| --- | --- |
| Toque rápido (0,1 s) na figurinha **não** abre o menu | OK |
| **Segurar** a figurinha (0,6 s) abre o menu: 👍 ❤️ 😂 ✅ ❓, Responder, Copiar texto, Apagar. Sem "+" e sem "Editar" | OK |
| Segurar e **arrastar** (rolar) **não** abre o menu | OK |
| **Segurar** a mensagem da Aura abre o menu embaixo dela, acima do campo | OK |

- Na primeira tentativa de segurar a mensagem da Aura, o menu não abriu. A conversa ainda estava rolando (o teste tinha acabado de levar a mensagem para o meio da tela), e o arrastar cancela o segurar, como deve ser. Esperando a rolagem parar, abriu.
- Continua sem teste: dedo de verdade, teclado do celular abrindo e Safari do iPhone.
