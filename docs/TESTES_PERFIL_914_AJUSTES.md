# Testes — #914 (ajustes): pop-up e número no lugar certo, e o "Aceitar e abrir" do estudo

Correções do que o teste em produção do #914 achou (03/12 e 04/12, com duas contas). Os itens 2, 4 e 11 de `docs/TESTES_PERFIL_914.md` ficaram ⚠️ e ❌; este PR fecha esses itens.

## O que muda

### Grupo 1: o pop-up e o número no lugar certo

1. **Pop-up cortado no celular (item 11 ❌):**
   - **Antes:** `posicaoAoLado` (`PopupNotificacoes.tsx`) colocava o pop-up ao lado do botão Perfil da barra lateral. No celular essa barra fica escondida à esquerda da tela, e o pop-up abria em `left: -25px`, cortado.
   - **Agora:** se o botão estiver fora da tela, ou se não couber à direita dele, o pop-up usa o canto de cima, que já existia. Ele nunca passa da borda. A lista pequena usa a mesma regra.
2. **Número escondido e pop-up longe do ícone com a barra fechada (itens 2 e 4 ⚠️):**
   - **Antes:** a caixa do `SeloNotificacoes` tinha a largura da barra **aberta** (~256 px) mesmo com ela fechada. O número ficava no fim dessa caixa, embaixo do board, e o pop-up abria em x≈287, solto no meio da conversa.
   - **Agora:** com a barra fechada, a caixa tem a largura do ícone (38 px, a mesma do `pill` da página). O número fica no ombro do ícone, e o pop-up abre logo ao lado. Com a barra aberta, nada muda.

### Grupo 2: o estudo e os textos

3. **"Aceitar e abrir" pela lista do Perfil não abria o estudo:**
   - **Antes:** `abrirEstudo()` só avisa a Sala de Estudos, que só existe com a aba dela aberta. No Perfil ninguém ouvia, e a página ficava no Perfil.
   - **Agora:** o `NotificacoesProvider` também troca a aba do Laboratório (`zaeon:set-tab` → `sala-de-estudos`). A Sala lê o estudo pedido ao montar. Fora do Laboratório, vai direto para `/research-lab?tab=sala-de-estudos`.
4. **Convite novo com data velha ("ontem"):**
   - **Antes:** convidar de novo a mesma pessoa reaproveita o convite (upsert), e o `createdAt` fica o do primeiro.
   - **Agora:** o convite pendente de board e de estudo mostra o `updatedAt`, a hora do reenvio (`dataDoConvite`, em `lib/notificacoes/server.ts`). O histórico não muda.
5. **"pode ver" no convite de estudo:**
   - **Antes:** o convite de estudo usava as palavras do board ("pode ver / pode editar").
   - **Agora:** o convite de estudo diz "como leitor / como editor", os nomes da sala (Compartilhar). O board continua com "pode ver / pode editar".

**Não é defeito:** o pop-up mostra o **nome da conta** (`User.name`) e a **foto** (`User.image`), igual à busca do Compartilhar. Na conta de teste o nome é o próprio usuário e não há foto, por isso aparecem "susankevinalexander2" e a inicial.

## Para o Martinez

- **Área:** Perfil e notificações (`components/notificacoes/`, `lib/notificacoes/`) e uma linha em `app/research-lab/page.tsx` (passa `barraAberta` para o selo).
- **Nenhuma rota, tabela ou `prisma db push`.**
- O PR leva também os **resultados dos testes em produção** do #909, #914 e #896 (só docs).

## Testes automáticos

- `components/notificacoes/Notificacoes.914.test.tsx`:
  - âncora fora da tela (o caso do celular, `right: -39`) → canto de cima;
  - sem espaço à direita da âncora → canto de cima; com espaço → ao lado;
  - com a barra fechada, a caixa do número tem 38 px;
  - "Aceitar e abrir" de estudo no Laboratório dispara `zaeon:set-tab` → `sala-de-estudos`; fora dele, vai para `/research-lab?tab=sala-de-estudos`.
- `lib/notificacoes/server.test.ts`: convite reenviado (sala e board) mostra a data do reenvio; `dataDoConvite`.
- `lib/notificacoes/central.test.ts`: convite de estudo com "como leitor / como editor".
- Notificações: 49/49.

## Verificado na prévia

- Não foi aberto no navegador. A causa de cada item foi vista em produção, com print, no teste do #914.

## Como testar em produção

Precisa de duas contas e da flag `ESTUDO_ARTEFATO` (já ligada).

| # | Passo | Resultado esperado | Resultado |
|---|---|---|---|
| 1 | Com a 2ª conta, convide a 1ª para um estudo (Leitor) | — | ✅ 04/12: a conta fake convidou a GIULIA para “biologia vegetal” |
| 2 | Na 1ª, no computador, com a barra lateral **fechada**, espere até 1 min no Laboratório | O pop-up abre colado no ícone Perfil, com a setinha apontando para ele | ✅ 04/12. Achado: não acompanha a barra ao abrir e fechar (item 3 do card do Perfil) |
| 3 | "Ver depois" | O número aparece no ícone Perfil, com a barra fechada | ✅ 04/12 |
| 4 | Abra a barra lateral | O número fica no fim da linha "Perfil", como antes | ✅ 05/12 (e o ⇄ leva o número junto para a direita) |
| 5 | O texto do convite | "… para o estudo “…” · como leitor" e a hora de agora (não "ontem"), mesmo se já houve convite antes | ✅ “como leitor”. Reenvio: ✅ 05/12, “há 12 h” (ver abaixo) |
| 6 | Vá ao Perfil e clique em "Aceitar e abrir" na lista | A página vai para a Sala de Estudos, com o estudo aberto | ✅ 05/12: abriu “biologia vegetal” na Sala, “Só leitura”, e o número caiu de 2 para 1 |
| 7 | Celular (iPhone SE): mande outro convite | O pop-up abre inteiro no canto de cima, com os três botões visíveis | ✅ 05/12, no Android da Giulia (convite de amizade pendente): pop-up inteiro no alto, Aceitar, Recusar e Ver depois visíveis, número 1 no Perfil da barra de baixo |
| 8 | Convite de board | Continua "· pode ver / · pode editar" | Coberto pelo teste automático (`central.test.ts`). Em produção não deu: as duas contas já estão uma no board da outra desde o #909, e não há botão de remover pessoa do board |

**Hora do reenvio (passo 5):** ✅ 05/12. Na madrugada de 05/12, a conta fake tirou a GIULIA da “biologia vegetal” (Remover do Compartilhar) e convidou de novo como Leitor. O convite é o mesmo de 04/12 (upsert). Às 12:51, o Perfil da GIULIA mostrou “há 12 h”, a hora do reenvio, e não “ontem”, a data do primeiro convite. Também coberto pelo teste automático (`server.test.ts`, `dataDoConvite`).

**Visto no teste:** quem convida já recebe o aviso "GIULIA entrou no estudo …" quando o convite é aceito.

## Resultado dos testes

| Teste | Resultado |
|---|---|
| Testes automáticos das notificações | ✅ 04/12: 49/49 |
