# Testes — Sala de Estudos: tema claro e achados do celular (#947 PR 2)

Card: #947, PR 2. O PR 1 (#948) entregou as abas "Meus estudos | Em grupo", a barra fina com o celular deitado e os acabamentos. O teste do PR 1 num celular Android de verdade, em 10/12, achou os itens 8 a 14. Este PR corrige esses itens e faz o item 2, o tema claro.

## O que mudou

### Achados do celular (itens 8 a 14)

- **8. Conversa do board deitado:** em pé aparecia o painel com os balões e, deitado, só o campo. A causa não era o celular deitado: tocar em "Conversa" abria só a barra, e os balões ficavam atrás de um segundo toque no 💬, um ícone sem nome. Agora tocar em "Conversa" já mostra as mensagens. `components/estudos/ConversaDoBoard.tsx`.
- **14. Dois × na conversa:** fica um × por vez. Com as mensagens à vista, o × delas recolhe tudo. Escondendo as mensagens pelo 💬, o × da barra volta.
- **9. Conversa da foto por cima de tudo:** a janelinha media a altura pela tela inteira (`100vh - 80px`), mas fica presa no quadro da Sala, que tem blur e `translateZ(0)`. Deitado, o quadro tem cerca de 230 px, e a janelinha passava do topo dele, cortando a barra com o nome e o ×. Agora ela mede pelo quadro (`min(440px, 100% - 56px)`) e deixa o cabeçalho do estudo à vista. Em tela estreita, a largura também conta pelo quadro. `components/estudo/JanelasDeChat.tsx`.
- **10. Pouco espaço deitado:** com o celular deitado (tela baixa e de toque):
  - a barra de cima da Zaeon desce de 64 para 44 px e o logo encolhe (`components/main/navbar.tsx`);
  - o laboratório começa logo abaixo dela (46 px, ou 4 px no Foco) (`app/research-lab/page.tsx`);
  - na lista, o título "Estudos", o espaço em cima e as margens do quadro "Pronto para começar" ficam menores (`components/estudo/SalaEstudos.tsx`).
- **11. Barra do board alta deitado:** a barra do fórum desce de 60 para 44 px, com botões de 32 px de toque. É a mesma regra da barra fina do estudo aberto. `components/estudos/ForumEstudos.tsx`.
- **12. "Pronto para começar" espremido em pé:** o texto pede ao menos 18rem. Sem espaço, o botão desce para baixo do texto.
- **13. "Sair do foco" por cima da lista:** no Foco do celular, o pé da página fica livre para o botão (44 px mais 12 de margem).

### Tema claro (item 2)

- **Sala** (lista, estudo aberto, mapa, Compartilhar, Revisão e publicação, conversa da lição, janelinhas do chat):
  - a paleta `C` (`components/estudo/estilo.ts`) passa a ler variáveis do tema, e as cores do escuro de hoje ficam como reserva;
  - o claro está em `app/globals.css` e só vale dentro de `.z-tema` (as telas da Sala), com o app no claro;
  - no escuro, ou fora da Sala, nada muda.
- **Board e fórum** (prancheta "Ver como board", feed, conversa, seletor de boards e convites):
  - 257 classes de cor ganharam a versão clara, e a cor de hoje ficou em `dark:`;
  - as cores da prancheta (fundo, grade, fios, cards, sombras) e dos tipos de card leem variáveis (`ZB` e `COR`, em `components/estudos/estiloCards.ts`);
  - a transparência das cores dos tipos usa `color-mix`, porque "cor + 44" não funciona com variável.
- **Botões:**
  - âmbar: texto escuro nos dois temas;
  - âmbar como texto: escurece no claro, para dar para ler;
  - coral (Apagar): texto branco no claro.
- **Janelinhas do chat direto:** seguem o tema. Antes elas forçavam o escuro com a classe `dark`.

Contraste no claro, conferido em teste (WCAG 1.4.3 pede 4,5:1):

| Cor | No papel (#fff) | No fundo (#eef4fa) |
|---|---|---|
| tinta (texto) | 15,5:1 | 14,0:1 |
| suave | 6,7:1 | 6,3:1 |
| apagado | 4,9:1 | 4,6:1 |
| traço (ciano) | 5,4:1 | 4,8:1 |
| âmbar-texto | 5,2:1 | 4,7:1 |
| verde | 5,5:1 | 5,0:1 |
| coral | 6,3:1 | 5,7:1 |
| botão âmbar (texto escuro) | 8,7:1 | — |
| botão coral (texto branco) | 6,3:1 | — |

Os rótulos dos tipos de card no claro (estudo, percurso, confirmação, especulação, nota, pergunta e vídeo) também passam de 4,5:1 no card branco.

Conferido no navegador (Chromium): o desenho do mapa em SVG aceita a variável no `fill` (`var(--z-traco, #7fe0ff)`) e usa a cor do escuro quando ela não existe.

## Testes automáticos

- `components/estudos/ConversaDoBoard.test.tsx`:
  - tocar em "Conversa" já mostra as mensagens, com um × só, que recolhe tudo;
  - escondendo as mensagens pelo 💬, o × da barra volta.
- `components/estudos/ForumBoard.926.test.tsx`: o "Recolher" agora é o × das mensagens, e a faixa da Conversa tem a classe clara e a escura.
- `components/estudo/JanelasDeChat.test.tsx`:
  - a altura conta do quadro (100%), não da tela (vh);
  - a barra com o nome e o × aparece.
- `components/estudo/deitado.947pr2.test.tsx`:
  - celular deitado: barra da Zaeon de 44 px, início do laboratório, título e margens da lista, barra do fórum;
  - Foco: o pé livre para o "Sair do foco";
  - "Pronto para começar": o texto pede 18rem.
- `components/estudo/tema.947pr2.test.tsx`:
  - a paleta lê as variáveis com o escuro de reserva;
  - o claro só vale em `.z-tema` com o app no claro;
  - contraste ≥ 4,5:1 em todo texto e nos botões;
  - as telas ligam o tema;
  - não sobrou cor escura fixa onde o claro precisa trocar.
- `components/estudos/temaBoard.947pr2.test.tsx`:
  - as cores dos tipos e da prancheta leem o tema;
  - contraste dos rótulos no claro;
  - a prancheta e o fórum ligam o tema;
  - nenhuma classe escura ficou sem a versão clara;
  - nada de "#rrggbb" + transparência colado.

## Suíte inteira

Rodada no Windows em 10/12: 1049 arquivos passaram, 29 falharam e 4 foram pulados (testes: 10153 passaram, 72 falharam, 132 pulados). Nenhuma falha é da Sala, do board, do fórum, da barra da Zaeon ou do laboratório.
- 28 são de `lib/`, arquivos que este PR não toca: as falhas conhecidas do Windows (caminho de arquivo e quebra de linha, compose e skills lidas do disco) e as da vitrine (`vitrine`, `vitrineSkills`, `moduloDoItem`, `desbloqueioEstudo`), que falham igual na `main`.
- 1 é o teste da vitrine na devnet (`VitrineEstudos.mercado`), que demora e falha com a máquina carregada; sozinho, ele passa.

`tsc` limpo.

## Para testar depois do deploy

- **Tema claro e escuro**, no computador (1440×900 e 1366×657) e no celular (375×812):
  - lista, "Continuar", "Em grupo";
  - estudo aberto: árvore, lições, mapa, conversa da lição;
  - Compartilhar, revisão e publicação;
  - board ("Ver como board") e fórum.

  Em cada tela: texto legível, nada some, nada escuro dentro da página clara. O escuro deve ficar igual a hoje.
- **Celular de verdade, em pé e deitado, com e sem Foco:**
  - a lista mostra as abas e um estudo sem rolar, deitado;
  - o "Pronto para começar" com o botão embaixo, em pé;
  - estudo aberto: tocar na foto abre a conversa abaixo do cabeçalho, e ela fecha no ×;
  - board: a barra fina e a "Conversa" com as mensagens à vista no primeiro toque;
  - o "Sair do foco" não cobre nada.

## Não coberto aqui

- Não há prévia local. O tema claro foi conferido pelo código, pelos testes e pela conta de contraste, e não na tela. A primeira olhada de verdade é no teste depois do deploy.
- O blueprint antigo (`PranchaBlueprint`, a Sala de antes, aberta pelo "Ver mapa" do blueprint) e a barra lateral do laboratório não fazem parte deste card.
