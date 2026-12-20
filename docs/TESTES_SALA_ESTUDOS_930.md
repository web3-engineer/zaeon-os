# Testes — #930: Sala de Estudos igual ao desenho, sem defeitos e sem tela vazia

O #928 (PR 1 do #926) entrou funcionando, mas a lista e o estudo aberto não ficaram como o desenho. A auditoria do Antigravity (07/12, produção, 1440, 1366 e 375) e o teste do #926 em produção acharam o resto. As imagens de referência estão no card (sugestao-1-lista, sugestao-2-estudo, sugestao-3-celular).

O resultado do teste do #926 em produção está em `docs/TESTES_SALA_ESTUDOS_926.md` (vai neste PR).

## O que muda

### Lista de estudos (`SalaEstudos.tsx`)
1. **"Continuar de onde parou" numa linha**, com o nome da lição: "Biologia vegetal · Passo 2 de 2: Fase escura", a barra e o botão à direita.
2. **"Pronto para começar"** (novo): sem nenhum passo feito, o topo mostra o estudo mais recente que já tem lições, com "Começar agora →". Antes o topo ficava vazio.
3. **Uma linha de botões:** "+ Novo estudo" (âmbar), "Estudo em grupo" e "Estudos antigos", os dois últimos discretos. Embaixo ficam só as salas em grupo que já existem (com o título "Estudos em grupo").
4. **"Seus estudos":** um cartão por estudo, com a barra, o progresso e "com Ana" à direita. Na lista grande saiu a divisão por dia; a lista da barra lateral continua por dia.
5. **Defeito C (o número velho piscava):** voltando de um estudo, a lista espera a resposta nova antes de mostrar o progresso e o "Continuar".
6. **O nome da lição vem da rota** (`GET /api/estudo`): o progresso de cada estudo ganhou `passoNome`, o nome da lição de agora. Os nomes das outras lições não saem.

### Estudo aberto (`SalaEstudo.tsx`)
7. **Um cabeçalho só, numa linha:** "← Estudos", o título (1 linha com "…"), "X de Y passos", o menu, e à direita "Ver mapa", Compartilhar e Conversa. A barra de cima ("Arquivos | Blueprint") saiu: "Ver mapa" faz o que o "Blueprint" fazia, e o documento aberto aparece ao lado dele, com o ×.
8. **A conversa começa fechada** e abre pelo **"Tirar dúvida"**, ao lado do "Concluí este passo ✓". Assim o estudo vazio não repete o aviso da conversa três vezes.
9. **O arquivo do passo de agora já abre no meio**, em vez de "Escolha um arquivo na árvore". Ao concluir um passo, o arquivo do próximo também abre.
10. **Defeito A:** "Criar a 1ª lição" abre o Módulo 1 e deixa a lição nova à vista, marcada como ▮ agora. Antes o `revelar` olhava a árvore de antes de salvar e não achava a lição nova.
11. **A dica "Arraste um arquivo…"** só aparece quando há arquivo.
12. **Barra de rolagem fina, na cor da Zaeon**, na lista, na árvore e na conversa (no lugar da cinza do Windows).

### Celular (375)
13. **Defeito B, cabeçalho em 2 linhas:** na 1ª, "← Estudos", "Lições ▾", o menu, "Mapa" e Compartilhar; na 2ª, o título (legível, com "…") e "X de Y passos". Antes eram 4 linhas e o título virava "Biol…".
14. **"Concluí este passo ✓" e "Tirar dúvida"** dividem a linha do passo. O botão "Conversa" do topo some no celular quando há um passo (um botão só para a conversa).

### Compartilhar do estudo (`Compartilhar.tsx`)
15. **A busca não pisca:** enquanto a resposta não chega, aparece "Buscando…". "Ninguém com esse nome ainda." só depois da resposta.

## Para o Martinez (`@web3-engineer`)
- **Rota:** o `GET /api/estudo` passou a mandar `passoNome` no progresso de cada estudo (`lib/estudo/server.ts` lê os nomes das lições junto com os ids). Sem schema novo e sem `prisma db push`.
- **`ListaColetivos.tsx` (seu, #921):** o "criar estudo coletivo" virou um hook (`useNovoColetivo`), usado pelo botão "Estudo em grupo". A lista ganhou `semNovo`. Na barra lateral nada muda.
- **Não mexi** no círculo vermelho "Ainda sem revisão" que o #912 trouxe de volta. Pergunta no card: fica? Com legenda?
- **Não mexi** no fórum nem no board (#926, PR 2).

## Testes automáticos
- `components/estudo/SalaEstudos.test.tsx`, novo bloco "#930: a lista igual ao desenho":
  - o Continuar com o nome da lição numa linha;
  - Pronto para começar, e o botão abre o estudo;
  - Seus estudos em cartões, sem a divisão por dia;
  - Estudos antigos e Estudo em grupo na linha do Novo estudo, sem repetir embaixo;
  - defeito C: com a resposta nova segurada, nada de "1 de 2" nem "Continuar" velhos.
- `components/estudo/SalaEstudo.test.tsx`, novo bloco "#930 — a sala igual ao desenho":
  - a conversa começa fechada e o Tirar dúvida abre;
  - o arquivo do passo abre sozinho;
  - concluir abre o arquivo do próximo;
  - defeito A;
  - sem arquivo, sem a dica de arrastar;
  - o Voltar e o Ver mapa no cabeçalho único.
  - Os testes de antes partem do jeito antigo (o helper fecha a aba aberta e abre a conversa). "Título longo" agora espera 1 linha.
- `components/estudo/Compartilhar.test.tsx`: "Buscando…" antes da resposta e "Ninguém…" só depois.
- `lib/estudo/progressoAluno.test.ts`: `passoNome`, `linhaDoPasso`, `escolherComecar`.
- `app/api/estudo/route.test.ts`: sai só o nome da lição de agora.
- `npx tsc --noEmit` limpo; `eslint` limpo nos arquivos mexidos.
- **Suíte inteira (`npx vitest run`, no Windows, 07/12):**
  - 995 arquivos passam, 28 falham e 3 são pulados. Em testes: 9.691 passam, 71 falham e 129 são pulados.
  - 26 das falhas são as conhecidas do Windows (fim de linha, symlinks, caminhos): `lib/agent/*`, `agentic-skill/runner`, `agents/noether`, `chat/figuras` e `chat/geometria`, `estudos/vitrine*` e `VitrineEstudos.mercado`, `desbloqueioEstudo` e `moduloDoItem`, `flags/*`, `forja`, `leitor`, `octa/*`, `pentest`, `studio/storage` e `whatsapp`.
  - As outras 2 são tempo: `lib/orquestra/console` passa sozinho; `lib/blueprint/busca` (monta 400 blueprints) passa com mais tempo (6 s, o limite é 5 s). Nenhuma das duas usa arquivo deste PR.
  - Nenhuma falha na Sala (`components/estudo`, `lib/estudo`, `app/api/estudo`) nem nos coletivos.

## Verificado na prévia
- Não há prévia local. A comparação com as imagens do card, tela por tela, fica para o teste em produção (abaixo), antes de dizer que está pronto.

## Como testar em produção

| # | Passo | Esperado (igual à imagem do card) | Resultado |
|---|---|---|---|
| 1 | Lista, numa conta sem passo feito | No topo, "PRONTO PARA COMEÇAR · Estudo · Passo 1 de N: lição" com "Começar agora →" | |
| 2 | Marque uma lição e volte à lista | Sem piscar o número velho; depois, "CONTINUAR DE ONDE PAROU · Estudo · Passo 2 de N: lição" numa linha | |
| 3 | Linha dos botões | "+ Novo estudo" âmbar, "Estudo em grupo" e "Estudos antigos" ao lado | |
| 4 | Seus estudos | Um cartão por estudo, barra, progresso e "com …" à direita | |
| 5 | Abra um estudo com lições (1440 e 1366) | Um cabeçalho só, numa linha; o arquivo do passo aberto no meio; conversa fechada | |
| 6 | "Tirar dúvida" | A conversa abre do lado; a caixa de escrever aparece inteira no 1366 (com a barra do navegador) | |
| 7 | "Concluí este passo ✓" | "Boa! Próximo: …" e o arquivo do próximo passo abre | |
| 8 | "Ver mapa" e "Fechar o mapa" | O blueprint abre e fecha | |
| 9 | Estudo novo → "Criar a 1ª lição" | O Módulo 1 aberto, com a lição nova marcada ▮ | |
| 10 | Celular (375), estudo de título comprido | 2 linhas no topo; título legível; "Concluí" e "Tirar dúvida" na linha do passo | |
| 11 | Compartilhar → buscar um nome | "Buscando…" e depois o resultado, sem "Ninguém…" piscando | |
| 12 | Barras de rolagem | Finas, na cor da Zaeon, na lista, na árvore e na conversa | |

## Resultado dos testes
Produção, 07/12/2026, conta de teste, em 1440×900, 1366×657 e 375×812. Prints em `prints-teste-930/` (local).

- ✅ Lista com "PRONTO PARA COMEÇAR", estudo aberto com um cabeçalho só, "Tirar dúvida" abrindo a conversa ao lado e "Concluí este passo ✓" levando ao próximo (prints 01–04).
- ❌ "Continuar" cortava o nome do passo no computador e no celular (prints 05 e 07) → corrigido no #936 e no #938.
- ❌ Conversa do estudo cortada em 1366×657 e cabeçalho do celular em 3 linhas (prints 06 e 08) → conferidos de novo no #936: resolvidos (cabeçalho em 2 linhas).
- Os outros acertos entraram no card #936 (acabamento) e foram testados lá.

