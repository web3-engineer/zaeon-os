# Coworking vivo: a nave inicial mais interativa

Pedido do dono em 25/12/2026 ("Abrir com o roteiro"). Roteiro: levantar, planejar, construir fatia por fatia atrás de flags, um PR por fatia, **sem merge**.

Estado deste documento: plano escrito em 25/12/2026. As caixas de cada fatia são marcadas quando a fatia tem PR aberto.

## 1. O que existe hoje

### A nave inicial

- Quem entra em `/lounge-cosmico` (sem `?mundo=1`) cai no **coworking submerso**: a nave mini, numa sala privada por convite, até 4 pessoas (PR #823). É esta a "nave inicial" deste plano.
  - Planta pura: `lib/cyber/naveMini.ts` (casco 20 × 34 m, roda no centro em `(0, 1.5)`, cabine na proa, copa, portal na popa).
  - 3D: `components/cyber/NaveMini.ts`, `NaveMiniBase.ts`, `NaveMiniTron.ts`, `NaveMiniAgradavel.ts`, `MarDaNave.ts`.
  - Engine: `components/cyber/engine.ts` (5.603 linhas), `irParaMinhaNave`, `passoAPeNaMinha`; nível `minha-nave`.
  - Sala e rede: `components/cyber/CosmicLounge.tsx`, `components/lounge/useSala3D.ts` (Pusher), `components/lounge/salaColyseus.ts` + `server/colyseus/src/LoungeRoom.ts` (Colyseus, sala `lounge`, uma room por `salaId`).
- **Problema achado:** dentro da nave (`minha-nave`) os amigos nunca aparecem. `noMeuNivel` devolve sempre falso nesse nível (`engine.ts`, comentário "os convites vêm depois"). Os convites já existem, mas a visão dos amigos não foi ligada.
- A nave coworking **grande** (uma por região, `lib/cyber/naveCoworking.ts`, `navesRegiao.ts`) continua no código, mas ninguém nasce mais nela: só se chega pelo portal da popa, fora do modo submerso. Não tem nenhuma interação própria.

### Telas

- Skin Tron: 3 `terminal` a bombordo, 2 `telao` (cinema e janela) e o `painel` da cabine. Skin Agradável: só o `painel` e a `estante`.
- Os telões da Tron são desenhados num canvas (~8×/s), mas **nenhuma tela da nave é clicável**. A única ação dentro da nave é "Conversar com a Zaeon", perto do centro.
- O engine não tem lista de pontos de interação: é uma cadeia de `if` em `acaoPerto()` (tecla F), que sobe para o React por `onAcao`.

### Tablet

- `components/cyber/TabletLab.tsx`: iframe do laboratório vivo, nunca desmonta depois da 1ª abertura (PR #345).
- Endereços em `lib/ui/loungeHub.ts`: a 1ª abertura vai para o chat (`tab=sala-de-estudos&estudo=chat&foco=1&tablet=1`); **da 2ª em diante abre sem aba**, e o laboratório restaura a última aba usada, que pode ser Escritório, Mensagens etc.
- O chat é o **mesmo componente** da produção (`components/study/StudyCoworkChat.tsx`, chat único com Modo pesquisa e criação de estudo). As diferenças são de moldura, não de código: ver a fatia 4.
- Mensagens entre os dois: só laboratório → cyber (`zaeon:ia`, `zaeon:close-tablet`…). Não existe cyber → laboratório, nem jeito de abrir um estudo específico por endereço.

### Zaeon

- No centro da nave: "Conversar com a Zaeon" abre `components/cyber/DesafiosDaNave.tsx`, que chama `POST /api/cyber/desafios`. Essa rota já lê da conta: curso, `cyberPerfil`, rotina, pesquisas e estudos do board; e propõe um desafio com passos.
- Ela **não** lê os estudos novos (`Estudo`, com progresso por lição) e não devolve ações ("abrir este estudo", "ir para tal lugar").
- A imagem de anime existe em `public/avatars/zaeon/*.webp` (9 expressões, ~35 KB cada; versões `.sm` de ~7 KB). Hoje só aparece na capela da Cidade (`components/cyber/HoloZaeon.ts`), não na nave.

### Voz

- **Já existe** voz ao vivo: `components/cyber/Voz.ts` (WebRTC par a par, "perfect negotiation"), sinalização pelo Colyseus (mensagens `rtc` e `fala`), áudio posicional preso ao avatar (`AudioCyber.voz`, alcance 3 a 28 m), TURN opcional (`lib/lounge3d/ice.ts`).
- É **aperte-para-falar** (segurar G), liga com `NEXT_PUBLIC_VOZ=on`, e está **desligada em produção** (a Variable não existe; `NEXT_PUBLIC_REALTIME=colyseus` está ligada).
- Faltam: microfone aberto com botão de mudo, indicador por atividade real da voz, e conexão só com quem está perto (no mundo de 40 pessoas a malha completa não cabe).
- Nenhum cabeçalho do site bloqueia o microfone. Nada grava áudio.

### Skins

- Laboratório: `lib/skins/*`, `--sk-*`, `data-skin`, `/api/user/skin` (só cores; 7 skins).
- Nave: `SkinMini = "tron" | "agradavel"` em `lib/cyber/naveMini.ts`. O engine sabe trocar ao vivo (`definirSkinNave`), mas **ninguém chama**; a escolha só entra por `?skin=` ou por `localStorage["zaeon.skinNave"]`, que **nada grava**. Não há seletor.

### Conselho

- Na `main`: `lib/conselho`, `components/estudo/conselho/*`, eventos `conselho:*` no canal `presence-estudo-<id>`.
- Fora da `main` (PR #1000, aberto): o motor que verifica os estudos e emite o evento `verificacao` (`EventoVerificacao`: `inicio`, `voto`, `veredito`, `fim`), com três membros: `aura` (verificador), `psicologia` (especialista) e `critico` (refutador).

### Flags

- Flag de tela é de **build** (`NEXT_PUBLIC_*`): entra em `deploy.yml` (env do passo, lista `envs:`, laço `for k in`), em `docker-compose.beta.yml` (`build.args`) e no `Dockerfile` (`ARG` + `ENV`).
- O bloco `script:` do `deploy.yml` está a ~80 bytes do teto conferido por `lib/agent/agenteCompose.test.ts`. **Sete nomes novos não cabem.**

## 2. Decisões de desenho (minhas, o dono pode rever)

1. **Uma variável, sete chaves.** `NEXT_PUBLIC_COWORKING` recebe uma lista: `juntos,voz,skins,telas,tablet,zaeon,conselho,vivo`. Cada fatia confere a sua palavra (`lib/cyber/coworking/flags.ts`). Vazio = tudo desligado. Entra um nome só no `deploy.yml`.
2. **Pilha linear.** As fatias mexem nos mesmos dois arquivos (`engine.ts`, `CenaCyber.tsx`). Cada branch nasce da anterior; todos os PRs apontam para a `main` e devem entrar na ordem. Cada PR diz em cima de qual está.
3. **O cyber não importa o laboratório.** As telas da nave falam com as mesmas rotas HTTP (`/api/estudo*`) e, para editar, abrem o laboratório no tablet. O código novo do cyber fica em `lib/cyber/coworking/` e `components/cyber/coworking/`.
4. **Alvo = a nave inicial (mini, submersa).** A nave grande da região fica para depois; a voz por proximidade vale em qualquer lugar do cyberespaço.
5. **Nenhum asset novo.** Rostos e sons que já estão em `public/`; o resto é desenhado em canvas ou geometria simples.

## 3. Fatias

Como cada uma é conferida: testes (vitest) das pastas tocadas, `eslint --quiet` nos arquivos, `tsc --noEmit --incremental`, e no navegador em dev pela prévia `/zz-cyber/tela?usuario=1&submersa=1` com a flag só no ambiente local.

### Fatia 0 — Base: flags e amigos visíveis (`juntos`)

- [x] PR aberto: #1001
- Faz: o módulo de flags; a fiação da variável; os amigos passam a aparecer dentro da nave submersa; a prévia ganha `?submersa=1`.
- Arquivos: `lib/cyber/coworking/flags.ts` (+ teste), `.github/workflows/deploy.yml`, `docker-compose.beta.yml`, `Dockerfile`, `components/cyber/engine.ts` (`noMeuNivel`), `app/zz-cyber/tela/page.tsx`, este plano.
- Teste: unidade das flags; `agenteCompose.test.ts` continua passando; na prévia, a Marina e o Téo aparecem na nave.

### Fatia 1 — Voz por proximidade (`voz`)

- [x] PR aberto: #1002
- Faz: botão "Ligar voz" (só aí o navegador pede o microfone); microfone aberto com botão de mudo; indicador de quem está falando (medido do som de verdade); conecta só com os mais próximos (até 6, a menos de 30 m; solta depois de 36 m); o volume cai com a distância (áudio posicional que já existe). Nada é gravado.
- Arquivos: `lib/cyber/coworking/vozProximidade.ts` (+ teste, puro: quem conectar, quando "está falando"), `components/cyber/Voz.ts` (modo aberto, mudo, medidor, microfone injetável para teste), `components/cyber/coworking/BotaoVoz.tsx`, `components/cyber/CenaCyber.tsx`, `components/cyber/engine.ts` (lista de quem está perto).
- Servidor: nenhuma mudança (usa `rtc` e `fala`, que já existem).
- Teste: unidade; na prévia, um par de mentira em laço (microfone falso de tom) prova ligar, mudo, indicador e queda com a distância. **Não cobre** duas máquinas reais.

### Fatia 2 — Skins da nave numa tela (`skins`)

- [x] PR aberto: #1003
- Faz: perto do painel da cabine, "F — Skin da nave" abre uma tela com as skins (planta desenhada de cada uma); escolher troca a nave na hora e guarda a escolha.
- Onde guarda: no aparelho (`zaeon.skinNave`) e na sala (`conteudo.skinNave`, para os amigos verem a mesma nave). Só o dono da sala troca.
- Arquivos: `lib/cyber/coworking/skinNave.ts` (+ teste), `components/cyber/coworking/TelaSkins.tsx`, `engine.ts`, `CenaCyber.tsx`, `lib/lounge3d/conteudo` + `app/api/lounge3d/[id]/route.ts` (campo novo no PATCH), `CosmicLounge.tsx`.

### Fatia 3 — Telas clicáveis de estudos (`telas`)

- [x] PR aberto (empilhado sobre #1003)
- Faz: os terminais (Tron) e a estante (Agradável) ganham "F — Estudos": lista os meus estudos com progresso, cria um estudo (título ou tema gerado pela IA) e "Abrir" leva ao tablet já naquele estudo. Também muda o título de um estudo (dono ou editor). O telão vivo com os estudos em andamento ficou para a fatia 7.
- Arquivos: `lib/cyber/coworking/pontosDaNave.ts` (+ teste: pontos, alcance), `lib/cyber/coworking/estudosNave.ts` (+ teste: cliente HTTP fino de `/api/estudo`), `components/cyber/coworking/TelaEstudos.tsx`, `CenaCyber.tsx`, `TabletLab.tsx`, `lib/ui/loungeHub.ts` + `app/research-lab/page.tsx` (mensagem nova cyber → laboratório: abrir estudo).

### Fatia 4 — Tablet com chat 1:1 (`tablet`)

- [x] PR aberto (empilhado sobre a fatia 3, #1004)
- Diferenças achadas entre o tablet e o chat de produção:
  1. da 2ª abertura em diante o tablet não abre no chat (abre a última aba);
  2. em janela estreita o modo foco esconde o ☰, e somem as conversas, a biblioteca e as outras salas;
  3. a moldura (máx. 1320 px) deixa o iframe abaixo de 1024 px em telas comuns, e a biblioteca desce para baixo do chat;
  4. não há como o cyber pedir "abra este estudo" nem "comece uma conversa nova";
  5. a moldura do tablet não segue a skin do laboratório.
- Faz: com a flag, o tablet sempre abre no chat; no celular mantém a barra de baixo (☰, Aura, Estudos…) mesmo em foco; moldura mais larga; botão "Chat" na moldura; mensagens cyber → laboratório (`abrir estudo` veio na fatia 3, `ir para o chat` aqui).
- Ficou de fora: o aviso laboratório → cyber de `estudo criado` (só serve ao telão, fatia 7) e a moldura seguir a skin do laboratório (item 5).
- Não conferido no navegador: tudo o que acontece DENTRO do laboratório (precisa de login; e compilar o laboratório em dev encheu o disco do Mac em 25/12). O lado do cyberespaço foi conferido com o laboratório simulado no iframe.
- Arquivos: `lib/ui/loungeHub.ts` (+ teste), `components/cyber/TabletLab.tsx`, `app/research-lab/page.tsx`.
- Teste: unidade dos endereços e mensagens; no navegador, o laboratório no iframe em dev (deslogado mostra a casca; **logado não será conferido**, porque o `.env` local aponta para o banco de produção).

### Fatia 5 — Zaeon no centro (`zaeon`)

- [x] PR aberto (empilhado sobre a fatia 4, #1005)
- Faz: o rosto de anime da Zaeon em holograma sobre a mesa do centro (pisca, fala, olha para quem chega). A conversa que já existe passa a saber dos estudos novos e do progresso, e a responder com **ações**: abrir tal estudo, criar um estudo sobre X, ir para o Conselho, ir para as telas.
- Como ficou: as ações (botões) são montadas no servidor a partir da conta, nunca do texto do modelo: continuar o estudo em andamento, criar um estudo sobre o tema do perfil (só preenche a tela de estudos), ver os estudos e, com a fatia 6, ir à mesa do Conselho. O holograma pensa enquanto espera e mexe a boca quando a resposta chega.
- Não conferido: a rota com conta e modelo de verdade (a prévia não tem login). No navegador a resposta foi simulada.
- Dados da pessoa: lidos no servidor pela sessão. Nada pessoal em endereço; o navegador só manda o texto digitado.
- Arquivos: `components/cyber/coworking/ZaeonCentro.ts` (holograma), `lib/cyber/coworking/zaeonGuia.ts` (+ teste: contexto → texto, validação das ações), `app/api/cyber/desafios/route.ts` (contexto de estudos + ações), `components/cyber/DesafiosDaNave.tsx` (botões de ação), `engine.ts`.

### Fatia 6 — Mesa do Conselho (`conselho`)

- [x] PR aberto (empilhado sobre a fatia 5, #1006)
- Faz: uma mesa redonda na popa com três lugares: Aura, Mentor do domínio e Crítico Científico. A mesa mostra a afirmação em debate, o voto de cada um e o veredito. "F — Ver o debate" abre o painel com o histórico.
- Entrada: adaptador fino `lib/cyber/coworking/mesaConselho.ts`, que recebe eventos no formato de `EventoVerificacao` (copiado como tipo estrutural, sem importar a outra branch) e reduz para o estado da mesa. Fonte real: Pusher, canal do estudo em foco, evento `verificacao`. **Modo demonstração** (marcado como tal na mesa) enquanto o motor não chega à `main`.
- Como ficou: a mesa é uma projeção de luz (sem colisão, sem móvel novo na planta) na popa a bombordo. A Aura aparece com o rosto dela; o Mentor e o Crítico, com um emblema (não há retrato deles). O estudo "em foco" é o último aberto pela nave nesta visita. A demonstração só toca quando a pessoa pede, e fica marcada na mesa e no painel.
- Não conferido: eventos de verdade pelo Pusher (o motor que emite `verificacao` não está na `main`).
- Arquivos: `lib/cyber/coworking/mesaConselho.ts` (+ teste), `components/cyber/coworking/MesaConselho.ts` (3D), `components/cyber/coworking/PainelConselho.tsx`, `components/cyber/coworking/useMesaConselho.ts`, `lib/cyber/coworking/pontosDaNave.ts`, `engine.ts`, `CenaCyber.tsx`.

### Fatia 7 — Acabamento (`vivo`)

- [x] PR aberto (empilhado sobre a fatia 6, #1007)
- Faz: um quadro de luz "A BORDO" na copa: quem está na nave, quem está falando, os estudos em andamento de quem olha e, quando há debate, o que a mesa do Conselho faz. Quando alguém chega, um aviso curto ("Fulana chegou a bordo"), o som de chegada que já existia e um sorriso da Zaeon. A luz da mesa já pulsa durante o debate (veio na fatia 6).
- Régua: **+1 desenho** na cena (161 com o quadro, 160 sem, mesma câmera, skin Tron). A textura do quadro só é redesenhada quando o conteúdo muda (conferido 1 vez por segundo; 2 s no modo leve). Nenhum asset novo.
- Ficou de fora: um telão maior na janela; mostrar o que os colegas estudam (só os estudos de quem olha aparecem, de propósito).
- Não conferido: modo leve e skin Agradável; chegada de uma pessoa de verdade pelo servidor (simulei a entrada na prévia).
- Arquivos: `lib/cyber/coworking/aBordo.ts` (+ teste), `components/cyber/coworking/PainelABordo.ts`, `ZaeonCentro.ts`, `engine.ts`, `CenaCyber.tsx`.

## 4. Decisões que são do dono

| # | Decisão | Minha recomendação | Bloqueia |
|---|---|---|---|
| 1 | **Voz:** par a par (WebRTC, sinal pelo Colyseus) ou servidor de mídia próprio | **Par a par.** Já está no código e não precisa de servidor novo. A nave tem 4 pessoas; no mundo aberto limito a 6 vizinhos. Servidor de mídia só vale a pena para salas de 15+ falando juntas. | Ligar a `voz` em produção. A fatia é construída no par a par, que é o que já existe. |
| 2 | **TURN:** algumas redes (4G, empresa) não conectam par a par sem um servidor de retransmissão | Subir o `coturn` na própria VPS (grátis, o código já aceita). Sem ele, uma parte das pessoas não ouve as outras. | Qualidade da voz em produção, não a fatia. |
| 3 | **Qual nave:** a inicial (mini, submersa) ou também a grande da região | Só a inicial agora. | Nada. |
| 4 | **Skin:** quem troca a skin numa nave com amigos | Só o dono da sala; todos veem a mesma. | Nada (se quiser "qualquer um", é uma linha). |
| 5 | **Tablet:** abrir sempre no chat, ou continuar restaurando a última aba | Sempre no chat. | Nada. |
| 6 | **Zaeon:** o que ela pode ler da pessoa | Nome, curso, perfil do cyber, estudos com progresso, pesquisas. Sem a memória longa (L3) por enquanto. | Nada. |
| 7 | **Mesa:** que estudo alimenta a mesa quando há várias pessoas | O último estudo aberto por quem está olhando (cada um vê o seu debate). | Nada. |
| 8 | **Ligar em produção:** quais palavras entram em `NEXT_PUBLIC_COWORKING` e em que ordem | `juntos` → `skins` → `telas` → `tablet` → `zaeon` → `voz` (depois do teste com duas pessoas) → `conselho` (depois do PR #1000) → `vivo`. | Só o dono liga. |

## 5. Fora deste plano

- Reformar a nave grande da região.
- Servidor de mídia, gravação, transcrição de voz.
- Ligar qualquer flag em produção e qualquer escrita no banco de produção.
- Mexer no PR #1000 ou na branch `claude/estudo-visual-3d`.
- O recibo de flags (`lib/flags/recibo.ts`) só entende ligado/desligado; a lista de palavras não entra nele nesta rodada.
