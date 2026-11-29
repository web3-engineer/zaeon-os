#!/usr/bin/env bash
# solana/deploy-devnet.sh — publica (ou atualiza) o programa zaeon_mercado na DEVNET.
#   - quem paga e quem pode atualizar o programa é o TESOURO (ZAEON_TESOURO_SEMENTE; sem env, lê .env.tesouro-devnet.local);
#   - o endereço do programa vem de solana/target/deploy/zaeon_mercado-keypair.json (ou de .env.programa-devnet.local);
#   - recusa se o tesouro tiver menos de 4 SOL (o aluguel do programa é ~2–3 SOL).
# Uso: bash solana/deploy-devnet.sh        (SOLANA_RPC=… pra outro RPC da devnet; com HELIUS_API_KEY usa a Helius)
set -euo pipefail
cd "$(dirname "$0")/.."

TESOURO_ESPERADO="88cajtC8Chh1tbR8aMnnkqXz9sQ73kqKmypkPakRHy59"
CHAVE_PROG="solana/target/deploy/zaeon_mercado-keypair.json"

if [ -z "${ZAEON_TESOURO_SEMENTE:-}" ] && [ -f .env.tesouro-devnet.local ]; then set -a; . ./.env.tesouro-devnet.local; set +a; fi
[ -n "${ZAEON_TESOURO_SEMENTE:-}" ] || { echo "sem ZAEON_TESOURO_SEMENTE"; exit 1; }

if [ ! -f "$CHAVE_PROG" ]; then
  [ -f .env.programa-devnet.local ] || { echo "sem a chave do endereço do programa ($CHAVE_PROG ou .env.programa-devnet.local)"; exit 1; }
  mkdir -p solana/target/deploy
  ( umask 077; grep '^MERCADO_PROGRAMA_CHAVE=' .env.programa-devnet.local | cut -d= -f2- > "$CHAVE_PROG" )
fi

if [ -n "${SOLANA_RPC:-}" ]; then RPC="$SOLANA_RPC"
elif [ -n "${HELIUS_API_KEY:-}" ]; then RPC="https://devnet.helius-rpc.com/?api-key=${HELIUS_API_KEY}"
else RPC="https://api.devnet.solana.com"; fi

CHAVE_TES="$(mktemp)"; chmod 600 "$CHAVE_TES"; trap 'rm -f "$CHAVE_TES"' EXIT
TES="$(npx tsx scripts/tesouro-keypair.ts "$CHAVE_TES")"
[ "$TES" = "$TESOURO_ESPERADO" ] || { echo "o tesouro do env ($TES) não é o fixo no programa ($TESOURO_ESPERADO)"; exit 1; }

SALDO="$(solana balance "$TES" -u "$RPC" | awk '{print $1}')"
echo "tesouro $TES · saldo $SALDO SOL"
awk -v s="$SALDO" 'BEGIN { exit !(s >= 4) }' || { echo "precisa de pelo menos 4 SOL no tesouro (devnet) — abasteça em faucet.solana.com"; exit 1; }

( cd solana && anchor build )
solana program deploy solana/target/deploy/zaeon_mercado.so \
  --program-id "$CHAVE_PROG" --keypair "$CHAVE_TES" --upgrade-authority "$CHAVE_TES" -u "$RPC"

PROG="$(solana-keygen pubkey "$CHAVE_PROG")"
echo
echo "publicado: https://explorer.solana.com/address/${PROG}?cluster=devnet"
echo "coloque no .env do app:  MERCADO_PROGRAMA_ID=${PROG}"
