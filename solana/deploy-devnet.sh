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

# só a semente sai do arquivo (o resto dele não vira variável de ambiente)
if [ -z "${ZAEON_TESOURO_SEMENTE:-}" ] && [ -f .env.tesouro-devnet.local ]; then
  ZAEON_TESOURO_SEMENTE="$(grep '^ZAEON_TESOURO_SEMENTE=' .env.tesouro-devnet.local | head -1 | cut -d= -f2- | tr -d '"\r ')"
  export ZAEON_TESOURO_SEMENTE
fi
[ -n "${ZAEON_TESOURO_SEMENTE:-}" ] || { echo "sem ZAEON_TESOURO_SEMENTE"; exit 1; }

if [ ! -f "$CHAVE_PROG" ]; then
  [ -f .env.programa-devnet.local ] || { echo "sem a chave do endereço do programa ($CHAVE_PROG ou .env.programa-devnet.local)"; exit 1; }
  mkdir -p solana/target/deploy
  ( umask 077; grep '^MERCADO_PROGRAMA_CHAVE=' .env.programa-devnet.local | cut -d= -f2- > "$CHAVE_PROG" )
fi

if [ -n "${SOLANA_RPC:-}" ]; then RPC="$SOLANA_RPC"
elif [ -n "${HELIUS_API_KEY:-}" ]; then RPC="https://devnet.helius-rpc.com/?api-key=${HELIUS_API_KEY}"
else RPC="https://api.devnet.solana.com"; fi

CHAVE_TES="$(mktemp)"; CONF="$(mktemp)"; chmod 600 "$CHAVE_TES" "$CONF"; trap 'rm -f "$CHAVE_TES" "$CONF"' EXIT
# o RPC vai num config do CLI (600, apagado no fim): a chave da Helius não aparece na lista de processos
printf 'json_rpc_url: "%s"\nwebsocket_url: ""\nkeypair_path: "%s"\ncommitment: confirmed\n' "$RPC" "$CHAVE_TES" > "$CONF"
TES="$(npx tsx scripts/tesouro-keypair.ts "$CHAVE_TES")"
[ "$TES" = "$TESOURO_ESPERADO" ] || { echo "o tesouro do env ($TES) não é o fixo no programa ($TESOURO_ESPERADO)"; exit 1; }

SALDO="$(solana balance "$TES" -C "$CONF" | awk '{print $1}')"
echo "tesouro $TES · saldo $SALDO SOL"
awk -v s="$SALDO" 'BEGIN { exit !(s >= 4) }' || { echo "precisa de pelo menos 4 SOL no tesouro (devnet) — abasteça em faucet.solana.com"; exit 1; }

( cd solana && anchor build )
solana program deploy solana/target/deploy/zaeon_mercado.so \
  --program-id "$CHAVE_PROG" --keypair "$CHAVE_TES" --upgrade-authority "$CHAVE_TES" -C "$CONF"

PROG="$(solana-keygen pubkey "$CHAVE_PROG")"
echo
echo "publicado: https://explorer.solana.com/address/${PROG}?cluster=devnet"
echo "coloque no .env do app:  MERCADO_PROGRAMA_ID=${PROG}"
