# Testes — #991 PR 1: celular deitado, Foco em tela cheia, encaminhar para até 5, selecionar várias, arrastar PDF e atalhos

Card: **Mensagens: enviar para várias conversas, salvar, @menção, enquete, celular deitado e Foco em tela cheia** (#991).
O card tem duas PRs:
- **PR 1** (esta): itens 1, 2, 3, 4, 5, 6, 10 e 11. Mexe só na tela; o servidor fica igual.
- **PR 2**: itens 7 (salvar), 8 (@menção) e 9 (enquete). Eles precisam do servidor.

Esta PR também traz o resultado do teste em produção da #988 PR 2, que estava pendente em `docs/TESTES_MENSAGENS_988.md`.

## O que mudou

### Achados
| # | Antes | Agora | Onde |
|---|---|---|---|
| 1 | Com o celular deitado (mais de 767px de largura), as Mensagens viravam "tablet". Apareciam duas colunas, a lista ficava espremida ao lado da conversa, e o ◀ do Android saía das Mensagens em vez de fechar a conversa. | O celular deitado também conta como celular (`QUERY_CELULAR`). Fica só a conversa, de ponta a ponta, e o ‹ e o ◀ voltam para a lista. Tablet e computador continuam com duas colunas. | `Mensagens.tsx` |
| 2 | No Foco do celular, o "Sair do foco" ficava embaixo, à direita, **em cima do botão de enviar**. | O Foco no celular vira **tela cheia de verdade** (`requestFullscreen({ navigationUI: "hide" })`): somem a hora e os botões ◀ ○ ▢ do Android, e um deslize da borda os traz de volta. O "Sair do foco" vai para o **alto, no meio**, com a dica "Deslize da borda para ver os botões do celular", e **some sozinho em 3 s**. Tocar no alto da tela (até 48px) traz o botão de volta; o toque também chega ao que está ali (o ‹ da conversa funciona). O ◀ continua saindo do Foco (#947). Sair da tela cheia pelo sistema também sai do Foco. **No iPhone** o Safari não deixa site em tela cheia: o Foco segue como antes, só com o botão no alto, que some sozinho, e sem a dica. O pé da tela não guarda mais 64px para o botão. | `lib/ui/telaCheia.ts`, `app/research-lab/page.tsx`, `public/locales/*/common.json` (`exitFocusHint`) |
| 3 | Depois de trocar de desenho (de duas colunas para uma, ao girar o celular), a caixa **vazia** ficava com 160px. O resize media antes de a tela mudar: o "Mensagem" do placeholder quebrava letra por letra numa coluna estreita, e nada media de novo. | Vazio, o campo volta a 1 linha sem medir. Um `ResizeObserver` mede de novo quando a **largura** do campo muda. | `Conversa.tsx` (`ajustarCampo`) |

### Novidades
A janela de **escolher conversas** (`Encaminhar.tsx`) agora serve para os itens 4, 5 e 6:
- tocar numa conversa **marca com ✓**; antes, tocar já enviava;
- as escolhidas viram **chips** no topo, e o ✕ do chip tira a conversa;
- **até 5** de uma vez, como no WhatsApp e no Discord;
- um botão só, **"Enviar (N)"**.

| # | O quê | Como ficou | Onde |
|---|---|---|---|
| 4 | Encaminhar para até 5 | Mostra "3 de 5 escolhidas". Com 5, as outras apagam e tocar numa delas avisa "Dá para mandar para até 5 conversas de uma vez.". A **nota (opcional)** vai como uma mensagem logo depois. O aviso diz "Encaminhada para Ana" ou "Encaminhada para 3 conversas". **Se alguma falha**, a janela fica aberta, diz "Não foi para Bia. Tente de novo." e deixa marcada só a que falhou. As outras não recebem duas vezes. | `Encaminhar.tsx`, `Conversa.tsx` (`encaminhar`) |
| 5 | Enviar para várias | Em "Nova conversa", a opção **"Enviar para várias"**: escreve uma vez e a mensagem vai **separada** para cada conversa escolhida (até 5). Não cria grupo. O aviso diz "Enviada para N conversas". | `NovaConversa.tsx`, `Mensagens.tsx`, `Encaminhar.tsx` (`comTexto`) |
| 6 | Selecionar várias mensagens | Segurar (ou ⋯) → **Selecionar**, depois tocar em outras para marcar ou desmarcar (com bolinha ✓ e faixa ciano). A barra de baixo troca o campo e mostra "N selecionadas" e três botões. **Encaminhar** manda as mensagens na ordem da conversa para até 5. **Copiar** junta os textos, com o nome de quem falou quando são duas pessoas ou mais. **Apagar** só aparece quando todas são minhas; ele pergunta "Apagar N mensagens?" e oferece Para todos / Para mim. Esc ou ✕ saem; sem nenhuma marcada, sai sozinho. No celular os botões são só ícone; o nome aparece a partir de 640px. | `Conversa.tsx` |
| 10 | Arrastar e colar arquivo | Arrastar um arquivo para cima da conversa mostra a faixa **"Solte aqui para enviar"**, e soltar anexa. **Ctrl+V** com um arquivo copiado também anexa. Continua indo só PDF: o que não é PDF é avisado ("Por aqui vai PDF: foto.png ficou de fora."). Arrastar texto não mostra a faixa. | `Conversa.tsx` (`temArquivos`) |
| 11 | Atalhos | **Ctrl+K** vai para a busca de conversas. **Alt+↑/↓** abre a conversa de cima ou de baixo, na ordem da lista. **Ctrl+/** abre a lista de atalhos (Esc fecha). No Mac, aparece ⌘. Com uma janela aberta, os atalhos ficam com ela. | `Atalhos.tsx`, `Mensagens.tsx`, `ListaConversas.tsx` (`data-linha-conversa`) |

## Testes automáticos
`components/mensagens/Mensagens.991.test.tsx`: **24 testes**.
- **Achado 1:**
  - as Mensagens perguntam por `QUERY_CELULAR`;
  - no celular fica só a conversa, e o ‹ volta para a lista.
- **Achado 2:**
  - pede `navigationUI: "hide"`;
  - no iPhone, ou sem toque, devolve false sem quebrar;
  - sair da tela cheia só quando está nela;
  - na página: o botão fica no alto, some em 3 s, volta com um toque no alto (sem bloquear) e tem o `fullscreenchange`;
  - a dica existe nos 7 idiomas.
- **Achado 3:**
  - vazio volta a 1 linha, mesmo depois de um resize;
  - mede de novo quando a largura muda (`ResizeObserver`).
- **Item 4:**
  - marcar não envia;
  - chips e contagem;
  - "Enviar (2)" com a nota no fim;
  - limite de 5, com o aviso e o ✕ do chip;
  - falha numa: diz qual e reenvia só ela;
  - os textos.
- **Item 5:** Nova conversa → Enviar para várias → 2 conversas, cada uma com 1 mensagem.
- **Item 6:**
  - selecionar e copiar com os nomes;
  - Apagar só com as minhas (2 DELETEs) e Esc;
  - encaminhar 2 mensagens na ordem.
- **Item 10:**
  - a faixa ao arrastar, e soltar anexa;
  - arrastar texto não mostra a faixa;
  - Ctrl+V com arquivo.
- **Item 11:**
  - Ctrl+K;
  - Alt+↓ e Alt+↑;
  - Ctrl+/ e Esc;
  - ⌘ no Mac.

Ajustados:
- `Mensagens.988.test.tsx` (encaminhar agora pede "Enviar (1)");
- `components/estudo/deitado.947pr2.test.tsx` (o pé do Foco não guarda mais 64px).

> Os toques, o arrastar e a tela cheia aqui são **simulados** (jsdom). Eles provam a lógica, não o aparelho. O teste de verdade está abaixo.

## Como testar (depois do deploy)
Em https://zaeon.com.br/research-lab?tab=mensagens

### Notebook
1. **Encaminhar para 2:**
   - ⋯ numa mensagem → Encaminhar → marque 2 conversas;
   - escreva uma nota → "Enviar (2)";
   - o aviso diz "Encaminhada para 2 conversas", e nas duas aparecem a mensagem e a nota.
2. **Limite:** marque 5. As outras ficam apagadas, e tocar numa delas mostra o aviso amarelo.
3. **Enviar para várias:**
   - Nova conversa → Enviar para várias;
   - escreva e marque 2 → Enviar;
   - cada conversa recebe a mensagem separada.
4. **Selecionar:**
   - ⋯ → Selecionar e marque mais 2;
   - Copiar e cole num bloco de notas;
   - com só as minhas marcadas: Apagar → Para mim.
5. **Arrastar:**
   - arraste um PDF do Explorador para cima da conversa: aparece "Solte aqui para enviar";
   - solte: o PDF sobe.
   - Arraste uma imagem: aparece o aviso de que vai só PDF.
6. **Colar:** copie um PDF no Explorador (Ctrl+C) e dê Ctrl+V no campo.
7. **Atalhos:**
   - Ctrl+K: o cursor vai para a busca;
   - Alt+↓ / Alt+↑ trocam de conversa;
   - Ctrl+/ abre a lista de atalhos.
8. Claro e escuro; 1366×768 e 375px.

### Celular (Android)
1. **Deitado:**
   - abra uma conversa e deite o celular: fica só a conversa, sem a lista ao lado;
   - o ‹ e o ◀ voltam para a lista.
2. **Foco:**
   - ative o Foco: somem a hora e os botões do Android;
   - o "Sair do foco" aparece no alto, no meio, com a dica, e some em ~3 s;
   - toque no topo: ele volta;
   - deslize da borda de baixo: os botões do Android aparecem;
   - o botão de enviar fica livre.
3. **Sair do Foco:** pelo botão, pelo ◀, ou saindo da tela cheia pelo sistema. Nos três casos o Foco desliga.
4. **Campo vazio:** com a conversa aberta, gire o celular de deitado para em pé com o campo vazio. A caixa fica com 1 linha.
5. **Selecionar:** segure uma mensagem → Selecionar. A barra embaixo mostra só os ícones.

### iPhone (se tiver)
- Foco: não fica em tela cheia (o Safari não deixa). O "Sair do foco" no alto some sozinho e volta tocando no topo.

## Resultado
_(preencher depois do teste em produção)_
