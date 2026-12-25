# App de Windows e app de celular da Zaeon — desenho

Data: 25/12/2026. Pedido do dono: "criar um app para Windows da Zaeon, juntamente com um mobile, para termos total
usabilidade e fluidez dentro das práticas conhecidas de desenvolvimento mobile."

## 1. O que se quer e por quê

- Um **instalador de Windows** que a pessoa baixa, instala e abre a Zaeon numa janela própria, com ícone na barra de
  tarefas, sem depender de abrir o navegador.
- Um **app de celular** que se instala e se comporta como app: abre direto na conversa, ocupa a tela inteira, o botão
  de voltar funciona, nada fica pequeno demais para o dedo.
- **Fluidez de app** no celular: é o que a pessoa sente ao usar, e vem das telas, não da embalagem.

## 2. O que já existe (conferido no código em 25/12)

- A Zaeon **já é um app instalável pelo navegador** (PWA): `app/manifest.ts` (identidade fixa, ícones normais e
  recortáveis, atalhos Aura / Estudos / Escritório, abre direto na conversa), `public/sw.js` ligado (página de "sem
  internet", arquivos estáticos em cache) e `app/layout.tsx` com a tela cheia em aparelho com entalhe.
- **Login:** Google e e-mail com senha (`src/lib/auth.ts`, NextAuth, sessão em JWT num cookie).
- **Não existe** casca nativa nenhuma (nem Electron, nem Tauri, nem Capacitor), nem pasta de app.
- **Nesta máquina:** Rust instalado (só para Mac), Android SDK e Java instalados, **Xcode completo não instalado**
  (só as ferramentas de linha de comando). Não dá para gerar o app de iPhone aqui hoje.
- O Octa Mobile é outro produto, em outro repositório; nada dele entra aqui.

## 3. Caminhos considerados

**A. Só empacotar o PWA para as lojas** (PWABuilder: MSIX para a Microsoft Store; TWA para a Play Store).
Quase nenhum código novo e o login funciona, porque roda no motor do navegador de verdade. Em troca: no Windows só
existe pela loja (ou com certificado para instalar por fora), não há instalador `.exe` para pôr no site, e no iPhone
não muda nada.

**B. Cascas finas em volta do mesmo site** (recomendado, na forma mista abaixo).
Uma janela nativa que carrega `https://zaeon.com.br`. As telas continuam sendo as mesmas; tudo o que for publicado no
site chega ao app sem reinstalar. Custa uma peça delicada: o login com Google **não pode** acontecer dentro de uma
janela embutida (o Google bloqueia), então ele precisa sair para o navegador do sistema e voltar.

**C. Reescrever as telas em nativo** (React Native ou parecido). Meses de trabalho e dois produtos para manter. O
laboratório, o estudo com 3D e o ciberespaço teriam de ser refeitos. Descartado.

**Escolha (decisão minha, o dono pode trocar):**

| Onde | Como | Por quê |
|---|---|---|
| **Windows** | casca **Tauri 2** (janela com o WebView2 do próprio Windows) | instalador de poucos MB, `.exe` para baixar do site, mesmo motor do Edge (WebGL e microfone funcionam) |
| **Android** | **TWA** (o PWA rodando no Chrome, em tela cheia, dentro de um APK) | é o motor mais rápido que existe no aparelho, o login com Google funciona sem ponte, e serve para a Play Store |
| **iPhone** | continua o PWA ("Adicionar à Tela de Início") nesta etapa | app de loja exige Xcode completo e conta da Apple; fica para a etapa 5 |
| **Fluidez** | uma revisão das telas no celular, com lista de práticas | vale para os três e para quem usa pelo navegador |

Electron ficou de fora (instalador de 100 MB para fazer o mesmo). Capacitor fica como opção futura para o iPhone e
para o Android, se um dia for preciso recurso nativo que o TWA não dá.

## 4. O app de Windows

- **Pasta:** `apps/desktop/` (Tauri 2), com `package.json` próprio. Fica fora do build do site: entra no
  `.dockerignore`, no `exclude` do `tsconfig.json` e fora do vitest e do eslint da raiz.
- **O que a janela faz:** abre `APP_URL` (padrão `https://zaeon.com.br`) na conversa, a mesma `start_url` do
  manifesto com `origem=windows`. Título "Zaeon", ícone do colibri, tamanho inicial 1280×800, mínimo 420×640, lembra
  o tamanho e a posição.
- **Links:** endereço da própria Zaeon fica na janela; qualquer outro abre no navegador do sistema.
- **Sem internet:** uma tela própria da casca ("Sem conexão" + "Tentar de novo"), porque a página de sem internet do
  site só existe depois da primeira visita.
- **Permissões:** microfone (voz) e tela cheia liberados só para a origem da Zaeon.
- **Login com Google** (a peça delicada, seção 6). E-mail com senha funciona direto na janela.
- **Atualização:** o conteúdo se atualiza sozinho (é o site). A casca em si usa o atualizador do Tauri, lendo os
  lançamentos do GitHub, com chave de assinatura própria guardada nos segredos do repositório.
- **Onde é construído:** num fluxo novo do GitHub Actions (`.github/workflows/app-windows.yml`), em máquina Windows,
  disparado à mão ou por etiqueta `app-windows-v*`. Ele publica o instalador num lançamento do GitHub. **Não** é o
  `deploy.yml` e não toca na produção.
- **Assinatura de código:** sem certificado, o Windows mostra o aviso azul do SmartScreen na primeira instalação
  ("Mais informações" → "Executar assim mesmo"). O certificado é compra do dono; o fluxo já fica pronto para recebê-lo.
- **De brinde:** a mesma casca gera o app de Mac, que é onde eu consigo abrir e testar de verdade.

## 5. O app de Android

- **Pasta:** `apps/android/`. O projeto foi escrito à mão sobre a biblioteca do Google para TWA
  (`androidbrowserhelper`, a mesma que o Bubblewrap usa por baixo), com as versões do modelo do Bubblewrap.
  Assim o app não tem código próprio, não depende da ferramenta e tudo que o define cabe em meia dúzia de
  arquivos de texto. O que o Bubblewrap geraria é o mesmo app.
- **O que precisa no site:** o arquivo `/.well-known/assetlinks.json`, que prova que o app e o site são do mesmo
  dono. Sem ele o app abre com a barra de endereço do Chrome em cima. Ele leva a impressão digital da chave que
  assina o app.
  É um arquivo estático (`public/.well-known/assetlinks.json`), vazio até o dono criar a chave.
  `lib/apps/android.test.ts` trava o app, o manifesto do site e esse arquivo no mesmo passo.
- **A chave de assinatura** é criada uma vez e **não pode ser perdida** (sem ela não se publica atualização). Fica
  nos segredos do repositório e com o dono; nunca no git.
- **O que sai:** um APK para instalar direto e um AAB para a Play Store, construídos no GitHub Actions
  (`.github/workflows/app-android.yml`), nunca no deploy.
  Em PR sai um APK de teste (chave descartável, abre com a barra de endereço); a chave de verdade só é
  usada em run à mão ou em etiqueta `app-android-v*`, e o run confere a impressão digital contra o site.
- **Dentro do app:** tela de abertura com a cor de fundo da Zaeon (sem piscar branco), atalhos do ícone, botão de
  voltar do aparelho navegando no histórico, tela cheia.
- **Notificações:** ficam fora desta etapa.

## 6. Login com Google na casca de Windows

O Google recusa login dentro de janela embutida. O caminho correto é o mesmo dos apps grandes (OAuth com PKCE):

1. Na casca, "Entrar com Google" cria um **segredo** que fica só na janela (sessionStorage) e navega para
   `/entrar-no-app?desafio=…`, onde o `desafio` é o SHA-256 do segredo. A casca manda esse endereço para o
   **navegador do sistema**; a janela fica onde está.
2. No navegador a pessoa entra normalmente (o NextAuth de sempre: Google ou código por e-mail) e confirma
   "Continuar no app". O servidor cria um **código de uso único**, que vale 60 segundos e fica amarrado àquela conta e
   àquele desafio (`POST /api/auth/app/codigo`), e a página abre `zaeon://entrar?codigo=…`.
3. O sistema entrega esse endereço à casca. Ela leva a janela para `/login/app?codigo=…`, que junta o código com o
   segredo guardado e chama `signIn("app", { codigo, segredo })`. O servidor confere os dois, apaga o código e o próprio
   NextAuth grava o cookie de sessão **na janela**.

Como ficou construído (etapa 2): a troca é um provedor de credenciais `app` do NextAuth, e não uma rota
`/api/auth/app/trocar` como o desenho previa — assim o cookie e o token saem do mesmo código do login do site, sem uma
segunda fábrica de sessão para manter. O miolo está em `lib/auth/appLogin.ts`.

Regras: o código serve uma tentativa só, certa ou errada; sem o segredo certo não vale nada (quem interceptar o endereço
`zaeon://` não entra); o código nunca é a sessão e o banco guarda só o resumo dele; 5 pedidos e 5 trocas por minuto;
a casca só aceita `zaeon://entrar?codigo=` com exatamente o formato do código; tudo atrás da chave `APP_LOGIN=1`, que
nasce desligada (sem ela não existem a página, a rota nem o provedor). Nada disso muda o login do site.

O que a sessão do app **não** carrega: a marca `google_verified` do token, que só nasce de um login direto no Google
(hoje ela serve à prova de APK do Octa). Quem precisar dela usa o site.

No Android (TWA) nada disso é necessário: lá o login acontece no Chrome de verdade.

## 7. Fluidez no celular

Uma revisão das telas que a pessoa usa no celular, em 360, 390 e 430 px de largura, em pé e deitado, com esta lista:

- alvo de toque com pelo menos 44 px e espaço entre alvos vizinhos;
- nada escondido atrás do entalhe, da barra de gestos ou do teclado (áreas seguras, altura em `dvh`);
- campo de texto com letra de 16 px ou mais (abaixo disso o iPhone dá zoom sozinho);
- nada que só funcione com o mouse parado em cima;
- o botão e o gesto de voltar fazem o que a pessoa espera (fecham a janela aberta antes de sair da tela);
- resposta ao toque em menos de 100 ms, mesmo quando o servidor demora (estado de "carregando" no próprio botão);
- rolagem sem travar: listas longas sem redesenho inteiro, imagens com tamanho reservado, sem pulo de layout;
- a primeira tela útil aparece rápido em 4G: o que é pesado (3D, editores) só carrega quando é aberto;
- quem pede menos movimento vê tudo parado no lugar.

**Telas, nesta ordem:** entrar · conversa com a Aura · Sala de Estudos (lista, anel, lição) · Mensagens · Perfil e
menu. O ciberespaço 3D e o Octa ficam fora: são de computador.

Cada tela vira uma lista do que falha, medida no navegador e, no fim, num aparelho Android de verdade pelo APK.

## 8. Etapas (um PR por etapa, nada ligado em produção sem o dono pedir)

1. **Casca de Windows** que abre a Zaeon, com e-mail e senha funcionando, a tela de sem conexão e o fluxo que gera o
   instalador. Testada aqui como app de Mac.
2. **Login com Google na casca** (seção 6), atrás de `APP_LOGIN`.
3. **App de Android** (TWA), o `assetlinks.json` e o fluxo que gera o APK.
4. **Fluidez no celular:** a revisão da seção 7 e as correções, tela por tela.
5. **Lojas e iPhone**, quando o dono tiver as contas.

## 9. O que é do dono

- Criar as contas, se quiser loja: Google Play (taxa única), Microsoft Store (taxa única), Apple (anual).
- Comprar o certificado de assinatura do Windows, se quiser tirar o aviso do SmartScreen.
- Guardar a chave de assinatura do Android.
- Testar o instalador no Windows dele: eu não tenho como abrir um Windows daqui.
- Instalar o Xcode completo, se quiser o app de iPhone feito neste Mac.

## 10. Fora do escopo

Notificações por push, modo sem internet além do que já existe, pagamentos dentro do app, reescrever telas em
nativo, app de TV.
