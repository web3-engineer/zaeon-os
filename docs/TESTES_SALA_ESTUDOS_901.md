# Testes do #901 — board da Sala de Estudos mais claro

Os 16 itens do card #901 (01 a 11 da leitura do código; 12 a 16 dos testes em produção de 01/12), no board atual da Sala de Estudos (`components/estudos/`, "Abrir board compartilhado"). Vale para todo mundo, **sem flag**.

## O que muda

### Confusão e perda de trabalho
- **01. Número do card fixo:** o número do carimbo ("N-02") agora é contado **por tipo** (E-01, N-01, Q-01…) e fica gravado no card (campo opcional `num`). Apagar um card não muda o número dos outros. Os cards antigos e os que o servidor gera não têm `num`: ganham, na ordem do quadro, o menor número livre do tipo, sem repetir um gravado.
- **02. Card novo sem empilhar:** "+ Estudo", "+ Nota" e "+ Pergunta" criam no centro da tela. Se já tem um card ali, o novo desce 32 px na diagonal, até achar um lugar livre.
- **03. Ver tudo:** botão no controle de zoom. Todos os cards cabem na tela (largura e altura), em qualquer tela.
- **04. Erro que fica:** a falha do "Gerar percurso" ou da "Resposta certeira" aparece numa caixa (13 px) que **não some sozinha**, com "Tentar de novo" (repete o mesmo pedido) e "✕" (fecha).

- **12. Menu "Link" que fecha:** era um `<details>`, que só fechava clicando de novo em "Link". Agora fecha ao clicar fora (inclusive num card), com Esc e depois de copiar. (`MenuLink.tsx`, `fecharFora.ts`.)
- **13. Passos gerados sem sobreposição:** a altura que o servidor estima para cada passo (`alturaEstimada`, `lib/estudos/harness.ts`) agora conta a fileira de botões (`ALTURA_ACOES`: 66 px no passo e na pergunta, 34 px na confirmação). Vale para os passos gerados daqui pra frente; os que já estão sobrepostos continuam onde estão.
- **14. Copiar link:** ao clicar aparece "Gerando link…" na hora e os dois botões travam até terminar (antes, cada clique criava um link novo). Se o navegador recusar a cópia, o link aparece inteiro num campo selecionável com o botão "Copiar", e o aviso fica até fechar.

### Pessoas e convite
- **05. Quem está no board:** "Pessoas" mostra a lista de quem está no board, com foto ou iniciais e o papel ("Dono", "Pode editar", "Pode ver"). Lê a rota `GET /api/estudos/board/:id/membros`, que já existia. Quem não é dono também vê a lista.
- **06. Convite:**
  - cada pessoa achada na busca tem foto ou iniciais, o curso e o código da conta (para diferenciar nomes iguais);
  - **clicar no nome não convida mais**: cada linha tem a permissão e o botão "Convidar";
  - a permissão já vem em **"Pode ver"** (o dono troca para "Pode editar" na linha);
  - quem já está no board aparece como "Já está no board".

- **15. De quem é o board:** quem abre o board de outra pessoa vê "Meus estudos — de Giulia" (o nome vem da lista de compartilhados ou de quem está no board), e o próprio board aparece como "Meus estudos (o meu)".

### Acessibilidade
- **07. Mover pelo teclado:** cada card recebe foco com Tab. Com o card em foco, as setas movem 20 px (com Shift, 100 px) e Enter abre a edição. O leitor de tela lê "nota N-01: título" e a dica das teclas. Quem só lê não move. (WCAG 2.2, 2.5.7.)
- **08. Letra mínima de 12 px:** carimbo, "o percursor está traçando…", fontes conferidas, profundidade, contagem, nome no cursor de quem está junto e "Salvo".
- **09. Dica do card vazio:** contraste de 3,15:1 para 5,47:1 (WCAG 1.4.3 pede 4,5:1). Em tela sem mouse aparece "toque no lápis para escrever"; com mouse, "duplo clique para escrever".

### Funcionalidade
- **10. Pergunta com Resposta certeira:** o card de Pergunta ganhou "Resposta certeira" (ação principal, em âmbar), "+ Especulação" e "+ Nota". A rota `gerar` já aceitava "resposta" em qualquer card.
- **16. Seletor de boards com o visual da Zaeon:** o `<select>` nativo (lista branca e azul do Windows) virou uma lista própria no estilo do menu "Link": "Meu board" e "Compartilhados comigo", ✓ no aberto. Teclado: ↓ abre, ↑ ↓ andam, Enter escolhe, Esc fecha. (`SeletorBoards.tsx`.)
- **11. Legenda:** ganhou a Pergunta (rosa). No celular, o controle de zoom fica à direita (o "← blueprints" ocupa a esquerda) e tem um botão "?" que abre e fecha a legenda.

## Para o Martinez

- **Área:** Sala de Estudos, board atual (`components/estudos/BoardEstudos.tsx`, `ConvitesBoard.tsx`, `MenuLink.tsx`, `SeletorBoards.tsx`) e `lib/estudos/board.ts` e `harness.ts`.
- **Nenhuma rota nova e nenhuma mudança no banco** (os cards são JSON). Dois pontos de servidor: `sanitizarCard` passou a **aceitar o campo opcional `num`** (inteiro de 1 a 999; sem isso o campo seria descartado ao salvar) e `alturaEstimada` passou a contar a fileira de botões dos passos gerados (item 13).
- **Limite conhecido do item 01:** duas pessoas criando um card do mesmo tipo no mesmo segundo podem gravar o mesmo `num`. Na tela isso não aparece repetido (`numerosDosCards` dá outro número ao segundo), mas esse segundo número pode mudar se o primeiro for apagado.
- **Fora deste PR:** remover alguém do board precisa de uma rota nova (`removerMembro` já existe em `lib/cartolina/cowork-store.ts`, mas nenhuma rota do board de estudos usa).

## Testes automáticos

- `lib/estudos/board.numero.test.ts` (9): o sanitizador guarda e limita o `num`; `aplicarOps` mantém; contagem por tipo; apagar não renumera; card sem `num` não repete um gravado; dois `num` iguais não aparecem iguais; próximo número; lugar livre e diagonal.
- `components/estudos/BoardEstudos.901.test.tsx` (10): número por tipo que não muda ao apagar; card novo com o próximo número; segundo card em outro lugar; "Ver tudo" põe os cards na tela; erro que fica depois de 10 s, "Tentar de novo" e "✕"; setas, Shift e Enter; leitor não move; os dois textos da dica; Pergunta com "Resposta certeira"; legenda com Pergunta e o botão do celular.
- `components/estudos/ConvitesBoard.901.test.tsx` (7): lista com os papéis; quem não é dono também vê; falha da lista com "Tentar de novo"; clicar no nome não convida e o padrão é "Pode ver"; curso, código e iniciais; "Já está no board"; iniciais.
- `components/estudos/ConvitesBoard.test.tsx`: atualizado para o botão "Convidar" da linha.
- `components/estudos/MenuLink.test.tsx` (5): fecha ao clicar fora (mesmo onde a propagação para) e com Esc; "Gerando link…" na hora, botões travados e um link só; copiado fecha o menu e o aviso some; cópia recusada mostra o campo inteiro com "Copiar"; sem link, avisa.
- `components/estudos/SeletorBoards.test.tsx` (7): o dono vê o título; a convidada vê "— de Giulia"; a lista com "(o meu)"; grupos e ✓; escolher abre; "(o meu)" volta para o próprio board; teclado; clicar fora fecha.
- `lib/estudos/harness.test.ts` (+1): a altura do passo conta os botões (o passo de 01/12 media ~185 px).
- **Suíte completa no Windows (01/12, 9 min 20 s):** 962 arquivos, 933 passaram, 3 pulados. Os 26 que falham são os mesmos de sempre no Windows (compose, skills, links simbólicos, caminhos); nenhuma falha nova.
- **`tsc`:** 0 erros. **Lint** nos arquivos mudados: 0 erros (1 aviso que já existia: o `<img>` dos avatares de quem está no board).

## Revisão do Sourcery no #903 (02/12)

Corrigido:
- **01:** apagar um card grava junto o número que os antigos do mesmo tipo (sem `num`) estão mostrando, e os cards que o servidor gera (passos, confirmações, especulações) já saem com `num`.
- **02:** o card novo procura o lugar livre mais perto pelo **retângulo** dos cards (com a altura medida), não só pelo canto: não encosta em nenhum.
- **03:** "Ver tudo" mede a altura real da barra de cima (que quebra em 2 linhas no celular) e pode ir abaixo de 25% de zoom quando precisa.
- **05 e 06:** a lista de "Quem está no board" é do board aberto (uma resposta atrasada de outro board é ignorada), tem prazo de 10 s com "Tentar de novo", e o "Convidar" só aparece depois que ela chega. A permissão escolhida volta para "Pode ver" ao trocar de board.
- **12 e 14:** Esc devolve o foco para o botão "Link". Se o pedido do link falhar (ou lançar erro), o menu fecha e aparece "Não consegui gerar o link agora. Tente de novo." (antes: "Só o dono do board convida.", que era falso para o dono, ou "Gerando link…" preso).
- Testes mais fortes: o do card novo confere que os retângulos não se encostam; o da dica do card vazio confere a regra `@media (hover:none)` na página.

Não mudou neste PR (precisa de servidor):
- **Gerar duas vezes** (pedido repetido ou resposta perdida) pode criar ramificações repetidas: a rota `gerar` não é idempotente. Já era assim antes do #901.
- **Duas pessoas criando o mesmo tipo no mesmo instante** podem gravar o mesmo `num`: só uma numeração no servidor resolve. A tela nunca mostra repetido.
- **Board com mais de 100 pessoas:** a rota `/membros` devolve no máximo 100; quem passar disso aparece para convidar e o servidor responde "Essa pessoa já participa do board".

## Verificado na prévia

- Não foi aberto no navegador. As telas de antes e depois estão nas imagens 01 a 11 do card #901.

## Como testar em produção

Abra **Laboratório → Sala de Estudos → Abrir board compartilhado**.

1. **01:** veja os números (E-01, N-01, N-02…). Apague a N-01 e espere 6 segundos: a N-02 continua N-02.
2. **02:** clique duas vezes em "Nota": as duas aparecem, uma um pouco abaixo da outra.
3. **03:** arraste o quadro para longe e dê zoom. Clique em **Ver tudo**: todos os cards voltam para a tela.
4. **04:** desligue a internet e clique em "Gerar percurso". O aviso fica. Ligue a internet e clique em **Tentar de novo**.
5. **05:** clique em **Pessoas**: aparece "Quem está no board", com o papel de cada um.
6. **06:** busque alguém: aparece a foto ou as iniciais, e a permissão já vem "Pode ver". Clicar no nome não convida; só o botão "Convidar".
7. **07:** com Tab, chegue num card e use as setas (e Shift + setas). Enter abre a edição.
8. **08 e 09:** os textos pequenos estão legíveis. No celular, um card vazio diz "toque no lápis para escrever".
9. **10:** crie uma Pergunta com um tema e clique em **Resposta certeira**.
10. **11:** no computador, a legenda mostra a Pergunta. No celular, o "?" ao lado do zoom abre a legenda.
11. **12:** abra "Link" e clique fora, num card ou aperte Esc: o menu fecha.
12. **13:** num estudo novo, clique em "Gerar percurso": os passos nascem um embaixo do outro, sem esconder os botões.
13. **14:** "Link → Copiar link de leitura": aparece "Gerando link…" na hora e depois "copiado". Cole numa janela anônima.
14. **15:** com a segunda conta, abra o link: o seletor mostra "Meus estudos — de Giulia".
15. **16:** abra o seletor de boards: a lista tem o visual da Zaeon, com "Meu board" e "Compartilhados comigo".

## Resultado dos testes

| Teste | Resultado |
|---|---|
| Testes automáticos do #901 | ✅ 01/12: 26 novos (9 + 10 + 7); 02/12: mais 13 (5 + 7 + 1) dos itens 12 a 16; os 14 arquivos de teste da Sala de Estudos: 83/83 |
| Suíte completa, `tsc` e lint | ✅ 01/12 e 02/12 (com os itens 12 a 16, 964 arquivos): nenhuma falha nova (só as 26 do Windows); `tsc` e lint sem erros |
| 01. Número fixo | ⏳ |
| 02. Card novo sem empilhar | ⏳ |
| 03. Ver tudo | ⏳ |
| 04. Erro que fica | ⏳ |
| 05. Quem está no board | ⏳ |
| 06. Convite | ⏳ |
| 07. Teclado | ⏳ |
| 08 e 09. Letras e dica | ⏳ |
| 10. Pergunta | ⏳ |
| 11. Legenda | ⏳ |
| 12. Menu Link que fecha | ⏳ |
| 13. Passos sem sobreposição | ⏳ |
| 14. Copiar link | ⏳ |
| 15. De quem é o board | ⏳ |
| 16. Seletor com o visual da Zaeon | ⏳ |
