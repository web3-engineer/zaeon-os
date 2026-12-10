# Testes — #947 PR 1: "Em grupo" fácil de achar, celular deitado e acabamentos

Card #947 (Sala de Estudos), **PR 1**: itens 1 e 3 a 7. O item 2 (tema claro) vai no PR 2.
Origem: o teste do #934 e do #936 em produção e a auditoria de front de 09/12 (Antigravity), conferidos pela Giulia.

## O que muda

### 1. Abas "Meus estudos | Em grupo (N)" no topo da lista
Antes, o "Em grupo" (boards e salas coletivas) ficava **embaixo de todos os estudos**: com 10+ estudos, era preciso rolar tudo para achar o board.
Agora a lista grande tem duas abas no topo. "Meus estudos" vem aberta, "Em grupo (N)" mostra quantos tem, e um clique troca de uma para a outra. Pelo teclado, as setas e Home/End trocam a aba e levam o foco ([padrão de abas da WAI-ARIA](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/)).
A **barra lateral não muda**: os estudos e, embaixo, o "Em grupo".

### 3. Celular deitado (844×390)
- **Estudo aberto:** com o celular deitado (tela baixa e de toque, o mesmo critério do laboratório), o cabeçalho, a barra do passo e as abas dos arquivos ficam mais finos. Os botões dessas três barras têm 32 px; no resto do toque continuam com 40. Isso devolve ~45 px de leitura, de ~100 para ~145 px. O mínimo da [WCAG 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) é 24 px.
- **Fórum, botão "Conversa" cortado:** fica **para testar no celular**. A faixa da Conversa é do fórum, e pelo código não deu para achar o que empurra ela para baixo da barra de baixo. Precisa de um print do celular de verdade com o PR.

### 4. Código do convite sai do endereço
Abrir um link de board (`...&board=<id>&convite=<código>`) abre o board, e o `convite=` é apagado da barra de endereço. Isso evita que o código vá junto quando a pessoa copia o endereço. O `board=` fica, então um F5 reabre o board, porque quem entrou pelo convite já é membro.

### 5. Botões pequenos no celular
O "⋯" de ações do estudo e o "×" de fechar o arquivo passaram de 40 para **44 px de toque** (o tamanho do iOS). O desenho continua pequeno.

### 6. Board não pisca vazio
Enquanto o board não chega, aparece só "Carregando o board…". Antes, a grade vazia em 85% aparecia um instante antes dos cards ou do fórum. O enquadramento dos cards também passou a ser feito **antes** da tela pintar, então o board não aparece em 85% e depois pula.

### 7. Acabamentos
- O leitor de tela lia "Largura d árvore" e "Tamanho d conversa". Agora lê "Largura da árvore", "Largura da conversa", "Tamanho da árvore" e "Tamanho da conversa".
- O estudo aberto tinha um `<main>` dentro do `<main>` do laboratório, e só pode haver um. Virou uma região com o nome "Arquivo aberto".

## Para o `@web3-engineer`
- `components/estudos/BoardEstudos.tsx` (board e fórum): o "Carregando o board…" e o enquadramento antes de pintar (`useLayoutEffect`).
- `app/workstation/student/StudyRoomContent.tsx`: apaga o `convite` do endereço depois de ler (`lib/estudos/linkDoBoard.ts`, novo).
- O resto é da Sala (`components/estudo/`).

## Como testar (produção, depois do deploy)
1. **1440×900 e 1366×657:** a lista mostra as abas "Meus estudos | Em grupo (1)". "Em grupo" mostra só os boards, e "Meus estudos" volta aos estudos. Nada de "EM GRUPO" no fim da lista.
2. **Teclado:** Tab até a aba e use → / ← para trocar.
3. **Barra lateral:** continua com os estudos e o "Em grupo" embaixo, sem abas.
4. **Link de board:** abrir o link de leitura. O board abre e a barra de endereço fica sem `convite=`. F5 reabre o mesmo board.
5. **Abrir um board:** aparece "Carregando o board…" e depois os cards já enquadrados, sem piscar a grade vazia.
6. **Celular deitado (844×390):** com o estudo aberto, as três barras de cima ficam finas e o texto do arquivo aparece. Tirar um print do fórum para ver o botão "Conversa".
7. **Celular em pé (375×812):** "⋯" do estudo e "×" do arquivo fáceis de tocar; o resto igual a hoje.

## Testes automáticos
- `components/estudo/SalaEstudos.test.tsx`: as abas, a contagem, o clique, o teclado e a barra lateral sem abas. Os testes do "Em grupo" agora abrem a aba antes.
- `app/workstation/student/StudyRoomContent.test.tsx` e `lib/estudos/linkDoBoard.test.ts`: o board abre com o código, e o código sai do endereço (o `board=` e o `#` ficam).
- `components/estudos/BoardEstudos.947.test.tsx`: carregando, sem grade nem board vazio; erro; board que chegou.
- `components/estudo/Paineis.test.tsx`: "Largura da árvore", "Largura da conversa" e "Tamanho da conversa".
- `components/estudo/estilo.947.test.tsx`: as regras de 44 px e de 32 px (a de 32 vem depois e ganha) e onde elas são usadas.

Suíte inteira (Windows, 09/12): 1025 arquivos passaram, 30 falharam e 3 foram pulados (testes: 9931 passaram, 74 falharam, 131 pulados). Nenhuma falha é da Sala, do board ou do StudyRoomContent.
- 26 são as falhas conhecidas do Windows (caminho de arquivo e quebra de linha).
- 4 são da vitrine (`vitrine`, `vitrineSkills`, `moduloDoItem` e `desbloqueioEstudo`). Elas leem o catálogo de skills do disco e falham igual na `main` sem este PR, conferido com `git stash`.

`tsc` limpo.

## Revisão do PR (Sourcery)

- **Convite:** o código só sai do endereço **depois que o board abriu**. Se abrir falhar, um F5 ainda tem o código para tentar de novo. No modo de desenvolvimento, que roda a leitura do endereço duas vezes, a segunda leitura também acha o código.
- **"Em grupo (N)"** espera os boards **e** as salas coletivas. Antes, se os boards chegassem primeiro, a aba contava só eles.
- **Abas:** os dois painéis ficam na página, e o da outra aba fica escondido. Assim o `aria-controls` de cada aba aponta para algo que existe.
- **Celular deitado:** "Compartilhar" e "Conversa" do cabeçalho ganharam o alvo de toque (`z-alvo`): 32 px deitado e 40 em pé.
- **Testes:** a regra do celular deitado confere que os botões das três barras têm o `z-alvo`. Tem teste novo do convite em `useBoardEstudos.947.test.tsx` e das abas e do "Em grupo" em `SalaEstudos.test.tsx`.
- **Ficou de fora** o aviso de "Carregando o board…" que pode ficar para sempre se o servidor nunca responder. Já era assim antes do PR (com a grade vazia no lugar do aviso), e o tempo limite das chamadas do board é outro assunto.
