# Testes — #936: Sala de Estudos, acabamento (o que sobrou do #926, #930 e #934 e da auditoria de front)

Os testes em produção (#926, #930, #934) e uma auditoria de front (1440×900, 1366×657 e 375×812) acharam defeitos de
acabamento na Sala de Estudos. Antes de corrigir, conferi em produção os 3 itens que a auditoria dava como resolvidos:

| Item | Em produção (08/12) |
|---|---|
| Conversa do estudo cortada em 1366×657 | ✅ resolvido: o campo e o Enviar cabem. Saiu do card. |
| Primeiro toque em "Fórum" no celular não troca a tela | ✅ resolvido: troca no 1º toque. Saiu do card. |
| Cabeçalho do estudo em 3 linhas no celular | ❌ continua (igual ao print do #930). Ficou no card, item 14. |

## O que muda

### Estudo aberto
1. **"Continuar de onde parou" não corta mais o passo.** O nome do estudo e o passo quebram a linha (até 2 linhas no computador, 3 no celular), em vez de "…respiração celular e trans…". Sem a dica do navegador (`title`).
2. **A gaveta "Lições" do celular fecha**: tem um × no topo (44 px), fecha com Esc e continua fechando ao tocar fora.
3. **"blueprint" virou "mapa"** no "Ver mapa": "Abrindo o mapa…" e "Nada desenhado ainda. Peça um mapa à Aura…".
14. **Cabeçalho do estudo em 2 linhas no celular:** o "← Estudos" vira só "←" no celular (como o "←" do board). Assim "Lições", o menu e "Mapa" cabem na 1ª linha, e o título com o progresso fica na 2ª. No computador continua "← Estudos".

### Board e fórum
4. **O board enquadra os cards quando a tela abre no fórum e troca para o board.** Antes ficava em 85% com os cards cortados: com o fórum na tela, a área do board não existia, o `enquadrar` saía cedo e os efeitos não rodavam de novo. Agora rodam quando o board aparece.
5. **Sem os códigos internos no board** (E-01, C-01, P-17…): o carimbo mostra só o tipo, como no fórum desde o #926. O número continua gravado em cada card (`num`), só não aparece.
6. **"Conversa" no fórum não cobre mais o texto:** abaixo de 1360 px ela mora numa faixa própria no pé da tela, com fundo sólido. A partir de 1360 px fica como antes (a barra aberta no canto). As barras da conversa (no fórum e no board) ficaram com fundo sólido.

### Sidebar
7. **Tela baixa (1366×657):** a lista aberta (conversas da Aura ou estudos) **encolhe e rola por dentro**. "Sala de Estudos", "Escritório" e "Marketplace" ficam sempre visíveis.
8. **A sidebar não rola mais inteira** levando o título "Sala de Estudos" embaixo do topo: como tudo cabe, só a lista rola.
9. **Sem dois "Meus estudos" iguais no "Em grupo":** o meu é sempre "Meu board" (se eu der outro nome a ele, o nome aparece embaixo). O de outra pessoa com o nome padrão vira "Board de Fulano"; com outro nome, continua o nome e "de Fulano" embaixo.
10. **Celular: na gaveta do Menu, com a aba Estudos na tela, as conversas da Aura ficam fechadas**, e os estudos aparecem logo embaixo de "Estudos". Na aba da Aura, as conversas continuam abertas.

### Geral
11. **Barras de rolagem na cor da Zaeon.** `custom-scrollbar` e `no-scrollbar` eram usadas no Laboratório (115 lugares), mas só a página do Escritório definia as duas. No Laboratório saía a barra cinza do Windows, com setas. Agora a página do Laboratório define as duas (fina e ciano; escondida onde é `no-scrollbar`), e o fórum e a conversa do board usam a fina.
12. **Sem a dica `title` do navegador** nos cards da lista, no banner, no título do estudo, nas abas dos arquivos, no "Em grupo" e no documento aberto.
13. **Sem o 404 vermelho no console:** era o `GET /api/mensagens?resumo=1`, que responde 404 quando as Mensagens estão desligadas (é assim que a sidebar sabe se mostra a aba). O cliente novo pergunta `?resumo=2`, que responde 200 `{ ligado: false }`. O `?resumo=1` continua 404: uma aba aberta antes do deploy leria qualquer 200 como “ligada”. O cliente entende os dois (um servidor antigo ainda pode mandar 404). O resto das rotas das Mensagens continua 404 com a flag desligada.

### Fora do card
- Nomes diferentes no celular ("Estudos", "Cyberespaço"): é de propósito, igual à barra de baixo (#845).
- Os ícones da sidebar recolhida continuam com a dica do navegador: sem o nome na tela, é ela que diz o que cada ícone faz.

## Para o Martinez (`@web3-engineer`)
- **Sidebar do laboratório** (`app/research-lab/page.tsx`):
  - o `Ramo` e o `RAMO_ATIVO` ganharam `min-h-0` (o ramo encolhe), e os blocos da Aura, da Sala e da Pesquisa também;
  - no celular, o ramo da Aura fica fechado na aba Estudos (abre só em `abaEstudos === "meus-estudos"`; fechado em Estudos e no Marketplace);
  - o `<style>` com `custom-scrollbar` e `no-scrollbar` (`BARRAS_DE_ROLAGEM`) fica na própria página, sem mexer no `globals.css`. Se preferir no `globals.css`, é só mover.
- **Board** (#925): os efeitos do enquadrar rodam de novo quando o board aparece (`boardNaTela`); o carimbo sem o código (o `num` continua gravado; a numeração do #901 não mudou).
- **Fórum:** a `ConversaDoBoard` dentro de uma faixa no pé abaixo de 1360 px; fundo sólido na conversa.
- **Mensagens:** o cliente pergunta `GET /api/mensagens?resumo=2`, que com a flag desligada responde 200 `{ ligado: false }`; o `?resumo=1` dos bundles antigos continua 404.
- Sem schema, sem cota, sem rota nova.

## Testes automáticos
- `components/estudo/SalaEstudos.test.tsx`: o banner quebra a linha (sem `truncate` e sem `title`); "Meu board", "Board de Ana" e "MBA · de Martinez" no "Em grupo"; o texto "mapa".
- `components/estudo/SalaEstudo.test.tsx`: a gaveta "Lições" fecha pelo × e com Esc.
- `components/estudos/ForumBoard.926.test.tsx`: abrindo no fórum e trocando para o board, a câmera enquadra. Esse teste **falha sem a correção**: conferi voltando os efeitos ao que eram. O teste também passou a usar o mesmo objeto de board a cada render, como no app; com um objeto novo a cada render, os efeitos rodavam de novo e escondiam o defeito. Testa também o carimbo sem código e a "Conversa" numa faixa no pé.
- `components/estudos/BoardEstudos.901.test.tsx`: o carimbo mostra só o tipo; os testes do teclado usam o nome novo do card ("nota: Nota a").
- `app/api/mensagens/route.test.ts` e `lib/mensagens/useMensagensResumo.test.tsx`: `?resumo=2` desligado responde 200 `{ ligado: false }`, `?resumo=1` continua 404, e o hook entende como desligado e não pergunta de novo.
- `npx tsc --noEmit` limpo.
- **Suíte inteira (`npx vitest run`, no Windows, 08/12):**
  - 999 arquivos passam, 28 falham e 3 são pulados. Em testes: 9.731 passam, 71 falham e 129 são pulados.
  - 26 das falhas são as conhecidas do Windows (fim de linha, symlinks, caminhos): `lib/agent/*`, `agentic-skill/runner`, `agents/noether`, `chat/figuras` e `chat/geometria`, `estudos/vitrine*`, `desbloqueioEstudo` e `moduloDoItem`, `flags/*`, `forja`, `leitor`, `octa/*`, `pentest`, `studio/storage` e `whatsapp`.
  - As outras 2 são tempo: `orquestra/console` e `blueprint/busca` passam rodando sozinhas (25 testes).
  - Nenhuma falha na Sala de Estudos, no board, no fórum, na sidebar do laboratório nem nas Mensagens.

## Teste em produção (depois do deploy)
Conta de teste, em 1440×900, 1366×657 e 375×812.

| # | Passo | Esperado |
|---|---|---|
| 1 | Lista de Estudos, com um estudo começado | "Continuar de onde parou" mostra o passo inteiro (quebra a linha), no computador e no celular |
| 2 | Celular: abrir um estudo e tocar em "Lições ▾" | a gaveta tem × no topo; × fecha; tocar fora fecha |
| 3 | Abrir um estudo sem mapa e clicar em "Ver mapa" | "Abrindo o mapa…" e depois "Peça um mapa à Aura" |
| 4 | Celular: abrir um estudo | cabeçalho em 2 linhas: "← · Lições · ⋯ · Mapa" e embaixo o título com o progresso |
| 5 | Abrir um board que abre no fórum e clicar em "Ver como board" | os cards aparecem enquadrados (não 85% cortado) |
| 6 | Board | sem E-01, C-01, P-17… nos carimbos |
| 7 | Celular: fórum de um board | "Conversa" numa faixa no pé, sem cobrir o texto; aberta, fundo sólido |
| 8 | 1366×657: passar o mouse na sidebar (Aura e Sala de Estudos) | a lista rola por dentro; Sala de Estudos, Escritório e Marketplace visíveis |
| 9 | 1440×900: rolar a lista dos estudos até o "Em grupo" | só a lista rola; o título "Sala de Estudos" fica |
| 10 | "Em grupo" | "Meu board" e "Board de Fulano" (sem dois "Meus estudos") |
| 11 | Celular: aba Estudos → Menu | os estudos logo embaixo de "Estudos", sem as conversas da Aura em cima |
| 12 | Sidebar, fórum e conversa | barra de rolagem fina e ciano, sem a cinza com setas |
| 13 | Passar o mouse nos cards da lista e no banner | sem a caixinha de dica do navegador |
| 14 | F12 → Console, navegando entre Estudos, estudo aberto e fórum/board | sem o 404 de `/api/mensagens?resumo=…` |

## Resultado dos testes
Produção, 08/12/2026, depois do deploy do #937. Conta de teste, em 1440×900, 1366×657 e 375×812. Prints em `prints-teste-936/` (local).

**12 de 14 passaram.** Os 2 que falharam viraram o card #938 (corrigido no #939 e testado em 08/12: 11 de 12, ver `TESTES_SALA_BARRA_938.md`).

| # | Resultado |
|---|---|
| 1 | ⚠️ Computador: o passo inteiro, quebrando a linha ✅. Celular: título longo enchia as 3 linhas e o passo ("Passo 2 de 2: Fase escura") era cortado ❌ → #938 |
| 2–7 | ✅ gaveta Lições com × e fechando fora; "mapa" no lugar de blueprint; cabeçalho do celular em 2 linhas; board enquadrado ao voltar do fórum; sem códigos nos carimbos; "Conversa" numa faixa no pé com fundo sólido |
| 8 | ❌ 1366×657: os grupos da barra se espremiam — o "Sala de Estudos" ficava por cima do "Escritório" e a Aura (13 px) por baixo da Sala; no celular, aba Aura, as conversas sumiam no Menu → #938 |
| 9–14 | ✅ só a lista rola; "Meu board" no Em grupo; Menu do celular na aba Estudos sem a Aura em cima; rolagem fina ciano; sem a caixinha de dica nos cards e no banner; sem o 404 das Mensagens |

