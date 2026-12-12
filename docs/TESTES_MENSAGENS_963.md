# Testes — Mensagens: conversa mais clara e "Nova conversa" (#963 PR 1)

Card: #963. Este PR faz a parte visual (itens 1 a 9, 12, 13 e 14). O PR 2 vai trazer "online", "visto por último" e as ações do topo (itens 10 e 11), porque precisam do servidor.

## O que mudou

### Conversa

| Item | Antes | Agora |
|---|---|---|
| 1. Quem falou | A minha bolha era um vidro azulado, quase igual à do outro no escuro | A minha bolha é ciano (`BOLHA_EU` em `lib/canal/vidro.ts`), com texto branco nos dois temas, e a do outro fica no vidro. O ✓✓ de lida fica em branco |
| 2. Foto no topo | O topo mostrava só a letra, mesmo com foto na lista | O topo usa a mesma foto da lista (`AvatarPessoa`) |
| 3. Cortes | O primeiro e o último item da lista e o "hoje" saíam cortados ao meio | A lista e a conversa esmaecem nas bordas, e a etiqueta do dia gruda no topo enquanto a conversa rola |
| 4. Texto do agente | "Toque para conversar" | "Conversar" |
| 5. Barra de rolagem | Larga, com setinhas, no Chrome e no Edge | Uma barra da Zaeon para o site todo (`app/globals.css`), detalhada abaixo |
| 6. Clipe | Emoji 📎 apagado e solto | Ícone num círculo com borda, com nome ("Anexar PDF") |
| 7. Contas sem foto | Círculo cinza com uma letra, igual para todo mundo | Inicial num círculo colorido. A cor é fixa por pessoa (`corDoAvatar`) e se repete em toda tela |
| 8. "digitando" | "Fulano está digitando…" logo embaixo de "Fulano" | "digitando…" na conversa a dois; no grupo continua dizendo quem é |
| 9. Três pontinhos | Só apareciam quando era um agente digitando | Aparecem também quando é uma pessoa, no fim da conversa |

Como funciona a barra de rolagem do item 5:
- Ela reserva 10 px, mas aparece com 4 px. O truque é uma borda transparente no puxador.
- Com o mouse por cima, ela engorda e escurece.
- Não tem setinhas e segue a cor do tema.
- O Firefox fica com a barra fina dele, que já faz isso sozinha.
- As telas que já têm a própria barra (a Sala, com `.custom-scrollbar`) continuam iguais.

Os nomes continuam os da conta (`name`). A Zaeon não tem outro campo de nome de exibição, então quem aparece como "andressa.silva" precisa trocar o nome no próprio perfil.

### Moldura do Laboratório (`app/research-lab/page.tsx`)

**12. Ícone do Perfil cortado.** Em tela baixa, a lista da barra lateral não cabia, e o último ícone (o do Perfil, com o número das notificações) saía cortado ao meio. Agora os vãos encolhem e o pé da lista esmaece. Se ainda não couber, dá para ver que a lista rola.

**13. Espaço mal dividido.** Vale para tela baixa no computador (altura de até 720 px, como o notebook de 1366×768 com o navegador aberto):
- o Laboratório começa a 84 px do topo, em vez de 100 px;
- o quadro desce até 24 px do pé;
- a barra lateral acompanha.

Nas Mensagens, o quadro agora começa alinhado com a barra lateral. Antes começava 16 px mais baixo.

### Nova conversa (item 14) — `components/mensagens/NovaConversa.tsx`

Antes, era a caixa de convite do Escritório: falava em "escritórios de turma e aberto", repetia a explicação, não tinha título nem × e só convidava.

Agora:
- **Abrir e fechar:** título "Nova conversa" e ×. O Esc também fecha, e o foco volta ao "+ Nova conversa".
- **Busca:** um campo só, já com o cursor: "Buscar pessoa ou digitar e-mail".
- **Sugestões:** sem nada digitado, aparecem até 5 contatos e 5 agentes, com foto. Um clique abre a conversa.
- **Digitando:** a lista filtra. Se ninguém da lista bater, aparece a linha "Convidar …", que usa a mesma rota de antes (`POST /api/canal/convites`). A resposta aparece ali mesmo, em verde ou em vermelho, sem fechar a janela.
- **Pé da janela:** uma frase só: "O convite chega no sino da pessoa."

O que ficou fora, porque precisa de servidor novo, e vai para o PR 2:
- **"Criar grupo":** hoje um grupo é um escritório, que se cria e se preenche por convites. Isso não cabe só no visual.
- **"Estudam com você":** não existe uma rota que liste as pessoas dos meus estudos.
- **Convidar quem não tem conta:** a rota só convida quem já tem conta na Zaeon e responde "Ninguém com esse e-mail na Zaeon". A janela mostra essa resposta e não promete mandar e-mail.

## Testes automáticos

`components/mensagens/Mensagens.963.test.tsx` tem 14 testes. Eles verificam:
- **Bolhas:** a minha é ciano, a do outro fica no vidro, e o ✓✓ é branco.
- **Contas sem foto:** o avatar colorido tem a mesma cor para a mesma pessoa, e quem tem foto mostra a foto.
- **"digitando":** sem o nome na conversa a dois e com o nome no grupo.
- **Topo da conversa:** a mesma foto da lista; o clipe tem ícone e nome.
- **Agentes:** aparece "Conversar", e não "Toque para conversar".
- **Nova conversa:**
  - tem título, ×, o cursor na busca e nenhum "escritório";
  - mostra contatos e agentes, e um clique abre a conversa e fecha a janela;
  - fecha no × e no Esc, com o foco de volta;
  - convida pelo e-mail e mostra a resposta na janela;
  - mostra o aviso de erro em vermelho.
- **Pelo código:** a barra de rolagem (fina, grossa no hover, sem setinhas, dois temas), a tela baixa do Laboratório, a lista da barra lateral, o dia grudado no topo e o esmaecer.

Os testes que já existiam de Mensagens, Escritório, canal, JanelasDeChat e Laboratório continuam passando: 43 arquivos, 666 testes.

Também testei a barra de rolagem na Zaeon publicada, no Chromium, com o CSS colocado de forma temporária e tirado logo depois. A barra fica fina e sem setinhas na lista das Mensagens.

## Suíte inteira

Rodada no Windows em 11/12: 1075 arquivos passaram, 31 falharam e 4 foram pulados (testes: 10531 passaram, 74 falharam, 132 pulados). Nenhuma falha é das Mensagens, do canal, do Escritório ou do Laboratório.
- 29 são as falhas conhecidas do Windows e da vitrine, as mesmas da rodada do #947 PR 2, e falham igual na `main`.
- `lib/agent/runChatTurn.test.ts` falhou com a máquina carregada; sozinho, ele passa.
- `lib/conselho/c3.test.ts` (do Conselho, que entrou na main agora) falha no Windows porque o teste compara caminhos com `/` e o Windows usa `\`. Não tem relação com este PR.

`tsc` limpo.

## Para testar depois do deploy

- **Notebook 1366×768 (Firefox e Chrome), tema escuro e claro:**
  - a minha bolha em ciano;
  - a foto no topo da conversa;
  - nada cortado na lista nem na barra lateral (o Perfil inteiro);
  - a barra de rolagem fina, que engorda com o mouse;
  - o "digitando…" com os três pontinhos, com outra pessoa digitando.
- **"Nova conversa":**
  - abrir, fechar no × e no Esc;
  - buscar um contato e abrir a conversa;
  - convidar um e-mail que não existe e ver o aviso.
- **Celular (375×812):**
  - a lista e a conversa em tela cheia;
  - a "Nova conversa" cabe na tela.
- **Outras telas do Laboratório em tela baixa:** conferir que a Sala de Estudos, a Pesquisa e o Escritório seguem bem com o topo a 84 px.

## Não coberto aqui

- Não há prévia local. O visual foi conferido pelo código e pelos testes; a primeira olhada de verdade é depois do deploy.
- Os itens 10 e 11 e o que ficou fora da "Nova conversa" vão para o PR 2.
