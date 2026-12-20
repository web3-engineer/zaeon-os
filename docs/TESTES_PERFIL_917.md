# Testes — #917: melhorias do pop-up e dos convites (depois do #914)

O que o reteste do #914 em produção achou (04/12 e 05/12, com duas contas), em quatro grupos. Um commit por grupo.

## O que muda

### Grupo 1: onde o pop-up aparece

1. **O pop-up segue a barra lateral:**
   - **Antes:** `PopupNotificacoes.tsx` só media de novo no `resize` e no `scroll` da **janela**. Abrir ou fechar a barra muda o tamanho do botão Perfil, não o da janela, então o pop-up ficava parado longe do ícone.
   - **Agora:** `useSeguirAncora` (`components/notificacoes/seguirAncora.ts`) observa o botão Perfil (`ResizeObserver`) e as transições da página. Durante 450 ms depois de cada mudança, mede a cada quadro, e o pop-up desliza junto (`transition` em `top`/`left`; sem transição com "reduzir movimento"). A lista pequena do selo usa a mesma regra.
2. **Landing sem pop-up:**
   - **Antes:** fora do Laboratório, o pop-up abria no canto de cima e cobria o título da landing.
   - **Agora:** o pop-up só abre **colado no ícone Perfil** do Laboratório. Fora dele, aparece só um número no link **LABORATÓRIO** do menu de cima (`navbar.tsx`; no celular, no ☰ e no item Laboratório). Como o pop-up não chegou a aparecer, ele não conta como visto e abre quando a pessoa entra no Laboratório. A regra do número está em `numeroNoLinkLab` (`lib/notificacoes/central.ts`).
3. **Celular sem pop-up flutuante:**
   - **Antes:** no celular, o pop-up abria no canto de cima e cobria a conversa.
   - **Agora:** no celular a barra lateral fica escondida, então o ícone não está na tela e o pop-up não abre. Fica o número no Perfil da barra de baixo, e a pessoa responde pela lista do Perfil.

### Grupo 2: o que tem dentro do pop-up

4. **Um botão principal e o que o papel faz:**
   - "Aceitar e abrir" continua o botão de destaque. "Recusar" fica discreto, e "Ver depois" vira link.
   - Uma linha explica o papel (`explicacaoDoPapel`). Na sala: "Leitor: pode ler o estudo, não edita." / "Editor: mexe na árvore e conversa no estudo." (as palavras do Compartilhar). No board: "Pode ver: vê o board, não edita." / "Pode editar: cria e mexe nos cards do board."
   - A notificação passa a levar o `papel` (só board e sala).
5. **Vários convites num pop-up só:**
   - **Antes:** um pop-up por convite, um depois do outro.
   - **Agora:** com 2 ou mais, aparece "N convites novos", com uma linha por convite (Aceitar / Recusar). "Aceitar todos" responde um de cada vez, pela rota de cada tipo, sem abrir nada. "Ver depois" (e Esc) vale para todos. Com 1 convite, o pop-up é igual a antes.

### Grupo 3: visto uma vez só

6. **O pop-up não volta em outro aparelho:**
   - **Antes:** os pop-ups já mostrados ficavam só no `localStorage`. Quem via no computador via de novo no celular.
   - **Agora:** também ficam na conta, no campo que já existe para os tutoriais (`User.toursVistos`, #629), como `popup:<chave>`. A rota `/api/onboard/vistos` passa a ter:
     - `GET` → `{ vistos, popups }`;
     - `POST { popups }`, que **troca** a lista: o cliente manda só os convites ainda pendentes, então o campo não cresce (máximo de 60);
     - o `POST { itens }` (tutoriais) não apaga os pop-ups, e o `DELETE` ("Rever tutorial") esquece só os tutoriais.
   - O pop-up espera a conta responder (até 2,5 s) antes de abrir, para não piscar o que já foi visto. Se a rota estiver fora do ar, decide pelo navegador.

### Grupo 4: o quadro "Convites" da Sala

7. **O mesmo nome do papel:** "(só leitura)" / "(editar)" vira "· como leitor" / "· como editor", igual ao Perfil e ao pop-up. O botão vira "Aceitar e abrir" (ele já abria o estudo).
8. **A hora do convite:** `conviteDoUsuario` (`lib/estudo/convites.ts`) devolve `em`, a hora do envio ou do reenvio (`updatedAt`; é a mesma regra do `dataDoConvite` do Perfil). A lista vem do mais novo para o mais velho, e o quadro mostra "há 2 h".

## Para o Martinez

- **`components/main/navbar.tsx` (menu de cima, área dele):** só o número de notificações no link LABORATÓRIO (desktop) e no ☰ e no item Laboratório (celular). Aparece fora do Laboratório e só com notificação nova.
- **`/api/onboard/vistos`:** a rota passa a guardar também os pop-ups vistos, no mesmo campo `User.toursVistos`. **Sem campo novo, sem tabela nova, sem `prisma db push`.**
- O PR leva também o resultado do reteste do #914 em produção (`docs/TESTES_PERFIL_914_AJUSTES.md`, só docs).

## Testes automáticos

- `components/notificacoes/Notificacoes.917.test.tsx`:
  - landing, sem o ícone: nenhum pop-up, e ele não conta como visto; ao entrar no Laboratório, abre;
  - celular, com o ícone fora da tela: nenhum pop-up, só o número;
  - segue o ícone quando a barra fecha (`ResizeObserver`): `left` de 290 para 72 px;
  - `numeroNoLinkLab`, e o menu usa a regra no link e no menu do celular;
  - a linha do papel, "Aceitar e abrir" em destaque, "Ver depois" como link;
  - vários convites: lista com 3; Aceitar numa linha responde só ela (com `{ aceitar: true }`); "Aceitar todos" chama as 3 rotas **uma depois da outra** (a 2ª só sai quando a 1ª responde), sem abrir nada, e "Ver depois" fica desligado durante o lote; Esc vale para todos;
  - aceite que falha: o convite **fica no pop-up**, com o erro, e não conta como visto (achado da revisão do PR);
  - conta: o que a conta diz que já foi mostrado não abre; espera a conta antes de abrir; "Ver depois" grava só os pendentes; sem rota, decide pelo navegador.
- `components/notificacoes/Notificacoes.914.test.tsx`: ajustado. Os testes ganham um ícone Perfil de mentira (`ancoraDeTeste.tsx`), porque o pop-up agora só abre colado nele.
- `app/api/onboard/vistos/route.test.ts`: `GET` separa tutoriais e pop-ups; `POST { popups }` troca a lista e não mexe nos tutoriais; marcar tutorial não apaga pop-up; `DELETE` esquece só os tutoriais; limite de 60.
- `lib/estudo/convites.test.ts`: `conviteDoUsuario` traz a hora do reenvio e ordena pelo mais novo.
- `components/estudo/SalaEstudos.test.tsx`: "· como leitor / · como editor", sem "só leitura", e a hora do convite.

## Verificado na prévia

- Não foi aberto no navegador (sem prévia local). As imagens de antes e depois estão nos prints do card.

## Como testar em produção

Precisa de duas contas (a 2ª manda os convites) e da flag `ESTUDO_ARTEFATO` (já ligada).

| # | Passo | Resultado esperado | Resultado |
|---|---|---|---|
| 1 | Com a 2ª conta, convide a 1ª para um estudo (Leitor). Na 1ª, abra a **landing** e espere até 1 min | Nenhum pop-up cobre o título. O link LABORATÓRIO mostra o número 1 | ✅ 05/12: nenhum pop-up na landing; o LABORATÓRIO mostrou 3 (o convite e 2 avisos “entrou no estudo” ainda não vistos — a conta certa) |
| 2 | Clique em LABORATÓRIO | O pop-up abre colado no ícone Perfil, com a linha "Leitor: pode ler o estudo, não edita." | ✅ 05/12: colado no ícone Perfil, com “Leitor: pode ler o estudo, não edita.” |
| 3 | Com o pop-up aberto, abra e feche a barra lateral (e use o ⇄) | O pop-up desliza junto e fica sempre ao lado do ícone | ❌ 05/12: o ⇄ leva a barra para a direita e o pop-up fica parado na esquerda; medindo de novo, ele some (só abre à direita do ícone). Ver “Achados do teste em produção” |
| 4 | "Ver depois" no computador. Abra o Laboratório no **celular** | Nenhum pop-up (nem flutuante, nem de novo); o número aparece no Perfil da barra de baixo | ✅ 05/12: “Ver depois” gravado na conta; no celular (375 px) nenhum pop-up e o número no Perfil de baixo; sem a memória do navegador, não voltou no computador |
| 5 | Com a 2ª conta, mande mais dois convites (outro estudo e um board). Na 1ª, no computador, entre no Laboratório | Um pop-up só: "2 convites novos" (ou 3), uma linha por convite | ✅ 05/12: “2 convites novos” (dois estudos: o board não deu, a conta de teste já está nele), uma linha por convite com a linha do papel; o convite que levou “Ver depois” não voltou |
| 6 | "Aceitar" numa linha | Só aquele convite sai da lista | ✅ 05/12: só aquele saiu; nada abriu; o pop-up voltou a ser o de um convite |
| 7 | "Aceitar todos" | Os outros são aceitos e o pop-up fecha; nada abre sozinho | ✅ 05/12: os dois aceitos, o pop-up fechou, nada abriu sozinho |
| 8 | Com a 2ª conta, mande outro convite de estudo. Na 1ª, abra a aba **Sala de Estudos** | O quadro "Convites" diz "· como leitor" e mostra a hora ("agora", "há X min"); o botão diz "Aceitar e abrir" | ✅ 05/12: “· como leitor”, “agora” / “há 1 min” e “Aceitar e abrir” |

## Achados do teste em produção (05/12)

Feito no navegador do Claude, na conta de teste (quem recebe), com a Giulia mandando os convites.

- **O ⇄ (Layout) deixa o pop-up para trás** (passo 3): `useSeguirAncora` só mede de novo quando o botão Perfil muda de **tamanho** ou há transição; o ⇄ muda o **lugar**. E com a barra na direita, `posicaoAoLado` não tem onde abrir (só à direita do ícone), então o pop-up some — o Sourcery tinha apontado isso no #918. O pop-up não conta como visto: com a barra de volta à esquerda, ele volta. **Anotado para corrigir** (medir quando o ícone muda de lugar; abrir à esquerda do ícone com a barra na direita).
- **Compartilhar do estudo (Sala), fora do #917:** a lista aberta do Leitor/Editor fica ilegível ("Leitor" cinza escuro em fundo preto). O campo é `bg-transparent` (`components/estudo/Compartilhar.tsx:144`) e a lista do navegador não ganha cor. **Anotado.**

## Resultado dos testes

| Teste | Resultado |
|---|---|
| Testes automáticos das notificações, da rota de vistos, dos convites de estudo e da Sala | ✅ 05/12 |
| `tsc --noEmit` | ✅ 05/12: 0 erros |
| Suíte completa (`npx vitest run`) | ✅ 05/12: 9.269 passam. 26 arquivos falham, os mesmos 26 conhecidos do Windows (fim de linha, symlinks, caminhos), nenhum da área do PR |
