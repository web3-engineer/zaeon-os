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
### Produção — notebook 1366×768 (20/12, deploy do merge 285e02af)
| Item | Resultado |
|---|---|
| 11 Atalhos | ✅ Ctrl+/ abre a lista (9 atalhos) e Esc fecha; Ctrl+K põe o cursor na busca; Alt+↓ abriu a 1ª conversa e depois a de baixo, Alt+↑ voltou; o cursor vai para o campo |
| 3 Campo vazio | ✅ depois de enviar, o campo volta a 46px (1 linha) |
| 6 Selecionar | ✅ ⋯ → Selecionar, tocar em outra marca: "2 selecionadas", o campo some, a barra mostra Encaminhar / Copiar / Apagar. Apagar → "Apagar 2 mensagens?" → Para todos: as duas viraram "Mensagem apagada" |
| 6 Copiar | ✅ (Giulia, notebook, Firefox) 2 mensagens da mesma pessoa num grupo → colou "ok" e "teste", uma por linha, sem nome (é uma pessoa só). Apagar não apareceu (não eram dela), como devia. No navegador de teste o copiar é bloqueado. |
| 4 Encaminhar | ✅ das selecionadas: "2 mensagens", ✓ ao tocar (não envia), chips com ✕, "2 de 5 escolhidas", nota e "Enviar (2)". Fechei sem enviar, para não mandar mensagem a grupos e agentes. Esc fecha a janela e a seleção continua. |
| 5 Enviar para várias | ✅ Nova conversa → Enviar para várias: o botão fica desligado sem texto; escrevi, marquei 1 conversa ("Enviar (1)") e a mensagem chegou **uma vez**; a janela fechou |
| 10 Arrastar | ✅ arrastar um arquivo mostra "Solte aqui para enviar"; soltar uma imagem avisa "Por aqui vai PDF: foto.png ficou de fora." | **Giulia arrastou um PDF de verdade do Explorador**: subiu e ficou "📎 … .pdf · pronto" em cima do campo, esperando o ➤ |
| 10 Colar | ✅ (Giulia, navegador do app) Ctrl+C num PDF no Explorador → Ctrl+V no campo: "📎 … .pdf · pronto" em cima do campo, e o campo continuou vazio |

### Produção — 375×812 (simulado no navegador de teste, não é celular de verdade)
| Item | Resultado |
|---|---|
| 1 | ✅ com a conversa aberta, a lista some |
| 6 | ✅ a barra da seleção cabe (só ícones de 40px, sem rolar para o lado) |
| 2 | ✅ "Sair do foco" no alto, no meio (8px do topo); some em 3 s; um toque no alto traz de volta; não encosta no botão de enviar; o botão sai do Foco. A tela cheia não ligou no navegador de teste — **só dá para ver no Android** |

### Produção — Android deitado (Giulia, Chrome)
| Item | Resultado |
|---|---|
| 1 | ✅ deitado fica só a conversa, de ponta a ponta, sem a lista ao lado; a barra de baixo some. O ◀ do Android volta para a lista e continua nas Mensagens. |
| 3 | ✅ girou de deitado para em pé com o campo vazio: a caixa ficou com 1 linha ("Mensagem", baixinha) |
| Foco | ✅ em pé, Foco liga a tela cheia: somem a hora e os botões do Android; a pílula some sozinha. Deslizando da borda, as barras voltam por cima e a pílula "Sair do foco" aparece com a dica. |
| Foco (conversa) | ✅ tocar no alto traz a pílula de volta. Conversa aberta no Foco ocupa a tela inteira: topo (‹, nome) e campo à vista, ➤ livre. O aviso de saída do próprio Chrome aparece embaixo ao entrar e some sozinho. |
| Sair do Foco | ✅ pelo botão "Sair do foco" e pelo ◀ do Android (deslizando da borda): o Foco desliga, voltam a barra do Chrome, a hora e o cabeçalho do ZAEON, e a conversa continua aberta (o ◀ só sai da tela cheia, não volta para a lista). Ao sair, o campo fica cortado embaixo: é o achado G. |
| Seleção (celular) | ✅ segurar → Selecionar → tocar em outra: ✓ nas duas, faixa nas linhas, "Mensagem apagada" fica sem círculo. Barra "2 selecionadas" com ✕, encaminhar e copiar só em ícone, cabendo na tela; sem Apagar porque as duas são da outra pessoa. |

### Achados (só anotados)
- **A.** Apagar várias vai **uma de cada vez**: a 2ª some uns 2 s depois da 1ª. Dá para mandar todas juntas.
- **B.** Quando aparece, o "Sair do foco" fica **por cima do nome da conversa** no topo, por 3 s.
- **C.** Na janela de escolher conversas, o leitor de tela lê o grupo como "Aura Meu escritório" (a foto do agente dentro do grupo entra no nome).
- **E.** (achado da Giulia) **Alt+↑/↓ não funciona quando a lista não está na tela**: janela estreita (menos de 768px) ou celular, com uma conversa aberta. O atalho procura as conversas nos botões da lista; sem a lista na tela, não acha nenhuma e não faz nada. Conferido em produção a 700px: na GIULIA, Alt+↓ não troca. A 1366px funciona. Ideia: andar pela ordem da lista guardada (a mesma que a lista mostra), e não pelos botões na tela.
- **F.** (achado da Giulia) **O PDF enviado não dá para abrir.** A mensagem leva só o nome ("📎 arquivo.pdf") e, sem texto, o pedido "Leia o que anexei e me diga os pontos principais.". O arquivo vai para a base da própria pessoa que mandou (`/api/rag/minha-base`), feita para os agentes lerem. Numa conversa com **pessoa ou grupo**, quem recebe não consegue abrir o PDF, e o pedido padrão só faz sentido para agente. Já era assim desde a tela das Mensagens (28/11); a #991 só abriu mais caminhos para anexar. Corrigir precisa do servidor: guardar o arquivo para a conversa e mandar um link.
- **G.** (achado da Giulia, Android deitado) **A conversa é mais alta que a tela e a página inteira rola.** Ao abrir, a conversa fica no fim: o topo (‹, nome, busca) some debaixo da barra do ZAEON, e só aparece rolando para cima. Aí o campo de escrever fica cortado embaixo. **Acontece também em pé depois de girar e ao sair do Foco**: o campo aparece, mas o topo fica debaixo da barra do ZAEON. A conversa devia caber certinho na altura que sobra (topo e campo sempre à vista, só as mensagens rolam).
- **H.** (Android, Foco) A dica "Deslize da borda…" é um balão **claro** no tema escuro, solto embaixo da pílula e por cima de "Seus agentes"; destoa do design da Zaeon. O Chrome já mostra o próprio aviso de como sair ao mesmo tempo, então a nossa dica repete o assunto. Escolha da Giulia: dica dentro da pílula, linha menor (Opção 1).
- **D.** O aviso "Enviada para…" dura 2,5 s, um pouco curto para quem enviou e olhou para a conversa.

### Falta (no aparelho)
- Notebook: encaminhar para 2 conversas de verdade.

---

# PR 2 — salvar, @menção, enquete, PDF que abre e os achados do teste da PR 1

## O que mudou

### Novidades
- **7. Salvar.** "Salvar" no menu da mensagem (🔖 pequeno ao lado da hora). O 🔖 ao lado do lápis, na lista, abre **Salvas**: quem escreveu, de que conversa veio, o trecho e a hora. Tocar abre a conversa e vai até a mensagem (pisca a borda). O 🔖− tira dos salvos. Só a pessoa vê os salvos dela: quem salvou não vai no aviso ao vivo nem para os outros.
- **8. @menção no grupo.** Digitar "@" abre a lista do grupo (pessoas e agentes), filtrando pelo que vem depois. ↑/↓ escolhe, Enter ou Tab põe "@Nome " e Esc fecha. O @Nome fica em destaque na bolha. Quem foi marcado vê o "@" na lista e conta no selo **mesmo com o grupo silenciado**. @agente continua chamando o agente.
- **9. Enquete no grupo.** No grupo, o clipe abre "PDF" e "Enquete". A enquete tem pergunta e de 2 a 10 opções (sem repetir). Tocar numa opção vota; tocar de novo tira; outra troca. A barra e a porcentagem mudam na hora, e os outros veem ao vivo. Nenhum agente responde à enquete.
- **13. PDF que abre.** Com pessoa e no grupo, o PDF sobe para a própria conversa (fica no banco, preso a ela; só quem lê a conversa abre).
  - Antes de enviar: um cartão por arquivo com a barrinha "Subindo… 62%", "✓ Pronto · 469 KB", o erro com "Tentar de novo" e o ✕.
  - Na conversa: a prévia da 1ª página, o nome e "3 páginas · 469 KB". Tocar abre e o ⤓ baixa.
  - O que se escreve vira legenda. Sem legenda, vai só o PDF, sem o "Leia o que anexei…" e sem resposta de agente.
  - Na conversa com agente, continua indo para a base dele (é lá que ele lê).

### Achados corrigidos
- **12 (E).** Alt+↑/↓ anda pela ordem da lista guardada, não pelos botões na tela. Funciona com a janela estreita e no celular com a conversa aberta.
- **14 (G).** A página tinha `h-screen h-[100dvh]`, e no CSS gerado a `h-screen` (100vh) vinha depois e vencia. No Chrome do Android, 100vh conta a tela sem a barra de endereço: a página ficava ~56px mais alta que o que se vê. Agora a altura 100dvh vai no estilo (sempre vence); um navegador sem dvh fica com a classe.
- **15 (H).** A dica "Deslize da borda…" foi para dentro da pílula, numa linha menor e cinza, e some junto.
- **16 (A).** Apagar várias manda tudo num pedido só (`POST /api/canal/[id]/apagar-varias`). Para todos: se alguma não pode, nenhuma é apagada.
- **17 (B).** A pílula ficou mais baixa e colada no alto. Enquanto ela aparece, a tela do Foco desce a altura dela, e o cabeçalho da conversa não fica coberto.
- **18 (C).** A foto da linha (com o agente dentro do grupo) saiu do que o leitor de tela lê. O "online" vai no fim do nome.
- **19 (D).** Os avisos curtos ("Encaminhada para…", "Salva para revisar", "2 mensagens apagadas") ficam 4,5 s e não somem com o mouse ou o dedo em cima.

### Banco (sem db push)
Campos novos em `canal_mensagens`, todos opcionais ou vazios por padrão:
- `salvaPor`;
- `mencionados`;
- `enquete`;
- `anexos`.

Os PDFs ficam no balde GridFS `mensagem_anexos`. Reverter o código não perde nada.

## Testes automáticos (PR 2)
- `components/mensagens/Mensagens.991pr2.test.tsx` (23):
  - salvar, Salvas e "ir até ela";
  - @ (lista, teclado, envio, destaque, "@" na lista silenciada);
  - enquete (criar, votar, tirar);
  - PDF (bandeja, erro, tentar de novo, cartão que abre e baixa);
  - Alt+↓ no celular;
  - leitor de tela;
  - aviso que pausa;
  - a página (100dvh, dica, tela que desce).
- `app/api/canal/[id]/rotas.991pr2.test.ts` (14):
  - apagar várias, salvar e a lista das salvas, enquete e voto;
  - subir e abrir o PDF: só PDF de verdade; nome com acento; só quem lê a conversa.
- `app/api/canal/[id]/mensagem/route.991pr2.test.ts` (6): @pessoa (só quem é da conversa e com o @ no texto), PDF só desta conversa e de quem manda, sem legenda sem agente, no máximo 5.
- Ajustados:
  - `Mensagens.991.test.tsx`: apagar várias num pedido só, Alt pela lista, pílula a 4px;
  - `app/api/mensagens/route*.test.ts`: a contagem de menções.

**Não dá para provar aqui:**
- a prévia da 1ª página do PDF (o pdf.js desenhando);
- a subida de verdade de um arquivo;
- o Chrome do Android com a barra de endereço;
- o toque de verdade.

Isso fica no teste depois do deploy.

## Como testar a PR 2 (depois do deploy)
### Notebook
1. **Salvar:** numa mensagem, menu → Salvar. Aparece "Salva para revisar" e o 🔖 ao lado da hora. Na lista, 🔖 ao lado do lápis → a mensagem está lá → tocar leva até ela.
2. **@:** num grupo, digitar "@" → a lista; escolher com ↓ e Enter → enviar. O @Nome fica em destaque. Na outra conta, com o grupo silenciado, aparece o "@" na lista.
3. **Enquete:** no grupo, clipe → Enquete → pergunta e 3 opções → votar, trocar e tirar. A outra conta vê mudar sem recarregar.
4. **PDF:** numa conversa com pessoa, anexar um PDF (clipe, arrastar ou Ctrl+V). Cartão com barrinha → ✓ Pronto → enviar sem texto. A bolha mostra a prévia, as páginas e o tamanho. Tocar abre; ⤓ baixa. A outra conta também abre.
5. **Apagar várias:** selecionar 3 minhas → Apagar → Para todos. Somem juntas.
6. **Alt+↓** com a janela estreita (menos de 768px) e uma conversa aberta: troca de conversa.
7. **Aviso:** encaminhar e deixar o mouse em cima do "Encaminhada para…": não some.

### Celular (Android)
1. **Deitado e em pé (depois de girar):** a conversa cabe. O topo (‹, nome) e o campo ficam à vista; a página não rola, só as mensagens.
2. **Ao sair do Foco:** o mesmo, o campo inteiro.
3. **Foco em tela cheia:** a pílula "Sair do foco" com a dica dentro, em cinza. Enquanto ela aparece, a conversa desce e o nome não fica coberto.
4. **PDF:** tocar no cartão abre o PDF no aparelho.

## Resultado (PR 2)
### Deploy (24/12, merge 48d6b71c)
A 1ª rodada passou do limite de 25 min do SSH (`command_timeout` no `deploy.yml`) e foi cortada logo depois de recriar o container do site: o site respondeu 502 até a 2ª rodada. A 2ª terminou às 12:42 e o site voltou. O limite continua apertado: o deploy anterior já tinha levado 25 min.

### Produção — notebook 1366×768
| Item | Resultado |
|---|---|
| 7 Salvar | ✅ menu → Salvar: aviso e 🔖 ao lado da hora. Em Salvas: "Você · com …", o trecho e "Ir até ela". Saindo de outra conversa, tocar abriu a conversa certa com a mensagem na tela. "Tirar dos salvos" esvaziou a lista. Ver achado J. |
| 8 @menção | ✅ "@" abre a lista; ↓ e Enter põem "@Aura "; o nome fica em destaque e a Aura respondeu. **Falta:** marcar uma pessoa e ver o "@" na outra conta com o grupo silenciado. |
| 9 Enquete | ✅ clipe → PDF / Enquete; "Enviar enquete" desligado até preencher; 3 opções; votar, trocar e tirar o voto batem com o servidor. **Falta:** ver mudar ao vivo em outra conta. |
| 13 PDF | ❌ **abrir, baixar e a prévia não funcionam (achado I).** ✅ colar (simulado), subir, "✓ Pronto · 1 KB", enviar sem legenda, o cartão com o nome com acento e "2 páginas · 1 KB". |
| 16 Apagar várias | ✅ 3 mensagens minhas → Para todos: sumiram juntas; aviso "3 mensagens apagadas" |
| 18 Leitor de tela | ✅ o nome da linha do grupo começa por "Meu escritório", sem o agente; "online" vem depois do nome da pessoa |
| 19 Aviso | ✅ com o mouse em cima (simulado) continuou depois de 7 s; sumiu 4,5 s depois de tirar |

### Produção — 375×812 (simulado, não é celular de verdade)
| Item | Resultado |
|---|---|
| 12 Alt+↑/↓ | ✅ com a conversa aberta e a lista fora da tela, trocou de conversa e voltou |
| 14 Altura | ✅ a página não rola e o campo fica à vista. A barra de endereço do Android só dá para ver **no aparelho** |
| 17 Pílula | ✅ a pílula vai de 4 a 44px e o cabeçalho desce para 57px; em menos de 4 s ela some e o cabeçalho sobe |
| 15 Dica | não apareceu: a tela cheia não liga no navegador de teste. **Só no Android** |

### Achados da PR 2 (só anotados)
- **I. (grave) O PDF não abre nem baixa: erro 500.** Acontece com qualquer nome. O arquivo sobe e fica guardado; quem falha é a rota de abrir. Em `lib/mensagens/anexosServidor.ts`, o `Readable` vem de `await import("node:stream")`. O empacotador do Next não copia os itens de um módulo que é uma função (é o caso do `node:stream`), então o `Readable` chega vazio e o `Readable.toWeb` quebra. Reproduzi essa regra do empacotador no Node; não vi o log do servidor. Os testes não pegaram porque trocam o `abrirAnexo` por um falso. Conserto: `import { Readable } from "node:stream"` no alto do arquivo, como `app/api/ai/scholar/pdf/route.ts` já faz. Os PDFs já enviados devem voltar a abrir sem reenviar.
- **J.** Tirar dos salvos pela lista não tira o 🔖 da bolha da conversa aberta; só some ao reabrir.
- **K.** A conversa não acompanha o fim quando algo cresce embaixo: ao anexar o PDF, a última mensagem ficou 65px escondida atrás da bandeja; com o primeiro voto, o pé da enquete ficou cortado.
- **L.** (Giulia) O marcador de mensagem salva chama atenção demais: na mensagem é cheio e branco, e na lista o botão tem borda e fundo, disputando com o lápis. Escolha dela (Opção 1): na mensagem, só o contorno, menor (10px) e mais apagado, ao lado da hora; na lista, o botão sem borda e sem fundo.
- **M.** Só as últimas 60 mensagens aparecem: não há como chegar nas mais antigas, e a busca só olha essas 60.
- **N.** Encaminhar um PDF manda só o nome dele; encaminhar uma enquete manda só a pergunta.
- **O.** "Editar" aparece na enquete e no PDF; na enquete, editar não muda o cartão.

M, N e O foram vistos no código, não na tela. Todos os achados (I a O) foram para o #998 (`docs/TESTES_MENSAGENS_998.md`).

### Falta (PR 2)
- Android: 13 (depois do conserto), 14, 15 e 17.
- Duas contas: @ em grupo silenciado, votos ao vivo e abrir o PDF do outro lado (depois do conserto).
