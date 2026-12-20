# Testes — #926 PR 2: fórum e board sem o que atrapalha

O PR 2 do card #926 (fórum e "Ver como board"), achado no teste do fórum em produção (06/12) e na auditoria do Antigravity (07/12, 1440, 1366 e 375). As imagens de referência estão no card: `sugestao-4-forum` e `sugestao-5-board`.

**Fora deste PR (decisão do Martinez, marcados com `*` no card):** trocar "PROFUNDIDADE" por "X de Y passos · N fontes", recolher os passos em blocos e tirar a tela das skins.

## O que muda

### Fórum (`ForumEstudos.tsx`)
1. **"← Blueprint" na barra de cima.** Antes era um botão solto que cobria o card e cortava o texto (e, no celular, ficava fixo por cima do feed). No celular, só a seta.
2. **O feed no meio da tela.** Antes começava depois da barra de falar (recuo de 404 px) e sobrava um vazio grande à esquerda. O feed tem até 640 px.
3. **"Compartilhar" no formato dos outros botões.** O CSS dos botões da barra (`board-tool`) só entrava no board; no fórum o botão ficava torto (ícone em cima do texto). Agora o CSS mora em `estiloCards.ts` e entra nos dois.
4. **Sem os códigos E-02, P-17, S-01.** O carimbo fica "PERGUNTA · por Giulia", **numa linha só** também no celular (o nome comprido encurta com "…").
5. **Card vazio não vira tema.** Um card sem título, texto, vídeo e fontes, e sem subcards, não aparece no feed (antes aparecia "ESPECULAÇÃO · S-01 (sem texto)" no topo). Se tiver subcards, continua, para os filhos não sumirem.
6. **O menu do + fecha com Esc e clicando fora** (antes só clicando no + de novo). O Esc devolve o foco ao +.

### Board (`BoardEstudos.tsx`)
7. **Um botão âmbar só**, no tema ativo: o estudo (ou a pergunta solta) do card selecionado; sem seleção, o estudo principal. Os "Resposta certeira" dos passos continuam, com contorno (antes eram 27 âmbar na tela).
8. **"⋯ Mais" abre por cima**, como o +, e fecha com Esc e clicando fora. Antes ele crescia o card para baixo, por cima do card de baixo.
9. **"Ver tudo" para em 40%.** Antes ia até 5% para caber tudo (11% no board cheio do teste) e ninguém lia nada. Se não couber, mostra o começo do board; o resto se vê arrastando.
10. **"← Blueprint" na barra de cima**, como no fórum. No celular, "Ver como fórum" vira "Fórum", e a barra fica em 2 linhas curtas.
11. **Celular: o board abre com o card inteiro.** A área ainda estava abrindo (estreita) quando a câmera era calculada, e o card abria cortado na borda esquerda. Agora, enquanto a pessoa não mexe, a câmera acompanha o tamanho final da área.
12. **Celular: o zoom fica em pé no canto direito**, sem nada por cima (antes o "Voltar ao blueprint" cobria o zoom e só aparecia "5%").

### Os dois
13. **A conversa vira o botão "Conversa"** em tela estreita (no board, abaixo de 1024 px; no fórum, abaixo de 1360 px). Tocar abre a barra de falar; o × recolhe. Antes a barra ficava fixa por cima dos cards (quase 1/6 da tela do celular). No fórum, a partir de 1360 px, a barra fica aberta e estreita (260 px), ao lado do feed. O áudio continua tocando com a conversa recolhida.
14. **"Compartilhar" fecha com Esc e clicando fora** (`ConvitesBoard.tsx`), no board e no fórum.

## Para o Martinez (`@web3-engineer`)
- O fórum e o board são seus (#925): este PR mexe em `ForumEstudos.tsx`, `BoardEstudos.tsx`, `ConversaDoBoard.tsx`, `ConvitesBoard.tsx`, `estiloCards.ts` e `lib/estudos/forum.ts` (só a função nova `cardVazio`; `temasDoFeed` não mudou).
- `StudyRoomContent.tsx`: o botão solto "← Voltar ao blueprint" só aparece no caderno antigo; no board e no fórum ele vai pela prop nova `onVoltar`.
- Sem rota, sem schema, sem cota.

## Testes automáticos
- `components/estudos/ForumBoard.926.test.tsx` (novo, 14 testes):
  - fórum: o Blueprint na barra; sem códigos e numa linha; card vazio fora do feed (e vazio com subcards dentro); o + fecha com Esc e clicando fora; o feed sem o recuo e a conversa recolhida; o CSS da barra no fórum;
  - board: um âmbar só; o âmbar vai para o estudo do selecionado; `temaAtivo`; o "⋯ Mais" por cima, fechando com Esc e clicando fora; o "Ver tudo" a 40% mostrando o começo; o Blueprint e o "Fórum" na barra; o zoom em pé no celular;
  - `cardVazio`.
- `components/estudos/ConvitesBoard.926.test.tsx` (novo): o Compartilhar fecha com Esc (e o foco volta ao botão) e clicando fora; clicar dentro não fecha.
- Os testes antigos do fórum, do board e do Compartilhar passam sem mudança.
- `npx tsc --noEmit` limpo; `eslint` sem erro nos arquivos mexidos (só os avisos de `<img>` que já existiam).
- **Suíte inteira (`npx vitest run`, no Windows, 07/12):**
  - 994 arquivos passam, 31 falham e 3 são pulados. Em testes: 9.687 passam, 74 falham e 129 são pulados.
  - 26 das falhas são as conhecidas do Windows (fim de linha, symlinks, caminhos): `lib/agent/*`, `agentic-skill/runner`, `agents/noether`, `chat/figuras` e `chat/geometria`, `estudos/vitrine*` e `VitrineEstudos.mercado`, `desbloqueioEstudo` e `moduloDoItem`, `flags/*`, `forja`, `leitor`, `octa/*`, `pentest`, `studio/storage` e `whatsapp`.
  - As outras 5 são tempo (passam do limite de 5 s com a máquina cheia): `lib/orquestra/console`, `orquestra/conversa`, `orquestra/hermesApp`, `ai/proNasPesadas` e `blueprint/busca`. Nenhuma usa arquivo deste PR.
  - Nenhuma falha no fórum, no board, no Compartilhar nem na conversa (`components/estudos` fora a vitrine, `lib/estudos/forum`).

## Verificado na prévia
Na prévia local do fórum (`/zz-forum`, dados de mentira), comparando com `sugestao-4-forum`:
- **1366:** "← Blueprint" na barra; Compartilhar igual aos outros botões; feed no meio, sem o vazio à esquerda; a barra de falar (260 px) não encosta no feed; "PERGUNTA · por Giulia", sem códigos; o card de especulação vazio não aparece; o + abre e fecha com Esc e clicando fora.
- **375:** a barra em 2 linhas (← · Estudos ▾ · Compartilhar / Ver como board · Salvo); o carimbo numa linha; só o botão "Conversa" embaixo, sem barra por cima do feed.
- O **board** não tem prévia local (precisa da API): ele fica para o teste em produção, abaixo.

## Como testar em produção

| # | Passo | Esperado (igual à imagem do card) | Resultado |
|---|---|---|---|
| 1 | Fórum em 1366 e 1440 | "← Blueprint" na barra; feed no meio; Compartilhar com o formato dos outros | |
| 2 | Fórum: carimbos | "PERGUNTA · por …", sem E-01/P-17/S-01; card vazio fora do feed | |
| 3 | Fórum: o + de um card, depois Esc; de novo, e clicar fora | O menu fecha nas duas vezes | |
| 4 | Fórum no celular (375) | Barra em 2 linhas; carimbo numa linha; só o botão "Conversa" embaixo | |
| 5 | Tocar em "Conversa" e no × | Abre a barra de falar; o × recolhe | |
| 6 | "Ver como board" (MBA em Data Science) | Um botão âmbar só; selecionar outro estudo leva o âmbar para ele | |
| 7 | Selecionar o estudo → "⋯ Mais", depois Esc; de novo, e clicar fora | Abre por cima sem empurrar o card de baixo; fecha nas duas vezes | |
| 8 | "Ver tudo" | Para em 40%, com o texto legível; o começo do board à vista | |
| 9 | "Compartilhar" do board, Esc; de novo, clicar fora | Fecha nas duas vezes | |
| 10 | Board no celular (375) | Card inteiro ao abrir; zoom em pé no canto; "Conversa" à esquerda; nada cobrindo | |
| 11 | "← Blueprint" no board e no fórum | Volta aos blueprints | |

## Resultado dos testes
Produção, 07/12/2026, conta de teste. Prints em `prints-teste-926-pr2/` (local).

- ✅ Fórum em 1366 com o feed no meio e a barra no formato novo (print 01).
- ❌ Board no celular não enquadrava ao abrir (ficava em 85% com os cards cortados, print 02) → corrigido no #936 (passo 5, testado em 08/12).
- Os demais acertos do fórum e do board (carimbos sem código, "Conversa" no pé) foram conferidos de novo no teste do #936.

