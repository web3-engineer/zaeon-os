# Zaeon para Android

O app abre a Zaeon no Chrome do aparelho, em tela própria e sem a barra de endereço (o nome técnico é TWA,
Trusted Web Activity). As telas são as do site: o que é publicado lá chega aqui sem reinstalar. O login é o do
Chrome, então entrar com Google funciona sem nada a mais. Microfone e câmera também são os do Chrome.
Desenho: `docs/superpowers/specs/2026-12-25-apps-windows-mobile-design.md`.

O app não tem código próprio. Quem faz o trabalho é a biblioteca do Google
(`com.google.androidbrowserhelper`), a mesma que a ferramenta deles (Bubblewrap) usa.

## O que mora aqui

| Arquivo | Para quê |
|---|---|
| `app/build.gradle` | a identidade do app (`br.com.zaeon.app`), a versão e de onde vem a chave de assinatura |
| `app/src/main/AndroidManifest.xml` | o que o app declara ao Android: abertura, cores, atalhos, links |
| `app/src/main/res/values/strings.xml` | o endereço de abertura e o vínculo com o site |
| `app/src/main/res/xml/shortcuts.xml` | os atalhos de segurar o ícone (Aura, Estudos, Escritório) |
| `app/src/main/res/mipmap-*` · `drawable-*` | o ícone e a imagem de abertura, tirados de `public/icons` |
| `criar-chave.sh` | cria a chave de assinatura, uma vez, na máquina do dono |
| `public/.well-known/assetlinks.json` (na raiz) | o site dizendo "este app é meu" |
| `lib/apps/android.test.ts` (na raiz) | confere que o app, o manifesto do site e o vínculo dizem a mesma coisa |
| `.github/workflows/app-android.yml` (na raiz) | monta o APK e o AAB |

## Baixar e instalar um APK

O app é montado no GitHub, não nesta máquina.

1. Abra o run do fluxo `app-android` (no PR, ou em Actions).
2. Baixe o artefato `zaeon-android-teste` (ou `zaeon-android`, quando houver chave).
3. Passe o `.apk` para o celular e toque nele. O Android pede para permitir a instalação por aquele app
   (navegador ou gerenciador de arquivos).

O **APK de teste** é assinado com uma chave descartável. Ele instala e abre a Zaeon, mas **com a barra de
endereço do Chrome em cima**: o site só some com a barra para o app assinado com a chave que ele conhece.

## A chave de assinatura (parte do dono, uma vez)

> **Feito em 25/12/2026.** A chave existe (em `~/zaeon-android/` no Mac do dono, com a senha em `senha.txt`),
> está nos segredos do repositório e a impressão digital dela já está no `assetlinks.json`. Os passos abaixo
> ficam como referência: **não crie outra chave**, ou as atualizações deixam de instalar por cima.

A chave prova que uma atualização veio de quem publicou o app. **Sem ela não se publica atualização, nunca
mais.** Ela nunca entra no git.

1. Crie a chave. O roteiro pede uma senha, que só você vê:

   ```bash
   sh apps/android/criar-chave.sh
   ```

   Ela fica em `~/zaeon-android/zaeon-android.jks`. Guarde esse arquivo e a senha em lugar seguro, com cópia.

2. Ponha a chave e a senha nos segredos do repositório (o segundo comando pede a senha na hora):

   ```bash
   base64 -i ~/zaeon-android/zaeon-android.jks | gh secret set ANDROID_CHAVE_BASE64 --repo web3-engineer/zaeon-os
   ```

   ```bash
   gh secret set ANDROID_CHAVE_SENHA --repo web3-engineer/zaeon-os
   ```

   ```bash
   gh secret set ANDROID_CHAVE_APELIDO --repo web3-engineer/zaeon-os --body zaeon
   ```

3. A última linha do roteiro mostra a impressão digital da chave (`SHA256: AB:CD:…`). Ela **não é segredo**.
   É ela que entra em `public/.well-known/assetlinks.json`:

   ```json
   [
     {
       "relation": ["delegate_permission/common.handle_all_urls"],
       "target": {
         "namespace": "android_app",
         "package_name": "br.com.zaeon.app",
         "sha256_cert_fingerprints": ["AB:CD:…"]
       }
     }
   ]
   ```

   Esse arquivo vai para o ar junto com o site. Enquanto a lista estiver vazia, todo APK abre com a barra de
   endereço.

## Gerar o app assinado e lançar

- **À mão:** Actions → `app-android` → Run workflow. Com a chave nos segredos, sai o artefato `zaeon-android`
  com o APK assinado e o AAB. O run avisa se a impressão digital ainda não está no `assetlinks.json`.
- **Lançamento:** crie a etiqueta `app-android-v0.1.0` (o número que for). O fluxo exige a chave e a impressão
  digital no site, e publica o APK num lançamento do GitHub.

A chave só é usada fora de PR: código de PR não encosta nela.

## Play Store (etapa 5)

O arquivo que se envia é o `.aab`. A Play Store **assina de novo** o app com uma chave dela (Play App
Signing). Quando isso acontecer, a impressão digital dessa segunda chave (Play Console → Integridade do app)
também precisa entrar em `sha256_cert_fingerprints`, ao lado da nossa. Sem ela, quem instala pela loja vê a
barra de endereço.

## Versões

Plugin do Android 8.9.1, Gradle 8.11.1, Java 17, biblioteca 2.8.0, Android 16 (API 36) como alvo e Android 7
(API 24) como mínimo. São as do modelo do Bubblewrap em dez/2026. O projeto não guarda o `gradlew` (é um
binário): a versão do Gradle fica escrita no fluxo do GitHub.

## Montar nesta máquina (opcional)

Precisa de Java 17, Gradle 8.11.1 e o Android SDK com a plataforma 36.

```bash
cd apps/android && gradle assembleDebug
```

Para assinar daqui, o build lê três variáveis de ambiente: `ZAEON_ANDROID_CHAVE` (caminho do `.jks`),
`ZAEON_ANDROID_CHAVE_SENHA` e `ZAEON_ANDROID_CHAVE_APELIDO`.

## Fora desta etapa

Notificações, publicação nas lojas e a revisão das telas no celular (etapa 4 do desenho).
