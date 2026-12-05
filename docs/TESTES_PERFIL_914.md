# Testes — #914: Perfil com todas as notificações num lugar só, com pop-up

## O que muda

### Grupo 1: as notificações juntas

- **Regras** (`lib/notificacoes/central.ts`, puro): o sino do Escritório (`lib/canal/sino.ts`) foi reaproveitado para 4 origens:
  - `amizade` (`ConnectionRequest`);
  - `escritorio` (`CanalConvite`), com as frases do próprio sino;
  - `board` (`ConviteBoard`);
  - `sala` (`ConviteEstudo`).
- **A lista:** os recebidos pendentes vêm primeiro, os mais novos antes. Depois vem o histórico (o que já foi respondido), com até 20 itens. Os enviados que ainda estão pendentes não entram, porque não pedem nada de quem olha.
- **O selo:** conta os pendentes recebidos mais as respostas aos seus convites que chegaram depois da última vez que você abriu a lista. É a mesma regra do sino.
- **Leitura** (`lib/notificacoes/server.ts`): lê as 4 tabelas que já existem, **sem tabela nova e sem `prisma db push`**. Cada origem falha sozinha, então um erro no Escritório não apaga as amizades. O Escritório só entra com a flag dele, e a sala nova só com `ESTUDO_ARTEFATO`. Convite de board ou de estudo que sumiu, ou cujo dono mudou, não aparece (é a mesma regra de `/api/estudos/convites`).
- **Rota** `app/api/notificacoes/route.ts`:
  - `GET` devolve `{ itens, contador, sino }`;
  - `POST { acao: "visto" | "limpar" }` grava no **mesmo** `CanalSino` do sino do Escritório.
  - Não depende da flag do Escritório.
- **Aceitar e Recusar** usam a rota que cada tipo **já tem**:
  - `PATCH /api/network/respond` (amizade);
  - `POST /api/canal/convites/[id]` (Escritório);
  - `POST /api/estudos/convites/[id]` (board);
  - `POST /api/estudo/convites/[id]` (sala).

### Grupo 2: o Perfil recebe as notificações

- **Uma consulta só para o site inteiro** (`components/notificacoes/NotificacoesProvider.tsx`, em `app/layout.tsx`): roda ao entrar, a cada 60 s e quando a aba volta ao foco. Só com sessão.
- **Pop-up em qualquer página** (`PopupNotificacoes.tsx`, ao lado do `<Avisos />`):
  - no Laboratório, aponta para o botão Perfil;
  - fora dele, ou no celular, aparece no canto de cima, abaixo do menu;
  - botões **Aceitar e abrir** (ou só **Aceitar**, na amizade), **Recusar** e **Ver depois**. Esc vale como Ver depois;
  - **cada notificação abre o pop-up uma vez**: as já mostradas ficam no `localStorage`, por pessoa.
- **Aceitar e abrir:**
  - o board abre pelo link que o board já entende (`/research-lab?tab=sala-de-estudos&board=<id>`);
  - o estudo abre a sala (`abrirEstudo`);
  - o Escritório abre a aba do Escritório.
- **Selo no botão Perfil** (`SeloNotificacoes.tsx`), em azul como o do Mensagens. Clicar no **número** abre a **lista pequena** ao lado do botão, com "Ver todas no Perfil"; clicar no botão continua abrindo o Perfil. Esc e clique fora fecham a lista. No celular, o número aparece no ícone Perfil da barra de baixo.
- **Lista completa no Perfil** (`NotificacoesPerfil.tsx`, em `EditableProfile.tsx`): fica **embaixo do card Nível**, na coluna da cápsula e dos cards Nome, Curso e Nível, com o mesmo vidro. Ela só aparece no seu próprio perfil, nunca no "Ver perfil" de outra pessoa. Sem nada, mostra "Nenhuma notificação nova.".
- **O sino do Escritório continua** como está.

**Fora deste PR:** o aviso do sistema operacional e o número no título da aba (`useNotificacoesSO`). O Escritório já escreve no título da aba, e os dois brigariam. Fica para depois, se o Martinez quiser.

## Testes automáticos

- `lib/notificacoes/central.test.ts` (23):
  - status das 4 tabelas;
  - frases de cada tipo;
  - ordem da lista e o Limpar;
  - selo;
  - pop-up uma vez;
  - a rota de resposta de cada tipo;
  - o Aceitar e abrir.
- `lib/notificacoes/server.test.ts` (5): junta as tabelas com nome e foto, esconde board que sumiu, respeita as flags, e uma origem que falha não apaga as outras.
- `app/api/notificacoes/route.test.ts` (4): sem sessão dá 401, lista e selo, e o visto e o Limpar no `CanalSino` da própria pessoa.
- `components/notificacoes/Notificacoes.914.test.tsx` (9):
  - pop-up e Aceitar e abrir;
  - Ver depois que não volta nem depois de recarregar;
  - Esc;
  - Recusar amizade;
  - selo e lista pequena;
  - lista do Perfil e Limpar;
  - posição ao lado do botão.

## Como testar em produção

| # | Passo | Resultado esperado | Resultado |
|---|---|---|---|
| 1 | Com a 2ª conta, mande um pedido de amizade e um convite de board para a 1ª | — | ✅ 03/12: pedido de amizade ("Teste do #914") pelo perfil da 1ª, e convite "Pode ver" pela janela "Pessoas" do board da 2ª |
| 2 | Na 1ª, em qualquer página (home, Marketplace, Laboratório), espere até 1 min | O pop-up abre para o convite mais novo; no Laboratório, aponta para o botão Perfil | ⚠️ 03/12, Laboratório: abriu sozinho, com o convite de board (o mais novo), na altura do botão Perfil. Com a barra lateral fechada, ele abre longe do ícone (ver "Achados") |
| 3 | "Aceitar e abrir" no convite de board | Abre o board, já como membro | ✅ 03/12: abriu "Meus estudos — de …" com "Só leitura" |
| 4 | No pedido de amizade, "Ver depois" | O pop-up some e o número fica no botão Perfil | ⚠️ 03/12: o pop-up some e o número 1 vai para o Perfil, mas só aparece com a barra lateral aberta (ver "Achados") |
| 5 | Recarregue a página | O pop-up do que já foi visto não abre de novo | ✅ 03/12: não abriu de novo, e o número continua |
| 6 | Clique no número do botão Perfil | Abre a lista pequena ao lado, com Aceitar e Recusar | ✅ 03/12 |
| 7 | "Ver todas no Perfil" | Abre o Perfil, com a lista embaixo do card Nível | ✅ 03/12: "Convites e notificações" embaixo do Nível, com o pedido de amizade pendente |
| 8 | Na 2ª conta, veja o Perfil depois de a 1ª aceitar | O histórico mostra "… entrou no board …"; o número acende uma vez | ✅ 03/12: "GIULIA entrou no board “Meus estudos”"; o número 1 acendeu, apagou ao abrir o Perfil e não voltou ao recarregar |
| 9 | "Limpar" | Some o histórico, e os pendentes ficam | ✅ 03/12: ficou "Nenhuma notificação nova.". A 2ª conta não tinha pendentes, então "os pendentes ficam" ficou com os testes automáticos |
| 10 | "Ver perfil" de outra pessoa (Escritório) | Não mostra as notificações | ✅ 03/12: o perfil da 2ª, aberto como espectador, não mostra a seção |
| 11 | Celular (iPhone SE) | O pop-up cabe na tela e o número aparece no ícone Perfil da barra de baixo | ❌ 03/12: o número aparece no ícone Perfil ✅, mas o pop-up abre em `left: -25px`, cortado à esquerda (ver "Achados") |

O convite de board aceito não aparece no histórico de quem foi convidado: é de propósito, porque o histórico do board é só de quem convidou (`lib/notificacoes/server.ts`).

### Achados (para o próximo card do Perfil)

1. **Pop-up cortado no celular:** `posicaoAoLado` (`PopupNotificacoes.tsx`) põe o pop-up ao lado do botão Perfil da barra lateral, que no celular fica escondida fora da tela. Correção: se a âncora não estiver na tela, usar o lugar padrão (em cima, à direita).
2. **Número escondido com a barra lateral fechada (computador):** o número fica no fim da linha "Perfil" da barra aberta (perto de x=256), por baixo do board quando a barra fecha. Pelo mesmo motivo o pop-up abre longe do ícone. Correção: com a barra fechada, o número vai em cima do ícone.
