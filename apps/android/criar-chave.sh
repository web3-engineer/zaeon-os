#!/bin/sh
# Cria a chave que assina o app de Android da Zaeon. Roda UMA vez, na máquina do dono.
#
#   sh apps/android/criar-chave.sh
#
# A chave fica FORA do repositório, em ~/zaeon-android/zaeon-android.jks. Guarde esse arquivo e a
# senha num lugar seguro e com cópia: sem os dois não dá para publicar atualização do app, nunca mais.
# No fim, o roteiro mostra a impressão digital (SHA-256) da chave. Ela NÃO é segredo: é o que entra
# em public/.well-known/assetlinks.json para o site reconhecer o app.
set -eu

PASTA="$HOME/zaeon-android"
CHAVE="$PASTA/zaeon-android.jks"
APELIDO="zaeon"

if ! command -v keytool >/dev/null 2>&1; then
    echo "Não achei o keytool. Ele vem com o Java (JDK): instale o Java e rode de novo." >&2
    exit 1
fi

if [ -e "$CHAVE" ]; then
    echo "Já existe uma chave em $CHAVE. Não vou criar outra por cima." >&2
    echo "A impressão digital dela (o keytool pede a senha):" >&2
    keytool -list -v -keystore "$CHAVE" -alias "$APELIDO" | grep "SHA256:"
    exit 0
fi

mkdir -p "$PASTA"
chmod 700 "$PASTA"

echo "Vou criar a chave em $CHAVE."
echo "O keytool vai pedir uma senha (duas vezes). Escolha uma forte e guarde: ela não aparece na tela."
keytool -genkeypair -v \
    -keystore "$CHAVE" -storetype PKCS12 \
    -alias "$APELIDO" -keyalg RSA -keysize 4096 -validity 10950 \
    -dname "CN=Zaeon, O=Zaeon, C=BR"
chmod 600 "$CHAVE"

echo
echo "Pronto. Impressão digital da chave (digite a senha de novo):"
keytool -list -v -keystore "$CHAVE" -alias "$APELIDO" | grep "SHA256:"
echo
echo "Agora siga a seção \"A chave de assinatura\" de apps/android/README.md:"
echo "  1. guarde $CHAVE e a senha em lugar seguro, com cópia;"
echo "  2. ponha a chave e a senha nos segredos do repositório;"
echo "  3. mande a linha SHA256 acima para entrar no assetlinks.json do site."
