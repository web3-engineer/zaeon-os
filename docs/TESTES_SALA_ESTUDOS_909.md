# Testes — #909: Resposta certeira que não quebra + ajustes do board (02 e 03/12)

## O que muda

### Grupo 1: Resposta certeira (itens 1 a 3)

O diagnóstico em produção (02/12):
- a "Resposta certeira" deu `502` em 24 s, três vezes;
- a IA principal já é o Hugging Face (`/api/health` → `llm.primario: "huggingface"`);
- a busca de artigos responde (`/api/scholar/search`, 12 artigos em 1,5 s).

Sobrava a etapa **escrever a resposta** (`synthesize`), que não tinha plano B. Qualquer erro virava "O percursor não respondeu agora".

- **Plano B ao escrever** (`lib/estudos/harness-server.ts`): se a IA falhar ao escrever a resposta com citações, ou se a conferência das citações quebrar, o aluno recebe a **resposta sem fontes** (`responderSemFontes`, a mesma de quando não há texto de artigo) em vez do erro.
- **Artigo que não abre não derruba os outros:** um texto de artigo que falha ao baixar só sai da síntese.
- **Erro com a etapa:** se ainda assim quebrar, a rota `gerar` diz a etapa, só o nome ("buscar os artigos" ou "escrever a resposta"), e grava o motivo real no log (`[estudos] harness falhou (resposta, etapa …)`).
- **Mensagem certa por botão:**
  - Resposta certeira: "A Resposta certeira não respondeu agora (etapa: …) — tente de novo.";
  - Gerar percurso: "Não deu para gerar o percurso agora — tente de novo.";
  - nenhuma fala mais em "percursor".
- **Caixa de erro** (`components/estudos/BoardEstudos.tsx`): a frase fica em cima, com a largura toda, e "Tentar de novo" e "✕" embaixo, à direita.

### Correção depois do teste em produção (03/12)

No primeiro teste em produção, a Resposta certeira ainda deu `502` em 20 s, mas com a mensagem nova **sem etapa**. Isso mostrou que o erro já não estava em planejar, buscar nem escrever: a IA escrevia a resposta, e o que quebrava era **ler o JSON que ela devolveu**, fora do plano B.

Simulado no Claude Code, três formatos que um modelo do Hugging Face costuma devolver quebravam exatamente assim:
- lacunas como objetos (`{question: "…"}`) → `l.trim is not a function` ao montar os cards;
- evidência sem `claim` → `Cannot read properties of undefined (reading 'trim')`;
- `evidence` como texto → `.filter is not a function`.

A correção (`lib/estudos/harness-server.ts`, `lib/estudos/harness.ts` e a rota `gerar`):
- **`limparSintese`:** antes de usar, o JSON da IA é limpo. Aceita os nomes que os modelos usam (`statement`, `citação`, `paper_id`, `question`, `pergunta`…), tira o texto de dentro dos objetos e descarta só o que não tem texto. Assim a resposta **com fontes** continua.
- **`limparPlano`:** consultas da busca só com texto; sem nenhuma, busca pelo próprio tema.
- **Nunca sem resposta:** se a síntese não trouxer nada para mostrar, ou se quebrar mesmo assim, vai a resposta sem fontes.
- **Busca fora do ar:** se as bases acadêmicas falharem, também vai a resposta sem fontes (web ou conhecimento do modelo), em vez do erro.
- **`cardsDaResposta`** não quebra mais com campo faltando (título do artigo, `claim`, lacuna).
- **Duas etapas novas no erro:** "montar os cards" e "salvar no board". Nenhum erro volta mais sem a etapa.

**Menos resposta sem fonte conferida** (`acharArtigo` e `atribuirFontes`): cada citação precisa do código exato do artigo (ex.: `https://openalex.org/W123`). Se a IA errava o código (sem o prefixo, outra maiúscula, "1" ou o título no lugar), a citação era descartada mesmo existindo no artigo. Agora:
- o artigo é achado pelo código mesmo fora do formato (sem prefixo, DOI, número na lista ou título);
- se o trecho não está no artigo citado, ele é procurado nos outros artigos e, se estiver em algum, a citação vai para esse.

A conferência continua rígida: o trecho tem de existir no texto do artigo. Citação inventada continua virando especulação.

**Artigos lidos quando nenhuma citação é conferida** (pedido da Giulia, 03/12): se a IA escreveu a partir dos artigos mas nenhum trecho pôde ser conferido, em vez de "Sem fonte acadêmica indexada" vai um card **"Citações não conferidas"** com a resposta e a lista **"Artigos lidos (citações não conferidas)"**, com link. O aluno vê de onde veio, e nenhuma fonte é inventada.
- Os artigos lidos ficam num campo próprio do card (`lidos`, só em especulação), separado de `fontes`: aparecem sem o ✓ e sem a cor da confirmação, não contam como fonte na profundidade do estudo e não entram no blueprint.

A ordem fica: 1) resposta com fontes conferidas, com o JSON limpo; 2) a resposta com os artigos lidos (citações não conferidas); 3) a resposta sem fontes (web ou modelo); 4) o erro, sempre com a etapa.

### Grupo 2: board (itens 4 a 8)

- **"Pessoas" dentro do board** (`components/estudos/ConvitesBoard.tsx`): a janela agora se alinha pela borda esquerda do botão e é empurrada para caber dentro do board (`deslocamentoDentroDoBoard`), com altura máxima até o fundo do board e rolagem (`alturaMaximaNoBoard`). Para o leitor, sem os botões de criar, ela não sai mais da tela.
- **"Pessoas" na frente da legenda:** a barra de cima subiu para `z-[94]` e a janela para `z-[110]`, acima da legenda (`z-[90]`).
- **Card em edição na frente** (`BoardEstudos.tsx`): o card arrastado fica em 60, o que está em edição em 55 e o que está em foco em 50, acima dos vizinhos.
- **Passos gerados sem cobrir cards** (`lib/estudos/harness.ts`, `deslocarColunaLivre`): se a coluna nova cair em cima de um card que já existe, ela inteira vai para o lugar livre mais próximo, sempre à esquerda do card de origem. Vale para o percurso e para a Resposta certeira.
- **Legenda:** agora abre e fecha pelo "?" também no computador (antes ficava sempre aberta no canto de baixo à esquerda) e aparece centralizada, acima do zoom. O "Ver tudo" deixa 76 px de margem embaixo.

### Grupo 3: Sala de Estudos (itens 9 a 11)

- **"Montando…"** (`components/blueprint/useBlueprint.ts` e `SalaBlueprint.tsx`): quando o chat da Sala de Estudos manda um pedido (`avisarPedidoEstudo`, em `StudyCoworkChat` e `useAuraChat`) e a pessoa **ainda não tem nenhum blueprint** (o caso do tutorial), a sala mostra "Montando…" em vez de "NENHUM BLUEPRINT AINDA". Ela relê a cada 3 s, por até 60 s, até o primeiro blueprint chegar. Quem já tem blueprint segue no ritmo normal (20 s); assim uma mensagem comum no chat não vira 20 pedidos ao servidor. Na conferência no Claude Code, isso foi restringido: a versão do Antigravity ligava o modo rápido em qualquer mensagem.
- **"Abrir board compartilhado"** (`StudyRoomContent.tsx` e `skin.tsx`): acompanha a skin (cartolina: papel e tinta marrom; barbie: vidro branco e ameixa; blueprint: como antes) e troca na hora quando a skin muda (`EVT_SKIN_SALA`). No celular, sobe para a esquerda, acima do zoom (`max-md:bottom-[68px] max-md:left-3`), e não cobre o − e o +.

Implementado com o Antigravity (grupos 2 e 3) e conferido no Claude Code; o grupo 1 foi feito no Claude Code.

## Testes automáticos

- `lib/estudos/harness-server.test.ts` (9, depois 25 com as correções de 03/12: artigos lidos quando nenhuma citação é conferida, código do artigo fora do formato, lacunas como objetos, evidência sem `claim`, `evidence` como texto, síntese vazia, consultas como texto, artigo sem título, `limparSintese`, `limparPlano` e as etapas novas):
  - caminho normal;
  - plano B quando a IA falha ao escrever e quando a conferência quebra;
  - artigo que não abre não derruba os outros;
  - etapa "buscar" e etapa "escrever" no erro;
  - as mensagens (sem "percursor").
- `components/estudos/ConvitesBoard.909.test.tsx` (5): a janela fica dentro do board para o leitor, em tela média e no celular; altura máxima com rolagem.
- `components/estudos/BoardEstudos.909.test.tsx` (5, com os artigos lidos sem ✓ e com link): barra acima da legenda; card em foco e em edição na frente; legenda recolhível no computador; margem do "Ver tudo".
- `lib/estudos/harness.909.test.ts` (2): a coluna gerada desvia de uma Pergunta à esquerda e de uma coluna longa.
- `components/blueprint/useBlueprint.909.test.tsx` (3): "Montando…" e releitura a cada 3 s até chegar; fim em 60 s; quem já tem blueprint não entra no modo rápido.
- `app/workstation/student/StudyRoomContent.909.test.tsx` (2): o botão segue a skin, inclusive trocando na hora; no celular sai de cima do zoom.
- `tsc`: 0 erros.
- Área (`components/estudos`, `components/blueprint`, `lib/estudos/harness*` e `StudyRoomContent`): 26 arquivos, 155 testes ✅.
- Suíte inteira (Windows): 67 falhas em 25 arquivos, **as mesmas do `main` sem a mudança** (conferido rodando esses 25 arquivos no `upstream/main`): CRLF, `EPERM` e scripts de Linux. Nenhuma é da Sala de Estudos.

## Como testar em produção

1. **Resposta certeira:** num card de Pergunta ("O que é regressão linear?"), clique em **Resposta certeira**. Deve aparecer uma resposta, nunca o erro. O melhor caso são cards **Confirmação** com ✓ e o artigo. Se nenhuma citação puder ser conferida, aparece **"Citações não conferidas"** com os **artigos lidos** (com link). Só sem artigo nenhum aparece "Sem fonte acadêmica indexada". Anote quantas Confirmações vieram.
2. **Se der erro:** a mensagem diz a etapa e não fala em "percursor". Anote a etapa.
3. **Caixa de erro:** a frase legível em linhas normais, com "Tentar de novo" e "✕" embaixo. Para forçar o erro, use F12 → Network → **Offline** e clique em Resposta certeira.
4. **"Pessoas" para o leitor:** na 2ª conta (como "Pode ver"), abra "Pessoas": a janela aparece inteira, sem cortar à esquerda.
5. **"Pessoas" na frente da legenda:** como dona, abra a legenda pelo "?", depois "Pessoas" e busque "ana". A janela fica na frente da legenda e rola dentro do board.
6. **Card em edição:** com dois cards encostados, dê duplo clique no de baixo. Ele fica por cima, e "Concluir edição" aparece inteiro.
7. **Passos gerados:** com uma Pergunta à esquerda de um Estudo, clique em "Gerar percurso" no Estudo. Os passos não nascem em cima da Pergunta.
8. **Legenda:** no computador, a legenda começa fechada e abre e fecha pelo "?". Depois de "Ver tudo", nenhum card fica embaixo do zoom.
9. **"Montando…":** numa conta **sem blueprint** (ou no tutorial), peça um estudo no chat. A Sala mostra "Montando…" e o blueprint aparece sozinho, sem recarregar.
10. **Botão na skin:** troque a skin para cartolina e para barbie. "Abrir board compartilhado" muda junto, sem ficar azul-marinho.
11. **Celular:** na Sala de Estudos com blueprint, o botão fica à esquerda, acima do zoom, e o − e o + clicam normalmente.

## Resultado dos testes

| Teste | Resultado |
|---|---|
| `tsc` | ✅ 02/12: 0 erros |
| Testes automáticos | ✅ 03/12: 25 novos (9 + 5 + 4 + 2 + 3 + 2); área 26 arquivos, 155 testes |
| Suíte inteira | ✅ 03/12: só as 67 falhas do Windows que o `main` já tem |
| Prévia (Antigravity) | ⚠️ 03/12: o `next build` passou, mas a prévia local não tem login (sem `.env.local` nem banco). Os itens foram conferidos no código compilado e nos testes; o teste na tela fica para produção |
| 1. Resposta certeira responde | ❌ 03/12, produção (computador): `502` em 20,5 s com "A Resposta certeira não respondeu agora — tente de novo." (sem etapa) → correção acima. ✅ 03/12, depois do deploy do #913: 3 cards de Confirmação (C-01 a C-03), cada um com o artigo no OpenAlex. Para melhorar depois: as fontes eram apostilas de curso, e o título dos cards descreve o texto em vez de responder |
| 2. Erro com a etapa | ⚠️ 03/12, produção: não fala mais em "percursor" ✅, mas veio sem etapa (o erro era depois da IA) → etapas "montar" e "salvar" na correção. Depois do deploy a Resposta certeira não falhou mais, então o erro não dá para forçar em produção; coberto pelos testes automáticos ✅ |
| 3. Caixa de erro legível | ✅ 03/12, produção (computador): a frase inteira em cima, "Tentar de novo" e "✕" embaixo, à direita |
| 4. "Pessoas" para o leitor | ✅ 03/12, produção, 2ª conta como "Pode ver" ("Só leitura" na barra): a janela inteira no computador (352 a 736 px de 1366) e no celular (15 a 360 px de 375) |
| 5. "Pessoas" na frente da legenda | ✅ 03/12, produção: a janela fica na frente da legenda |
| 6. Card em edição | ✅ 03/12, produção: o card em edição fica por cima, e "Concluir edição" aparece inteiro. ⚠️ Achado: editar um card perto da parte de baixo rola a área do board 243 px, e a barra de cima some sem jeito de voltar (vai para o card do board compartilhado, item 5b) |
| 7. Passos gerados | ✅ 03/12, produção: com a Pergunta à esquerda do Estudo, "Gerar percurso" criou 7 passos, nenhum em cima da Pergunta (cards de teste apagados depois) |
| 8. Legenda | ✅ 03/12, produção: começa fechada e abre e fecha pelo "?"; depois de "Ver tudo", nenhum card fica embaixo do zoom. Obs.: num board de 34 cards o "Ver tudo" cai para 13% |
| 9. "Montando…" | ✅ 03/12, produção, conta sem blueprint: "Montando…" na Sala uns 7 s depois de pedir no chat; o blueprint chegou em uns 10 s e abriu sozinho, sem recarregar |
| 10. Botão na skin | ✅ 03/12, produção: cartolina (papel e tinta marrom) e barbie (vidro branco, texto rosa-escuro); voltou para blueprint depois |
| 11. Celular | ✅ 03/12, produção (375 px): "Abrir board compartilhado" à esquerda, acima do zoom; o − e o + clicam (nada por cima deles). ⚠️ Achado: ao abrir "Pessoas", a área do board rola 51 px para o lado e corta a esquerda (mesmo defeito do item 6) |
