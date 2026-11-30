# Programa Anchor do marketplace — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** um programa Anchor `zaeon_mercado` (split 90/10 e 100% item, recibo PDA por compra) na devnet, chamado pelo checkout do app sem SDK, com a conferência do servidor lendo a chamada ao programa.

**Architecture:** Rust/Anchor em `solana/` (fora do tsconfig/vitest), testado com litesvm. No app, `lib/solana/devnetTx` ganha instrução genérica + PDA; `lib/mercado/programa` codifica as chamadas; `compra`/`verificar` escolhem o caminho pelo `via` gravado na `Compra`. Um teste de ponta a ponta na rede LOCAL (solana-test-validator) prova TS ↔ programa sem SOL da devnet.

**Tech Stack:** Anchor 0.32.1, solana-cli 3.1.11, Rust nightly local, litesvm; TypeScript/vitest; Prisma (Mongo).

**Spec:** docs/superpowers/specs/2026-11-29-programa-anchor-mercado-design.md

## Global Constraints
- TESOURO fixo no programa: `88cajtC8Chh1tbR8aMnnkqXz9sQ73kqKmypkPakRHy59`.
- Split: autor = `total * 9 / 10` (pra baixo), tesouro = resto — igual a `lib/mercado/preco.dividir`.
- Recibo PDA seeds: `[b"recibo", compra_id]`, `compra_id: [u8; 12]` = bytes do ObjectId.
- Discriminador Anchor = `sha256("global:<nome>")[0..8]`; dados = discriminador ‖ compra_id (12 B) ‖ total (u64 LE).
- Sem SDK de Solana no app; nenhuma chave no git; nada de mainnet.
- `MERCADO_PROGRAMA_ID` vazio → caminho de hoje (System + memo). `Compra.via` ausente = `"sistema"`.

## Review Focus
1. Mensagem com contas repetidas/papéis misturados (pagador também é conta de instrução) → ordem e cabeçalho corretos (Task 2 testa contra o layout esperado e a rede local, Task 6).
2. Transação que chama o programa com OUTRO compra_id, ou recibo PDA trocado → `memo_errado`/`recibo_errado` (Task 4).
3. Tesouro do env ≠ TESOURO do programa → checkout recusa antes de montar (Task 5).
4. Compra pendente antiga (via sistema) continua conferida pelo caminho antigo depois de ligar o programa (Task 5).
5. Pagar a mesma compra duas vezes on-chain → a 2ª falha no `init` do recibo (Task 1).

---

### Task 1: O programa `zaeon_mercado` + testes Rust
**Files:** Create `solana/Anchor.toml`, `solana/Cargo.toml`, `solana/programs/zaeon_mercado/{Cargo.toml,Xargo.toml,src/lib.rs}`, `solana/programs/zaeon_mercado/tests/compra.rs`; Modify `.gitignore` (`solana/target/`, `solana/.anchor/`, `solana/test-ledger/`, `.env.programa-devnet.local`), `tsconfig.json` exclude `solana`.
**Produces:** program id (from `solana-keygen new -o solana/target/deploy/zaeon_mercado-keypair.json`, copied to `.env.programa-devnet.local`); instruções `comprar_curso(compra_id: [u8;12], total: u64)`, `comprar_item(compra_id, total)`; contas na ordem: curso = [comprador(s,w), autor(w), tesouro(w), recibo(w), system_program]; item = [comprador(s,w), tesouro(w), recibo(w), system_program]; `Recibo { comprador, autor, total, autor_lamports, zaeon_lamports, tipo: u8 (0 curso, 1 item), quando: i64, bump }`; erros `TotalZero`, `AutorEhComprador`, `AutorEhTesouro`.
- [ ] Tests (litesvm, carregando o .so do `anchor build`): `curso_divide_90_10` (total 125_000_000 → autor 112_500_000, tesouro 12_500_000, recibo gravado); `item_vai_todo_pro_tesouro`; `mesma_compra_duas_vezes_falha`; `tesouro_errado_falha`; `total_zero_falha`; `autor_igual_comprador_falha`.
- [ ] Run `cd solana && anchor build && cargo test -p zaeon_mercado` → FAIL before the program, PASS after.
- [ ] Commit.

### Task 2: `devnetTx` — instrução genérica + PDA
**Files:** Modify `lib/solana/devnetTx.ts`, `lib/solana/devnetTx.test.ts` (or new `lib/solana/programaTx.test.ts`).
**Produces:** `Instrucao` += `{ programa: string; contas: { chave: string; assina: boolean; escreve: boolean }[]; dados: Uint8Array }`; `montarMensagem` calcula a ordem (assina+escreve, assina, escreve, leitura; pagador sempre 1º) e o cabeçalho `[nAssinantes, nAssinantesSóLeitura, nNãoAssinantesSóLeitura]`; `acharPda(seeds: Uint8Array[], programa: string): { endereco: string; bump: number }` (sha256 de seeds‖bump‖programa‖"ProgramDerivedAddress", bump de 255 pra baixo, pula ponto NA curva ed25519).
- [ ] Tests: as mensagens de hoje (transferir+memo) saem byte a byte iguais; uma instrução genérica com o pagador repetido não duplica conta; cabeçalho de [pagador, 2 escreve, 1 leitura + programa] = `[1,0,2]`; `acharPda` bate com `solana find-program-derived-address <id> string:recibo hex:<12 bytes>` (vetor gravado no teste).
- [ ] Commit.

### Task 3: `lib/mercado/programa.ts`
**Produces:** `programaId(env = process.env): string | null` (de `MERCADO_PROGRAMA_ID`, base58 de 32 bytes), `TESOURO_DO_PROGRAMA`, `discriminador(nome): Uint8Array`, `reciboDa(compraId, programa)`, `instrucaoComprarCurso({ programa, comprador, autor, tesouro, compraId, total })`, `instrucaoComprarItem({ programa, comprador, tesouro, compraId, total })` → `Instrucao`.
- [ ] Tests: discriminador = `sha256("global:comprar_curso").slice(0,8)`; dados = 8+12+8 bytes com total LE; contas na ordem da Task 1; compraId que não é ObjectId → erro.
- [ ] Commit.

### Task 4: `verificarPrograma`
**Files:** Modify `lib/mercado/verificar.ts`, `lib/solana/devnetTx.ts` (`TxParseada.meta.innerInstructions?`), tests.
**Produces:** `verificarPrograma(tx, { programa, pagador, autor, tesouro, lamportsAutor, lamportsZaeon, compraId, tipo: "curso"|"item" }): Verificacao | "recibo_errado"` — tx ok; pagador = conta 0 e assina; UMA instrução do programa (jsonParsed: `{ programId, accounts, data }`), discriminador do tipo, compra_id certo (senão `memo_errado`), total ≥ autor+zaeon (senão `valor_errado`); contas autor/tesouro iguais às do checkout (senão `valor_errado`); conta recibo = `reciboDa(compraId)` (senão `recibo_errado`); transferências internas do pagador ≥ o esperado por destino (senão `valor_errado`).
- [ ] Tests: ok; outro compra_id; recibo trocado; tesouro trocado; inner transfer a menos; tx falhou; duas instruções do programa.
- [ ] Commit.

### Task 5: Checkout pelo programa (`via`)
**Files:** Modify `prisma/schema.prisma` (`Compra.via String?`), `lib/mercado/compra.ts`, `lib/mercado/rede.ts`, `app/api/mercado/checkout/route.ts` (503 sem_tesouro quando tesouro ≠ programa), `app/api/mercado/checkout/[id]/confirmar/route.ts` (msg `recibo_errado`), tests.
**Produces:** deps `programa?: string | null`; `abrirCheckout` grava `via = programa ? "programa" : "sistema"`, recusa `tesouro_diferente` (rota → 503 sem_tesouro) quando `programa && tesouro !== TESOURO_DO_PROGRAMA`, reaproveita checkout aberto só com o mesmo `via`; `instrucoesDaCompra(c, programa)` devolve a chamada ao programa quando `c.via === "programa"`; `confirmarCompra` usa `verificarPrograma` quando `via === "programa"`, senão `verificarPagamento`.
- [ ] Tests: via gravado; mensagem da Phantom chama o programa; pagar com Zaeon prepara a instrução do programa; confirmar pelo programa; pendente antiga `via` ausente confirma pelo caminho antigo com o programa ligado; tesouro diferente → recusa.
- [ ] Commit.

### Task 6: Rede local de ponta a ponta + deploy + prova
**Files:** Create `scripts/mercado-programa-local.ts`, `solana/deploy-devnet.sh`; Modify `scripts/mercado-devnet-prova.ts` (usa o programa se `MERCADO_PROGRAMA_ID`).
- [ ] `solana-test-validator --reset --bpf-program <id> solana/target/deploy/zaeon_mercado.so` (+ `--account`/airdrop local pro comprador e tesouro) e `npx tsx scripts/mercado-programa-local.ts http://127.0.0.1:8899` → curso e item pagos pela mensagem do app, `verificarPrograma` = ok nos dois, 2ª compra igual falha.
- [ ] `deploy-devnet.sh`: converte `ZAEON_TESOURO_SEMENTE` → keypair JSON temporário (600, apagado no fim), `solana program deploy --program-id <keypair> --upgrade-authority <tesouro> --keypair <tesouro> -u devnet`; recusa se o saldo < 4 SOL.
- [ ] Commit, suite + tsc, push.
