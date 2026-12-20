# Testes — #938: barra lateral sem nada por cima, uma lista por vez no celular e passo do "Continuar"

O teste em produção do #936 (08/12) achou estes defeitos. Os itens 1 a 4 vieram do próprio #936: ele deixou os grupos
da barra **encolherem** para caber em tela baixa, e aí um grupo ficava por cima do outro e as listas se espremiam.

## O que muda

### Barra lateral no computador (continua "passou o mouse, abre a lista")
1. **Nada fica por cima de nada.** Os grupos (Aura, Sala de Estudos) não encolhem mais. Antes, em 1366×657, o "Aura" ficava por baixo do "Sala de Estudos" (o grupo dele chegava a 13 px com o botão de 38 px), e o "Sala de Estudos" por cima do "Escritório".
2. **A lista aberta tem altura de verdade.** Ela usa o espaço que sobra na barra (medido na hora), com mínimo de 160 px e teto de 420 px. Antes, em 1366×657, sobravam ~40 px: a dos estudos mostrava 2 linhas e a da Aura só "+ Nova" e a busca, sem conversa. Quando o mínimo não cabe, a barra rola (só um pouco, em tela baixa).
3. **Rolar não fecha a lista.** Sair do grupo só fecha depois de 300 ms; voltar antes cancela. Rolar com a roda do mouse (o conteúdo passa por baixo do mouse parado) e escorregar o mouse não fecham mais. 300–500 ms é o que a [Baymard](https://baymard.com/blog/dropdown-menu-flickering-issue) recomenda; a [NN/g](https://www.nngroup.com/articles/timing-exposing-content) também pede uma espera antes de esconder.
4. **Uma lista por vez.** Entrar noutro grupo abre ele na hora e fecha o anterior na hora (sem as duas abertas juntas, que faziam a barra pular).
6. **Sem a caixinha cinza do navegador** (`title`) nos botões da barra. O nome já aparece escrito (passar o mouse abre a barra), e quem usa leitor de tela continua ouvindo o nome (o do Aura virou `aria-label`).

### Menu do celular (uma lista por vez, pela aba)
5. **Aba Aura:** só as conversas da Aura, com no mínimo 300 px (antes ~83 px, e as conversas sumiam). **Outras abas** (Estudos, Marketplace, Escritório, Perfil): só os estudos, com o "Em grupo". Nunca as duas juntas. Quando não cabe, o Menu rola.

### Estudos
7. **"Continuar de onde parou" no celular:** o título vai com até 2 linhas e o **passo numa linha própria**, nunca cortada. Antes um título longo enchia as 3 linhas e o "Passo 2 de 2: Fase escura" sumia. No computador continua numa linha só ("Anatomia · Passo 2 de 4").

## Para o `@web3-engineer` (barra lateral é área dele)
- `app/research-lab/page.tsx`: os grupos da barra usam `shrink-0` (o #936 tinha posto `min-h-0`); o `Ramo` também. Os 3 `useState` de hover viraram um só grupo em foco (`useGrupoEmFoco`), com 300 ms para fechar. Quais listas abrem: `ramosAbertos(...)`. Sem `title` nos botões da barra.
- `lib/lab/ramosDaBarra.ts` (novo): as regras puras — quais listas abrem (celular pela aba, computador pelo mouse) e a altura da lista (mínimo/teto).
- `lib/lab/useRamosDaBarra.ts` (novo): `useGrupoEmFoco` (abre na hora, fecha depois da espera) e `useAlturaDoRamo` (mede o espaço livre e grava `--ramo-max`).
- O painel ao lado da barra ficou para o futuro (fora deste card).

## Testes automáticos
- `lib/lab/ramosDaBarra.test.ts`: computador (o mouse escolhe; nenhuma com a barra fechada); celular (aba Aura → só conversas; outras abas → só estudos; **em nenhuma combinação as duas abrem juntas**); altura (usa o que sobra, mínimo 160/300, teto 420, valor estranho).
- `lib/lab/useRamosDaBarra.test.tsx`: abre na hora; fecha só depois de 300 ms; voltar antes cancela; trocar de grupo é na hora e o fechamento atrasado não fecha o novo; `--ramo-max` com o mínimo e com espaço sobrando.
- `lib/lab/barraDoLab.938.test.ts`: confere no código da página que ela usa essas regras, que os grupos não encolhem e que não há `title` na barra. **Falha sem a correção** (5 de 5).
- `components/estudo/SalaEstudos.test.tsx`: o título com `line-clamp-2` e o passo num elemento próprio, sem corte.

Suíte inteira (Windows, 08/12): 1004 arquivos passaram, 26 falharam, 3 pulados (testes: 9762 / 68 / 129). As 26 são as falhas conhecidas do Windows (caminho de arquivo e quebra de linha), as mesmas de antes — nenhuma da barra, da Sala ou dos Estudos. `tsc` limpo.

## Revisão do PR (Sourcery)

- Celular, aba Pesquisa: só a lista da Pesquisa (antes, com a flag dos estudos ligada, abriam a da Pesquisa e a dos estudos juntas)
- A altura da lista é medida de novo quando aparece um item depois (ex.: o botão das Mensagens)
- "Continuar": o título em 2 linhas e o passo embaixo valem até 767 px (o mesmo limite de celular do app; antes era 639 px)
- Testes mais firmes: os mínimos 160/300 px escritos no teste; a lista já aberta não conta como espaço fixo; item novo faz medir de novo

## Teste em produção (depois do deploy)
Conta de teste, em 1440×900, 1366×657 e 375×812.

| # | Passo | Esperado |
|---|---|---|
| 1 | 1366×657: mouse em "Aura" | lista com conversas de verdade; "Sala de Estudos" não fica por cima de "Escritório" |
| 2 | 1366×657: mouse em "Sala de Estudos" | "Aura" não fica por baixo; a lista mostra vários estudos |
| 3 | Rolar com a roda do mouse dentro de cada lista | não fecha sozinha, nada pula |
| 4 | Ir com o mouse da Aura para a Sala de Estudos | a Sala abre sem precisar "caçar" o item |
| 5 | Tirar o mouse da barra e voltar rápido | a lista não fecha nesse instante |
| 6 | 1440×900: as duas listas | cabem sem a barra rolar |
| 7 | Celular, Menu na aba Aura | só as conversas da Aura, várias à vista; os estudos fechados |
| 8 | Celular, Menu na aba Estudos | só os estudos (com "Em grupo"); a Aura fechada |
| 9 | Celular, Menu nas abas Escritório e Perfil | só uma lista aberta |
| 10 | Celular, "Continuar" com título longo | o passo aparece inteiro, numa linha própria |
| 11 | Computador, "Continuar" | numa linha: "Título · Passo X de Y" |
| 12 | Parar o mouse 1 s em cada botão da barra | nenhuma caixinha cinza do navegador |

## Resultado dos testes
Produção, 08/12/2026, depois do deploy do #939 (ffe4689e). Conta de teste.

| # | Resultado |
|---|---|
| 1 | ✅ 1366×657: lista da Aura com 160 px (o mínimo) e conversas à vista; nenhum grupo por cima de outro |
| 2 | ✅ Sala de Estudos abre com 160 px; Aura no lugar, nada sobreposto |
| 3 | ✅ Rolar com a roda dentro das duas listas: não fecham |
| 4 | ✅ Da Aura para a Sala: a Sala abre e a Aura fecha na hora |
| 5 | ✅ Sair e voltar rápido: a lista continua aberta |
| 6 | ✅ 1440×900: lista com 280 px e a barra sem rolar |
| 7 | ✅ Celular, aba Aura: só as conversas (300 px) |
| 8 | ✅ Celular, aba Estudos: só os estudos, com "Em grupo" |
| 9 | ✅ Celular, Escritório e Perfil: só os estudos |
| 10 | ✅ Celular: "Passo 2 de 2: Fase escura" inteiro, em linha própria |
| 11 | ✅ Computador: "Título · Passo" na mesma linha (título longo quebra, nada cortado) |
| 12 | ⚠️ Os botões da barra estão sem caixinha cinza, menos o rostinho da Aura no botão "Aura": ele mostra "Aura" (vem do componente RostoDaAba, não da página) |

