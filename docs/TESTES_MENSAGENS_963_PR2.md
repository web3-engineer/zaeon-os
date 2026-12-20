# Testes — Mensagens: online, ações do topo, Criar grupo e Estudam com você (#963 PR 2)

Card: #963. A PR 1 (#964) fez a parte visual. Esta faz os itens 10, 11 e 15 e o que ficou fora da "Nova conversa" porque precisava de servidor.

## O que mudou

### 10. "online" e "visto por último"
**Como o site sabe:**
- Toda tela do Laboratório já perguntava ao servidor quantas mensagens não lidas a pessoa tem, a cada minuto. A tela das Mensagens pergunta a lista a cada 20 s.
- Agora cada uma dessas perguntas também guarda a última vez que a pessoa apareceu (`User.vistoEm`). O servidor grava no máximo uma vez por minuto, mesmo com várias abas abertas.
- Quem apareceu há menos de 3 minutos está **online**.

**O que aparece:**
- Na lista: uma bolinha verde na foto de quem está online.
- No topo da conversa, a bolinha e um destes textos:
  - "online", em verde;
  - "visto por último hoje às 14:05";
  - "visto por último ontem às 09:12";
  - "visto por último em 03/12".
- Quem está digitando aparece como "digitando…", que vem antes de tudo isso.

**Quem vê:** só quem tem conversa privada com a pessoa. Nos grupos, o topo continua dizendo "grupo".

**Por que não a presença do Pusher:** ela só sabe quem está com AQUELA conversa aberta. Não sabe se a pessoa está no site.

### 11. Ações do topo
- **Buscar** (lupa): abre um campo "Buscar nesta conversa".
  - Mostra só as mensagens com o termo, sem ligar para acento nem maiúscula, e diz quantas achou ("1 mensagem", "Nada encontrado").
  - O Esc ou o × fecham a busca.
  - A busca olha as mensagens que já estão carregadas (as últimas 60).
- **Ver perfil** (só na conversa com pessoa): abre o perfil dela, o mesmo do "Ver perfil" do Escritório.
- **Menu ⋮**, com "Silenciar conversa" ou "Reativar notificações":
  - A conversa silenciada não conta no número de não lidas da barra lateral.
  - Na lista, ela ganha um sino cortado e o número fica cinza.
  - Vale só para quem silenciou: fica guardado em `CanalLeitura.silenciada`.
  - Se o servidor recusar, a lista volta como estava e aparece o aviso.

### 15. Lista de estudos da barra lateral no tema claro
- **Antes:** os nomes dos estudos na barra lateral e no Menu do celular eram brancos fixos, quase invisíveis no tema claro. Achado no teste do #947 em produção.
- **Agora:**
  - Os nomes usam `--lateral-tinta` e `--lateral-suave` (em `app/globals.css`): escuros no claro, o mesmo branco de antes no escuro.
  - O âmbar do estudo aberto também segue o tema: a lista da barra lateral ganhou `z-tema`.

### Nova conversa
- **"Criar grupo"**, no topo da janela:
  - Abre "Novo grupo", com seta para voltar, o campo "Nome do grupo" e "Quem entra", a lista dos seus contatos com caixas de marcar.
  - O botão diz "Criar grupo com 2 pessoas", cria o grupo e já abre a conversa.
  - O servidor (`POST /api/mensagens/grupo`) só aceita os seus contatos, quem tem conversa privada com você, para ninguém ser posto num grupo por um estranho. O limite é de 30 pessoas.
  - O grupo começa sem agentes. Por ser um canal com membros, aparece também no Escritório.
- **"Estudam com você"**:
  - Mostra quem divide um estudo com você, como dono ou membro, com o nome do estudo, e só quem ainda não é contato.
  - Um clique abre a conversa sem convite, pela mesma rota da foto na Sala de Estudo (`POST /api/mensagens/pessoa`).
  - A lista vem do `GET /api/mensagens/pessoa`, com até 20 pessoas.

### Banco
Dois campos opcionais novos no Mongo: `User.vistoEm` e `CanalLeitura.silenciada`. Não precisa de `db push`; as contas antigas só não têm o campo.

## Testes automáticos

### `components/mensagens/Mensagens.963pr2.test.tsx` (13 testes)
- **"online" e "visto por último":**
  - o texto do topo: online até 3 min, depois "visto por último" hoje, ontem ou com data; o "digitando…" vem antes;
  - a bolinha verde só em quem está online, na lista e no topo; quem saiu há tempo tem o "visto por último" e nenhuma bolinha.
- **Buscar na conversa:** filtra sem acento nem maiúscula, diz quantas achou e o Esc fecha; os avisos do sistema não entram na busca.
- **Ver perfil:** abre o perfil da pessoa certa.
- **Silenciar:**
  - grava no servidor, a lista mostra o sino cortado, e o menu passa a oferecer "Reativar";
  - o número da conversa silenciada fica cinza;
  - se o servidor recusar, volta como estava e avisa.
- **Estudam com você:** não repete quem já é contato e abre a conversa sem convite.
- **Criar grupo:** o botão fica desligado sem nome e sem ninguém; com nome e contatos marcados, cria e abre o grupo; a seta volta para a busca.
- **Item 15:** sem branco fixo, com as variáveis certas no claro e no escuro.

### `app/api/mensagens/route.963pr2.test.ts` (13 testes)
- **A presença:**
  - online e os textos;
  - a gravação acontece no máximo uma vez por minuto e nunca derruba a rota;
  - se o banco falhar, a lista sai sem o "visto por último".
- **A lista:** ela e o número de não lidas guardam a presença; o "visto por último" e o silêncio voltam na lista; a conversa silenciada fica fora do número de não lidas.
- **O silenciar:** funciona em conversa que você lê; recusa conversa alheia, pedido inválido, quem não entrou, outra origem e flag desligada.
- **O grupo:**
  - entram os seus contatos dos dois lados (quem você convidou e quem te convidou);
  - o nome sai sem espaços sobrando;
  - quem não é contato não entra;
  - não cria sem nome, sem ninguém ou com mais de 30 pessoas;
  - recusa quem não entrou e outra origem.
- **"Estudam com você":** dono e membros, cada pessoa uma vez, sem você mesma; lista vazia sem estudos; recusa quem não entrou.

Os testes que já existiam continuam passando: Mensagens, canal, Escritório, estudo, Laboratório e perfil, 128 arquivos e 1479 testes. `tsc` limpo.

## Suíte inteira

Rodada no Windows em 12/12: 1079 arquivos passaram, 29 falharam e 4 foram pulados (testes: 10562 passaram, 72 falharam, 132 pulados). As 29 falhas são as conhecidas do Windows e da vitrine, as mesmas da rodada da PR 1 e da `main`. Nenhuma falha nova.

## Para testar depois do deploy (com duas contas)
- **Conta A aberta no Laboratório e conta B nas Mensagens:**
  - a B vê a bolinha verde e "online" na conversa com a A;
  - 3 minutos depois de a A sair, aparece "visto por último hoje às …".
- **Buscar:** um termo com acento, um sem resultado, e o Esc.
- **Ver perfil:** abre o perfil da pessoa.
- **Silenciar:**
  - a conversa ganha o sino cortado, e mensagens novas nela não aumentam o número da barra lateral;
  - "Reativar" volta ao normal.
- **Criar grupo:** com dois contatos, o grupo aparece para os três, nas Mensagens e no Escritório.
- **Estudam com você:** aparece quem está num estudo seu e ainda não é contato; o clique abre a conversa.
- **Tema claro:** os nomes dos estudos na barra lateral (computador) e no Menu (celular) ficam legíveis, e o estudo aberto aparece em âmbar escuro.

## Não coberto aqui
- **Esconder o "visto por último":** não há opção para isso, como existe no WhatsApp. Se quiserem, é um card novo.
- **Busca:** fica nas mensagens já carregadas; não procura no histórico inteiro.
- **Tela:** não há prévia local; a primeira olhada de verdade é depois do deploy.

## Revisão do Sourcery (#965)
Corrigido, com teste:
- **Silenciar não marca nada como lido:** o cursor novo nasce sem leitura. Se outro pedido criar o mesmo cursor ao mesmo tempo, o silêncio vira um update, sem erro 500.
- **Rede caiu:** se a rede cai no meio do silenciar, a tela relê a lista em vez de desfazer às cegas.
- **Lista atrasada:** uma lista que saiu antes de gravar não desfaz o silêncio.
- **Agente silenciado:** a conversa com o agente silenciada volta marcada na lista.
- **Sala de Estudo:** conversa silenciada não abre a barra de chat sozinha. O número continua.
- **Aba escondida:** a aba escondida pergunta o selo com `?fundo=1` e não conta como online.
- **Relógio adiantado:** um "visto" muito no futuro não aparece como online. Até 1 minuto de folga continua online.
- **"Estudam com você":**
  - os meus estudos e os em que entrei ficam juntos, o mais recente primeiro;
  - a leitura de matrículas tem teto, e os membros de cada estudo são separados numa passada só.
- **Teste do teto de 30 pessoas:** confere a mensagem do teto.

Ficou de fora: grupo duplicado se a resposta se perder (o botão já trava enquanto cria) e contatos além das 50 conversas mais recentes no "Criar grupo".

Testes depois das correções do Sourcery (13/12):
- **Testes da área:** Mensagens, estudo, rota e lib das Mensagens. Deram 69 arquivos e 643 testes, todos passaram.
  - `route.963pr2.test.ts` foi para 17 testes.
  - `Mensagens.963pr2.test.tsx` ganhou o teste da rede caindo.
- **`tsc`:** limpo, depois de corrigir um erro de tipo no `Mensagens.tsx` (`i.id` podia ser vazio).
- **Suíte inteira:** não foi rodada de novo depois dessas correções. Valeu a rodada de 12/12, e a CI rodou tudo.

## CI
- **Fork (#105):** passou duas vezes. A primeira levou 14m33s; a segunda, depois das correções do Sourcery, 11m51s.
- **Upstream (#965):**
  - falhou duas vezes sem rodar nada, porque a conta do GitHub estava bloqueada por cobrança;
  - depois que o Martinez acertou a cobrança, rodou de novo e passou em 10m29s.
- **Merge e deploy:** merge em 13/12 (ae7b7ecf). O deploy passou: começou 22:47 e terminou 23:00 (UTC).

## Teste em produção (13/12, depois do deploy do ae7b7ecf)

Conta de teste em zaeon.com.br, pelo navegador do Claude, em 1366×657 e no celular (375×812), nos temas escuro e claro. Junto, a conta da Giulia, para o online.

- **Online e "visto por último":**
  - com a conta da Giulia fora havia 9 minutos, a conta de teste via "visto por último hoje às 20:30";
  - assim que a Giulia entrou no Laboratório, apareceram a bolinha verde e "online". OK.
- **Topo da conversa:** aparecem Buscar, Ver perfil e ⋮. OK.
- **Buscar:** "explicacao", sem acento, achou "explicação" (1 mensagem). O Esc fecha e volta tudo. OK.
- **Silenciar:** o sino cortado aparece na lista, e o servidor gravou `silenciada`. "Reativar notificações" desfez. OK.
- **Ver perfil:** abre o perfil da pessoa. Mas o "Voltar" leva ao Escritório (achado 1).
- **Nova conversa:** tem Criar grupo, Seus contatos e Agentes. O formulário do grupo mostra "Quem entra (1)" e "Criar grupo com 1 pessoa". O grupo não foi criado, para não pôr ninguém num grupo de verdade. OK.
- **Estudam com você:** a rota devolveu 1 pessoa, que já é contato, então a seção não aparece, como deve ser. O clique não foi testado: não há colega que ainda não seja contato.
- **Barra lateral no tema claro (item 15):** legível no notebook e no Menu do celular. OK.
- **Celular:** a conversa, a janela de Nova conversa e o voltar funcionam, sem nada cortado. OK.

Achados (anotados no card novo das Mensagens, nada corrigido):
1. O "Voltar" do perfil aberto nas Mensagens leva ao Escritório. O endereço continua com `?tab=mensagens`.
2. O "Nova conversa" fica no fim da lista e só aparece rolando em 1366×768. Já era assim antes do #963.
3. A dica "Esc fecha" aparece no celular.
4. A prévia do grupo mostra "Você: … aceitou o convite", que é um aviso do sistema.

Prints locais em `prints-teste-963-producao/` e desenhos do "depois" em `prints-mensagens-depois/` (não vão para o repositório).
