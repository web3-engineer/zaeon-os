# Testes — #926: Sala de Estudos mais simples, com progresso (PR 1)

A auditoria de UX de 06/12 mostrou que a Sala não diz onde a pessoa parou nem o que fazer agora. Este é o **PR 1** do card: a lista, o estudo aberto e o celular. O **PR 2** (fórum e board) é da área do Martinez e fica para depois.

## O que muda

### O progresso fica na conta da pessoa

- **Campo novo:** `User.progressoEstudos` (Json opcional, sem índice), no formato `{ [estudoId]: { feitas: [licaoId], em } }`. É opcional e não tem índice, então **não precisa de `db push`**.
- **Por que não usar a "revisão" da lição:** a revisão (`pendente | agentes | professor`) é do conteúdo e vale para todos. O progresso é de cada aluno: duas pessoas no mesmo estudo têm progressos diferentes.
- **Rota nova:** `POST /api/estudo/[id]/progresso { licaoId, feito }` → `{ ok, feitas }`.
  - Qualquer papel no estudo pode marcar (o leitor também estuda).
  - Só conta lição que existe na árvore (outra = 400). Sem papel no estudo = 404.
  - O usuário vem da sessão, nunca do corpo.
- **Leituras:**
  - `GET /api/estudo` devolve `progresso: { licoes, feitas, em? }` em cada estudo.
  - `GET /api/estudo/[id]` devolve `feitas` (só as lições que ainda existem).
  - Se a leitura falhar, a sala abre do mesmo jeito, só sem as marcas.
- **Tetos:** até 200 estudos por conta (ficam os mexidos por último) e 500 lições por estudo.
- **Código:** `lib/estudo/progressoAluno.ts` (puro) e `lib/estudo/progressoAlunoServer.ts`.

### Lista de estudos (`SalaEstudos.tsx`)

1. **"Continuar de onde parou"** no topo: o estudo começado e não terminado que a pessoa mexeu por último, com "Passo N de M", a barra e "Continuar →".
2. **Cada estudo em 2 linhas:**
   - 1ª linha: o título, sem corte por causa do dono.
   - 2ª linha: a barra, "2 de 4" / "não começou" / "concluído" / "sem lições ainda", e "· com Ana".
3. **Um botão principal:** "+ Novo estudo" em âmbar. "Estudo em grupo" e "Estudos antigos" ficam discretos. Na sidebar nada muda.

### Estudo aberto (`SalaEstudo.tsx`)

4. **Topo:** "1 de 4 passos" (o MEU progresso) no lugar de "lições revisadas". Estudo sem lição não mostra a barra.
5. **Árvore:**
   - Marca em cada lição: ✓ feita, ▮ agora (a 1ª que falta), ○ depois, com a legenda "✓ feita · ▮ agora · ○ depois".
   - O selo de revisão continua só para "agentes" e "professor".
6. **Barra do passo,** em cima do arquivo: "Passo 1.2 · Coluna" e **"Concluí este passo ✓"**.
   - Marca a lição e leva à próxima que falta ("Boa! Próximo: 1.3 …"). Na última aparece "Você terminou todas as lições deste estudo.".
   - Lição feita mostra "✓ Feito" e "Desmarcar".
   - Se o servidor não guardar, a marca volta atrás e aparece "Não consegui guardar o seu progresso agora. Tente de novo.".
   - Ao abrir, a sala já escolhe a 1ª lição que falta.
7. **Nomes de arquivo legíveis:** "Resumo" no lugar de "resumo.md" e "Resumo 2" no lugar de "resumo-2.md" (árvore, abas e título do arquivo). O nome real fica no `title`.
8. **Estudo sem lição:** "Crie a 1ª lição para começar" e o botão "Criar a 1ª lição", que pede o nome, cria o "Módulo 1" se faltar e já escolhe a lição.
9. **Sem botão repetido:** o "Abrir a conversa" do meio saiu, porque o "Conversa" do topo faz o mesmo.

### Conversa da lição (`ConversaDaLicao.tsx`)

10. **Estudo sem lição:** aparece "Este estudo ainda não tem lição. Crie a 1ª para conversar…". Saíram o erro falso "A lição desta conversa não existe mais" e o seletor vazio.
11. **Sem lição escolhida:** aparece "Escolha em qual lição salvar.". O "não existe mais" ficou só para a lição que foi apagada mesmo.
12. **Exemplo da caixa ligado à lição:** "Ex.: faz um resumo de Crânio" no lugar de "suturas" (também na prévia `/zz-estudo`).
13. **1366:** a lista de mensagens encolhe (`min-h-0`), então a caixa de escrever não sai da tela.

### Blueprint vazio

14. O texto agora é "Nada desenhado ainda. Peça um blueprint à Aura e ele aparece aqui.", sem chamar o estudo de "conversa". Tem o botão "Voltar aos arquivos".

### Celular (375)

15. **"Lições ▾"** (com nome) no lugar do ícone solto para abrir a árvore.
16. **Cabeçalho em até 2 linhas:**
    - 1ª linha: "Lições", o título em uma linha com "…" (tocar mostra inteiro) e o menu.
    - 2ª linha: o progresso e os botões. "Compartilhar" vira só o ícone.

## Para o Martinez (`@web3-engineer`)

- **`prisma/schema.prisma`:** campo opcional `progressoEstudos Json?` em `User`, sem índice e sem `db push`.
- Não mexe em cota, provedor, rota de IA, landing nem fórum.

## Testes automáticos

- `lib/estudo/progressoAluno.test.ts`: ordem e número das lições, a atual, marcar/desmarcar, o mapa limpo, o teto de 200, o resumo e o rótulo, "Continuar", o nome legível e o exemplo.
- `lib/estudo/progressoAlunoServer.test.ts`: o leitor marca, só lição que existe, sem papel = nao_existe, banco falhou = vazio.
- `app/api/estudo/[id]/progresso/route.test.ts`: flag desligada, sem sessão, corpo estranho = 400, o usuário vem da sessão, 404/400.
- `app/api/estudo/route.test.ts` e `[id]/route.test.ts`: `progresso` na lista e `feitas` no estudo.
- `useEstudo.test.tsx`: marcar é otimista e volta atrás se falhar.
- `SalaEstudo.test.tsx`: "1 de 2 passos", as marcas, concluir → próximo, terminou, desmarcar, falha, estudo vazio → criar a 1ª lição, botão "Lições".
- `ConversaDaLicao.test.tsx`: estudo sem lição, sem lição escolhida, exemplo com a lição.
- `SalaEstudos.test.tsx`: o cartão "Continuar", as linhas com progresso, nenhum cartão sem nada começado e o "Voltar aos arquivos" do Blueprint.
- Ajustados para os textos novos: nomes "A1"/"Resumo", "com Ana", o Blueprint vazio, e o vazio sem "Abrir a conversa".
- `npx tsc --noEmit` limpo. `npx vitest run components/estudo lib/estudo app/api/estudo`: **254 + 128 passam**.
- Suíte inteira no Windows: 25 arquivos falham, os mesmos de antes e nenhum de estudo (skills, vitrine, octa, agent…).

## Como testar em produção

Use a conta de teste. Faça os passos no computador e depois no celular (375).

1. Abra a Sala de Estudos. A lista mostra "+ Novo estudo" em âmbar e cada estudo com a 2ª linha de progresso.
2. Abra um estudo com lições. O topo diz "0 de N passos", a 1ª lição tem ▮ e a barra diz "Passo 1.1 · …".
3. Clique em "Concluí este passo ✓". A lição ganha ✓, o topo vira "1 de N" e a sala vai para a próxima com "Boa! Próximo: …".
4. Recarregue a página. O progresso continua (está na conta).
5. Volte à lista. Aparece "Continuar de onde parou" com "Passo 2 de N". "Continuar →" abre o estudo.
6. Em "✓ Feito", clique em "Desmarcar". A lição volta a ○ ou ▮.
7. Crie um estudo novo (vazio). Aparece "Crie a 1ª lição para começar". Na conversa, nada de "não existe mais" nem seletor vazio. Clique em "Criar a 1ª lição".
8. Abra um arquivo "resumo.md". Na árvore, na aba e no título ele aparece como "Resumo".
9. Escreva na conversa: o exemplo da caixa fala da lição escolhida.
10. Na aba Blueprint, sem blueprint, aparece o texto novo e "Voltar aos arquivos".
11. No 1366 com a conversa aberta e muitas mensagens, a caixa de escrever continua visível.
12. **Celular:** aparece "Lições ▾", o cabeçalho tem até 2 linhas e não há "Abrir a conversa" no meio.

## Ajustes da revisão (Sourcery no #928)

- **CSRF:** `POST /progresso` vindo de outra origem = 403 (o mesmo `mesmaOrigem` do apoiar pedido, agora em `lib/estudo/rota.ts`).
- **Não apaga progresso:** se a leitura da conta falhar na hora de gravar, nada é gravado (503). Antes virava `{}` e o update apagaria os outros estudos.
- **Cliques seguidos:** as marcações vão ao servidor uma de cada vez, na ordem; falhou uma = desfaz só aquela lição, sem apagar uma marca mais nova.
- **Trocar de estudo** com uma marcação no ar não segura mais o progresso do estudo novo (a contagem é por estudo).
- **Id de lição:** aceita o mesmo id que a árvore aceita (não só letras, números e `-`).
- **"Continuar":** desmarcar tudo tira o estudo do cartão; o "Passo N" é a 1ª lição que falta (onde a sala abre), não "feitas + 1".
- **Testes mais firmes:** marcar é otimista com o POST preso; concluir vai mesmo para a Coluna; o botão "Lições" abre a gaveta; os mocks só acham a conta da sessão.
- Fica de fora: duas abas (ou dois aparelhos) marcando no mesmo instante ainda podem perder uma marca. Para resolver isso de vez, o progresso precisaria de update atômico no banco, que é mais mexida no schema.

## Resultado dos testes

Produção, 07/12, com a conta de teste, depois do deploy do #928 e do #912. Testei no computador (1366 × 768) e no celular (375 × 812).

| # | Passo | Resultado |
|---|---|---|
| 1 | Lista: "+ Novo estudo" em âmbar e a 2ª linha de progresso ("não começou", "sem lições ainda · com GIULIA") | ✅ |
| 2 | Estudo aberto: "0 de 2 passos", ▮ na 1ª lição e "Passo 1.1 · Fase clara" | ✅ |
| 3 | "Concluí este passo ✓": ✓ na lição, "1 de 2" e vai para a 1.2 com "Boa! Próximo: 1.2 Fase escura" | ✅ |
| 4 | Recarregar: o progresso continua (está na conta) | ✅ |
| 5 | "Continuar de onde parou" com "Passo 2 de 2", e "Continuar →" abre na 1.2 | ✅ |
| 6 | "Desmarcar" volta a "0 de 2" e ao ▮ (o servidor guardou 0, conferido no `/api/estudo`) | ✅ |
| 7 | Estudo vazio: "Crie a 1ª lição para começar", sem "não existe mais"; "Criar a 1ª lição" cria o Módulo 1 e escolhe a lição | ⚠️ ver defeito A |
| 8 | "resumo.md" aparece como "Resumo" na árvore, na aba e no título | ✅ |
| 9 | Exemplo da caixa: "Ex.: faz um resumo de Fase clara" e depois "… de Fase escura" | ✅ |
| 10 | Blueprint vazio: texto novo e "Voltar aos arquivos" | ✅ |
| 11 | 1366 com a conversa cheia: a caixa de escrever continua visível | ✅ |
| 12 | Celular: "Lições ▾" abre a gaveta; sem "Abrir a conversa" no meio | ✅ (cabeçalho: ver defeito B) |

### Defeitos achados (anotados, ainda sem correção)

- **A. A lição nova fica escondida.** Depois de "Criar a 1ª lição", o "Módulo 1" continua **fechado** na árvore. A lição "Introdução" só aparece na barra do passo e na conversa, e a pessoa precisa abrir o módulo para vê-la.
- **B. Celular: o título some.** Na 1ª linha do cabeçalho ficaram "Lições", o título e a barra com "0 de 2 passos". O título encolheu para cerca de 57 px ("Bioi…"), e o menu "…" caiu para a 2ª linha. O combinado era: título e menu na 1ª linha, progresso e botões na 2ª.
- **C. A lista mostra o número velho por um instante.** Ao voltar do estudo para a lista, aparecem por um momento os números antigos (o "Continuar" com "Passo 2 de 2" depois de desmarcar) antes de atualizar sozinha. O servidor já estava certo.

Prints (locais, não vão para o repositório): `prints-teste-926/`.
