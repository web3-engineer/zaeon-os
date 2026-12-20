# Testes — #978 PR 2 Mensagens: responder, reações, apagar/editar, arquivar e velocidade

Card: #978. Branch: `978-mensagens-pr2`, a partir da main do upstream (6eed84c4, depois do merge da PR 1, #979).
A PR 2 junta os itens 7 a 14 do card. Reverter é seguro: nada é apagado do banco (apagar só marca) e os campos novos são opcionais.

## O que mudou

7. **Responder a uma mensagem.**
   - No menu da mensagem, "Responder". Aparece um aviso em cima do campo ("Respondendo a Giulia" e o começo da mensagem), com um X. O Esc também desiste.
   - A resposta mostra, no alto do balão, o nome de quem escreveu e o começo da mensagem respondida (até 120 letras, uma linha). Tocar nesse trecho leva até a original e pisca a borda dela.
   - Se a original foi apagada para todos, o trecho diz "Mensagem apagada".
   - O servidor só aceita responder a uma mensagem da mesma conversa. Um id de outra conversa é ignorado e o texto dela não vaza.
8. **Reações.**
   - No menu da mensagem, uma fileira com 👍 ❤️ 😂 ✅ ❓. Uma reação por pessoa: a mesma de novo tira, outra troca (como no WhatsApp).
   - As reações aparecem embaixo do balão. A minha fica marcada em ciano, e tocar nela tira. O número só aparece com 2 ou mais.
   - Aparece na hora para quem reagiu. Se o servidor recusar, volta atrás e avisa. Para quem está com a conversa aberta, chega ao vivo.
9. **Editar e apagar mensagem.**
   - "Editar": só a minha e só até 15 minutos depois de enviar. O texto vai para o campo, com o aviso "Editando mensagem". Enter ou ➤ salvam. O X ou o Esc cancelam e devolvem o que eu estava escrevendo antes. O balão editado mostra "editada" ao lado da hora.
   - "Apagar" pergunta antes ("Apagar mensagem?"):
     - "Apagar para mim" vale para qualquer mensagem e some só da minha tela;
     - "Apagar para todos" vale só para a minha, até 24 horas. No lugar fica "Mensagem apagada", em itálico e com o ícone 🚫.
   - O texto apagado para todos não vai mais para a tela de ninguém: nem na conversa, nem na prévia da lista, nem no trecho de quem respondeu.
   - Também tem "Copiar texto".
   - Como abrir o menu: no computador, a setinha que aparece ao passar o mouse ao lado do balão, ou o botão direito. No celular, segurar a mensagem por meio segundo.
10. **Arquivar e apagar a conversa** (no menu ⋮ do topo da conversa).
    - "Arquivar conversa": a conversa sai de "Conversas" e vai para "Arquivadas (N)", no fim da lista, fechado. Buscando, abre sozinho. Arquivar também desafixa. Se chegar mensagem nova, a conversa volta sozinha para a lista. "Desarquivar" traz de volta.
    - "Apagar conversa" pergunta antes ("Some só para você"). Confirmando, a conversa fecha e some da minha lista, e o histórico fica limpo só para mim. A outra pessoa continua com tudo. Se chegar mensagem depois, a conversa volta só com o que veio depois.
11. **O alfinete não anda de lugar.** Na fixada com mensagem nova, o número fica no lugar do 📌, como no Telegram. A prévia ocupa o espaço que sobra.
12. **O "1" da barra lateral cai na hora.**
    - Abrir a conversa já desconta da barra e do título da aba, antes de gravar no servidor.
    - Antes levava 3 a 4 s. No teste em produção da PR 1, foram 4 s: 1,5 s de espera mais cerca de 1 s do servidor, duas vezes.
13. **Mensagem chegou com a conversa fechada: a lista e a barra mudam na hora.**
    - Antes, a lista só perguntava a cada 20 s e a barra a cada 60 s.
    - Agora cada pessoa ouve um canal ao vivo só dela (`private-mensagens-<id>`). Quando chega mensagem em qualquer conversa dela, a barra e a lista perguntam de novo.
14. **Servidor mais rápido.**
    - O resumo (o número da barra) contava as não lidas com uma consulta por conversa. Agora é uma consulta só, e o resto roda em paralelo.
    - Antes, em produção, o resumo levava de 1,0 a 1,2 s e a lista 1,2 s.
    - As duas rotas agora mandam o cabeçalho `Server-Timing`, que mostra no DevTools quanto tempo levou cada parte.

## Para o `@web3-engineer`
- **Banco:** só campos novos e opcionais. Não precisa de `db push`, e as mensagens antigas saem iguais a antes.
  - `CanalMensagem`: `respondeA`, `reacoes`, `editadaEm`, `apagadaEm`, `apagadaPara`.
  - `CanalLeitura`: `arquivada`, `apagadaAte`.
- **Nada é apagado de verdade:** "apagar" só marca (`apagadaEm` / `apagadaPara` / `apagadaAte`). Reverter a PR traz tudo de volta como era.
- **Rotas novas:**
  - `PATCH` e `DELETE /api/canal/[id]/mensagem/[mid]` (editar; apagar para mim ou para todos);
  - `POST /api/canal/[id]/mensagem/[mid]/reacao`;
  - `POST /api/mensagens/arquivar`;
  - `POST /api/mensagens/apagar` (só para mim; o `DELETE /api/canal/[id]` de sempre continua sendo o do dono, para todos).
- **Todas as rotas novas conferem:** mesma origem, login, se a pessoa está na conversa e se a mensagem é dessa conversa.
- **Pusher:** a página abre mais uma conexão por pessoa (o canal `private-mensagens-<id>`; o `pusher-auth` só deixa cada um entrar no seu). Há também um evento novo no canal da conversa, `mensagem-mudou`. Sem as chaves do Pusher, tudo funciona como antes, perguntando de tempos em tempos.
- **Cabeçalho `Server-Timing`** nas rotas `GET /api/mensagens` e `?resumo=1`.

## Testes automáticos
- **Novos:**
  - `lib/mensagens/acoes.test.ts`: 10 testes das regras (reação uma por pessoa, prazos de editar e apagar, o trecho da resposta, o que some da lista).
  - `lib/canal/server.978pr2.test.ts`: 6 testes. A mensagem antiga sai igual; a apagada não leva o texto; o trecho da resposta, só da mesma conversa.
  - `app/api/canal/[id]/mensagem/[mid]/route.test.ts`: 10 testes. Editar, apagar para mim e para todos, reagir, prazos e quem pode (IDOR).
  - `app/api/mensagens/route.978pr2.test.ts`: 8 testes. Arquivar, apagar conversa e a lista escondendo e mostrando de volta.
  - `app/api/canal/[id]/mensagem/route.test.ts`: +3 testes do `respondeA`.
  - `app/api/canal/[id]/route.test.ts`: +2 testes. O que apaguei não volta ao abrir.
  - `components/mensagens/Mensagens.978pr2b.test.tsx`: 12 testes da tela (responder, reagir, editar, apagar, segurar no celular, arquivar, apagar conversa).
  - Dos itens 11 a 14:
    - `components/mensagens/Mensagens.978pr2.test.tsx`: 8 testes;
    - `lib/mensagens/aoVivo.test.ts`: 4 testes;
    - `app/api/canal/pusher-auth/route.test.ts`: +3 testes;
    - `app/api/mensagens/route.test.ts`: +1 teste (uma consulta só);
    - `app/api/canal/[id]/mensagem/route.test.ts`: +1 teste ("chegou").
- **Ajustados:** os testes antigos das rotas de lista e de conversa ganharam o `groupBy`, o `canalLeitura` e o `comRespostas` nos mocks.

## Testes rodados
- **Testes da área, um arquivo por vez (15/12):** 57 arquivos das Mensagens e do canal (`components/mensagens`, `app/api/mensagens`, `app/api/canal/[id]` e `mensagem`, `lib/mensagens`, `lib/canal`) passaram.
  - O `app/api/canal/[id]/route.foto.test.ts` falhou porque o mock dele não tinha o `canalLeitura` e o `comRespostas`. Ganhou os dois e passou 3/3.
- **Testes novos, cada um sozinho:** acoes 10/10, server.978pr2 6/6, `[mid]/route` 10/10, route.978pr2 8/8, mensagem/route 52/52, `[id]/route` 22/22, Mensagens.978pr2b 12/12.
- **tsc:**
  - Achou um erro de tipo no `acoes.test.ts` (o `autorAvatar: null` no teste do `trocarMensagem`). Corrigido; o arquivo passou de novo 10/10.
  - Depois disso, limpo.
- **Suíte inteira, 1ª rodada (15/12):** só a lista das falhas (o filtro cortou os totais). Falharam skills, Docker, docx, `runChatTurn`, orquestra, vitrine e Noether. Nenhuma falha nas Mensagens.
- **Suíte inteira, 2ª rodada (15/12, 914 s):** 1085 arquivos passaram, 36 falharam e 4 foram pulados. Testes: 10707 passaram, 80 falharam e 132 foram pulados.
  - **Nenhuma falha nas Mensagens nem no canal.** Nenhum arquivo que falhou usa o que esta PR mudou. O único que bateu na busca foi o `lib/orquestra/conversa.test.ts`, só porque tem `mensagens/` no caminho de uma rota do admin.
  - **São as falhas conhecidas do Windows:**
    - as skills e o `docker-compose` são lidos com CRLF;
    - o `lib/conselho/c3` compara caminhos com `/`;
    - os testes de agentes, octa, forja e whatsapp estouram o tempo com a máquina cheia.
  - São 7 arquivos a mais que as 29 da PR 1; a máquina estava mais lenta (914 s contra 435 s). Para conferir, 4 deles rodaram sozinhos:
    - `lib/orquestra/conversa` e `lib/blueprint/busca` passaram;
    - `lib/estudos/vitrine` falhou com "aba Skills vazia", e `lib/flags/recibo` com "serviço web no compose". As duas falhas vêm de ler arquivos com CRLF.
  - O snapshot da `ArvoreNeuronal` mudou com a suíte e foi restaurado.

## Para testar depois do deploy
Conta de teste em zaeon.com.br, no notebook (1366×657) e no celular (375×812), nos dois temas.
1. **Responder:** na conversa com a Aura, a setinha ao lado de um balão → Responder → mandar. O trecho aparece no alto do balão. Tocar no trecho leva até a original.
2. **Reações:** reagir com 👍; tocar de novo tira; trocar por ❤️. No celular, segurar a mensagem abre o menu.
3. **Editar:** editar uma mensagem minha recente → aparece "editada". Cancelar devolve o rascunho.
4. **Apagar:** "Apagar para todos" numa minha → "Mensagem apagada". "Apagar para mim" numa da Aura → some.
5. **Arquivar:** ⋮ → Arquivar conversa → vai para "Arquivadas (1)", no fim da lista. Desarquivar volta.
6. **Apagar conversa:** ⋮ → Apagar conversa → confirmar. A conversa fecha e some da lista. Mandar mensagem de novo para a Aura: volta só com a nova.
7. **Velocidade:** abrir uma conversa com não lidas: o "1" da barra e o título da aba caem na hora. Com a conversa fechada, uma resposta da Aura aparece na lista em menos de 1 s.
8. **Server-Timing:** no DevTools, aba Rede, `GET /api/mensagens` mostra o tempo de cada parte.

## Não coberto aqui
- Sem prévia local: o visual (menu, chips das reações, trecho da resposta, "Arquivadas") só vai ser conferido em produção.
- O ao vivo entre duas pessoas (reação ou edição chegando para a outra pessoa) só foi testado com o Pusher de mentira.

## PR
- **Fork:** giu8550/zaeon-os#110 (commit 8cb2927d), aberta em 15/12 com Auto-fix ligado. CI do fork (build-test) passou em 10m42s (run 49657461529).
- **Upstream:** web3-engineer/zaeon-os#980, aberta em 15/12 com Auto-fix ligado. CI do upstream (build-test) passou em 10m42s (run 49670551329); MERGEABLE/CLEAN.
- **Merge:** mesclado no upstream em 16/12 00:17 UTC (merge 69e2d8bb). PR do fork #110 fechado com o comentário padrão. Sourcery não revisou (a PR passa do limite de 150 mil caracteres de diff); sem resposta.
- **Deploy (VPS):** 00:18 → 00:32 UTC de 16/12, sucesso (guard e deploy verdes no commit 69e2d8bb).

## Teste em produção (16/12, depois do deploy)
Conta de teste em zaeon.com.br, na conversa com a GIULIA, no notebook (1366×657) e no celular (375×812). Prints guardados só no computador.
1. **Reagir:** o menu (seta ao passar o mouse) mostrou 👍 ❤️ 😂 ✅ ❓, Responder, Copiar texto, Editar e Apagar. O 👍 virou o chip "👍 1, você reagiu (tocar tira)" embaixo da bolha. **OK**
2. **Responder:** o aviso "Respondendo a você" apareceu acima do campo, com o trecho. A resposta saiu com a citação da mensagem original. **OK**, com o achado A.
3. **Editar:** o campo veio com o texto e o aviso "Editando mensagem". O Enter salvou e a bolha ganhou "editada". **OK**
4. **Apagar para todos:** a confirmação "Apagar mensagem?" mostrou Apagar para todos, Apagar para mim e Cancelar. A bolha virou "Mensagem apagada" (sem a reação), e a citação na resposta também virou "Mensagem apagada". Depois de recarregar a página, continuou assim (a API devolve `apagada: true` e texto vazio). **OK**
5. **Apagar para mim:** na mensagem já apagada, o menu mostra só "Apagar". "Apagar para mim" tirou a bolha da tela e da resposta da API. A citação na resposta continua como "Mensagem apagada". **OK**
6. **Arquivar:** o ⋮ da conversa mostrou Silenciar, Fixar, Arquivar e Apagar conversa. Arquivar tirou a GIULIA da lista, apareceu "Arquivadas (1)" embaixo, e a API devolve a conversa em `arquivadas`. "Desarquivar" trouxe de volta e a seção sumiu. **OK**
7. **Celular:** a seta das ações não aparece (tela de toque); segurar a bolha abre o mesmo menu, inteiro na tela e acima do campo. **OK**
8. **Velocidade (Server-Timing):** 3 medidas de cada rota.
   - Resumo (`?resumo=1`): de 827 a 915 ms no total; no servidor, sessão ~200, canais ~200, leituras ~100, contagem ~100 ms. Antes: de 1,0 a 1,2 s.
   - Lista: de 927 a 949 ms; no servidor, sessão ~200, canais ~200, leituras ~100, últimas ~100, nomes ~100 ms. Antes: 1,2 s.
   - Cada consulta leva ~100 ms, o mesmo de uma ida e volta ao banco: o tempo agora é quase todo de rede até o banco, não de consulta lenta.
9. **Apagar conversa** (testado depois, com o OK da Giulia, na conversa em grupo "zaeon explica"): o ⋮ > Apagar conversa pediu confirmação ("Apagar a conversa? Some só para você.", Apagar e Cancelar). Ao confirmar, a conversa fechou e saiu da lista. A API não a devolve mais na lista e, ao abrir, devolve 0 mensagens. Depois de recarregar a página, continuou fora da lista. As outras pessoas do grupo não perdem nada. **OK**
10. **Ao vivo entre duas pessoas** (16/12, 08:42–08:47): a Giulia na conta dela (outro navegador) e eu na conta de teste, na mesma conversa.
    - **Número da barra:** com a conversa fechada do lado dela, mandei "teste ao vivo 1". O número da barra foi de 2 para 3, a lista mostrou a mensagem e a aba virou "(3)". Tudo na hora, sem recarregar. **OK**
    - **Reação:** reagi com 👍 e o 👍 apareceu na tela dela, sem recarregar. **OK**
    - **Editar:** editei a mensagem. O texto mudou na tela dela com "editada", e a prévia da lista também. **OK**, com o achado B.
    - **Apagar para todos:** a mensagem virou "Mensagem apagada" na tela dela, o 👍 sumiu e a prévia da lista virou "Mensagem apagada". **OK**
    - Ela apagou para ela uma mensagem que já estava apagada, e essa sumiu só da tela dela. **OK**
11. **Tocar na citação** (16/12): respondi a "Oi! 👋 Teste da PR 2…", de 14/12, que fica no alto da conversa. Ao tocar na citação da resposta, a conversa rolou até o alto (de 255 para 0 px) e a mensagem original ficou com a borda acesa em ciano por um instante. **OK**
12. **Copiar texto** (16/12): o item chama a cópia com o texto certo ("Oi! 👋 Teste da PR 2 das Mensagens"). Mas o navegador do painel do Claude bloqueia a área de transferência ("Write permission denied"), então a Giulia conferiu no Edge dela: copiou a mensagem "teste 978: respondendo a mensagem antiga" e, ao colar (Ctrl+V) no campo, saiu o texto certo. Na tela dela, a resposta chegou ao vivo com a citação "Oi! 👋 Teste da PR 2 das Mensagens". **OK**, com o achado C.

### Achados
- **A (pequeno):** na citação de uma mensagem minha, aparece o nome da conta, não "Você". O aviso acima do campo já diz "Respondendo a você". O WhatsApp mostra "Você" nos dois.
- **B (pequeno):** ao tocar em "Editar", o cursor fica no começo do campo, não no fim. Quem quer completar a frase escreve no lugar errado (no teste, saiu "(editei agora)teste ao vivo 1…"). A causa: `comecarEdicao` foca o campo antes de o texto da mensagem entrar nele. O WhatsApp põe o cursor no fim.
- **C (pequeno):** "Copiar texto" não dá nenhum retorno. Não aparece "Copiado", e, se a cópia falhar, o erro é engolido (`.catch(() => undefined)`, `Conversa.tsx:349`). O WhatsApp e o Telegram mostram "Mensagem copiada".
- **D (médio):** o menu da setinha abre dentro da conversa, embaixo da bolha, e empurra as mensagens seguintes para baixo (no teste da Giulia, a mensagem de baixo desceu). Perto do fim da tela, ele pode ficar atrás do campo de mensagem. No WhatsApp e no Telegram, o menu flutua por cima das outras mensagens, sem mexer em nada. Pedido da Giulia: flutuar por cima e ser responsivo. No notebook (1366×768) e no celular (375px), ele tem que caber inteiro na tela, abrindo para cima quando não houver espaço embaixo e nunca passando da borda. Com o toque (segurar a bolha), também.


