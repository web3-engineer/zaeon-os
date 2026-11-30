# Programa Anchor do marketplace (split 90/10 on-chain) — design

Data: 2026-11-29 · Para: jurados do hackathon · Em cima do PR #894 (marketplace na devnet).

## Intenção
Os jurados perguntam pelo **endereço do programa** da Zaeon. Hoje cada compra são duas transferências do System
Program + um memo, e quem garante o 90/10 é a conferência do servidor. O dono quer um **programa Anchor próprio, na
devnet, ligado ao checkout**: cada clique em "comprar" no app (carteira Zaeon, Phantom, Solflare) chama o programa,
que faz o split na própria rede e deixa um recibo on-chain. No explorer, a transação mostra o programa da Zaeon.

## Objetivos / fora do escopo / anti-objetivos
- **Objetivos:** programa `zaeon_mercado` na devnet com duas instruções — `comprar_curso` (90% autor / 10% tesouro) e
  `comprar_item` (100% tesouro, os itens pagos do catálogo); um RECIBO por compra (PDA), então a mesma compra não é
  paga duas vezes nem na rede; o checkout monta a chamada sem SDK (como hoje); o servidor só libera depois de ler na
  rede que o programa rodou com os valores certos; testes do programa em Rust; script de deploy na devnet.
- **Fora do escopo:** mainnet; a Cloak (segue a ferramenta à parte); preço on-chain (o preço continua do servidor —
  o programa recebe o total e divide); reembolso; mudar o tesouro depois do deploy sem atualizar o programa.
- **Anti-objetivos:** liberar uma compra que não passou pelo programa quando ele está ligado; um programa que aceite
  outro "tesouro" no lugar do da Zaeon; quebrar as compras pendentes de antes (feitas pelo System Program); pôr chave
  privada no git.

## Abordagens (decidido com o dono)
- **A, escolhida:** programa ligado ao checkout — toda compra do app passa por ele.
- B: programa à parte, demonstrado por script; o checkout continua com System Program. Mais rápido, mas os cliques
  no app não tocariam o programa.

## O desenho
**O programa** (`solana/programs/zaeon_mercado`, Anchor 0.32.1 — o que já está instalado):
- `TESOURO` fixo no código (`88cajtC8Chh1tbR8aMnnkqXz9sQ73kqKmypkPakRHy59`): a conta do tesouro tem `address = TESOURO`,
  então ninguém troca o destino dos 10%.
- `comprar_curso(compra_id: [u8; 12], total: u64)` — contas: `comprador` (assina, paga), `autor` (recebe),
  `tesouro` (= TESOURO), `recibo` (PDA `["recibo", compra_id]`, criado aqui, pago pelo comprador), `system_program`.
  Regras: `total > 0`; `autor ≠ comprador`; `autor ≠ tesouro`; autor recebe `total × 9 / 10` (arredonda pra baixo),
  o tesouro o resto — a MESMA conta de `lib/mercado/preco.dividir`. Transferências por CPI ao System Program.
- `comprar_item(compra_id, total)` — mesmas contas sem `autor`; tudo pro tesouro.
- `Recibo { comprador, autor (= tesouro no item), total, autor_lamports, zaeon_lamports, tipo: curso|item, quando
  (unix), bump }` + um evento `Comprado`. O `init` do PDA falha se o recibo já existe → a mesma compra não paga 2×.
- `compra_id` = os 12 bytes do ObjectId da `Compra` (o id do banco): o recibo aponta pra compra.

**O app** (sem SDK, como hoje):
- `lib/solana/devnetTx`: a mensagem passa a aceitar uma instrução GENÉRICA (programa + contas com assina/escreve +
  dados), com a ordem de contas e o cabeçalho da Solana calculados (hoje são fixos pra transferência + memo); e
  `acharPda(seeds, programa)` (sha256 + checagem "fora da curva" ed25519), conferido contra
  `solana find-program-derived-address`.
- `lib/mercado/programa.ts`: o id do programa (env `MERCADO_PROGRAMA_ID`), os discriminadores Anchor
  (`sha256("global:comprar_curso")[0..8]`), os dados (compra_id + total em u64 LE) e as contas de cada instrução.
- Checkout: com `MERCADO_PROGRAMA_ID` definido, `instrucoesDaCompra` vira UMA chamada ao programa (curso ou item);
  sem ele, o caminho de hoje (System + memo) — o app funciona antes do deploy. A `Compra` grava `via:
  "programa" | "sistema"` (aditivo), e a conferência segue o `via` da própria compra: pendente antiga continua sendo
  conferida do jeito antigo.
- Conferência (`verificar`): a transação existe e não falhou; o pagador assina e é a 1ª conta; há UMA instrução do
  programa da Zaeon com o discriminador certo, o `compra_id` desta compra e `total ≥` o do checkout; as contas
  autor/tesouro são as do checkout; e as transferências INTERNAS (meta.innerInstructions) pagaram autor e tesouro
  pelo menos o esperado.
- Phantom/Solflare: assinam a mesma mensagem (já funciona — só muda o conteúdo).

**Deploy** (`solana/deploy-devnet.sh`): quem paga e quem pode atualizar o programa é o TESOURO (a semente que já
existe, convertida pro formato de chave do CLI num arquivo ignorado). O par de chaves do ENDEREÇO do programa fica em
`solana/target/deploy/` (ignorado) e é copiado pra `.env.programa-devnet.local` (ignorado, 600) — sem ele não dá pra
atualizar o programa no mesmo endereço. Custo: ~2–3 SOL de aluguel na devnet (o tesouro precisa de ~10 SOL no total).
Depois do deploy: `MERCADO_PROGRAMA_ID` no .env e um pagamento real pelo programa
(`scripts/mercado-devnet-prova.ts` passa a usar o programa) com o link do explorer.

## Restrições
- Sem SDK de Solana no app (o vetting de dependências barra; e o node_modules é compartilhado).
- `solana/` fora do `tsconfig` e do vitest; o Rust compila com o toolchain local (o CI não compila Rust hoje).
- Nada de mainnet. Nenhuma chave no git.

## Respostas à leitura do construtor
- **O deploy entra neste trabalho?** O código, os testes em Rust (rede local) e o script entram agora. O deploy real
  e o pagamento real pelo programa rodam quando o tesouro tiver ~10 SOL (abastecido pelo dono, captcha). Até lá
  `MERCADO_PROGRAMA_ID` fica vazio e o app segue no caminho de hoje.
- **Tesouro do programa = tesouro do app:** com o programa ligado, o checkout RECUSA abrir se o tesouro do env for
  diferente do `TESOURO` do programa (código `sem_tesouro`, 503) — nunca monta uma compra que falharia na rede.
- **O recibo na conferência:** o servidor deriva o PDA `["recibo", compra_id]` e exige que ele seja a conta de recibo
  da instrução (sem RPC a mais). Instrução + transferências internas + PDA certo bastam; não lê a conta do recibo.
- **`via` congelado:** a `Compra` grava `via` ao nascer; um checkout aberto só é reaproveitado se o `via` for o mesmo;
  sem o campo (compras antigas) = `"sistema"`. O campo é aditivo (o `db push` do deploy cria).
- **Carteira de autor zerada:** o menor preço (US$ 5) dá ~0,03 SOL; 90% disso passa folgado do mínimo de aluguel de
  uma conta nova (~0,00089 SOL). Não precisa de piso novo.
- **Aluguel do recibo na carteira Zaeon:** ~0,0015 SOL por compra cabe nos 0,5 SOL; sem saldo, a simulação recusa e o
  caminho `saldo` que já existe responde.
- **Compute/priority fee:** nenhuma instrução extra; o padrão basta pra duas CPIs + um `init`.

## Deixado pro construtor
O nome exato das contas no Rust, o formato do evento, o framework de teste em Rust (litesvm ou o do Anchor), a
mensagem de erro de cada `require!`, como o script de deploy converte a semente.

## Decisões que tomei (dono, confira)
1. O TESOURO é fixo no código do programa (mais simples e mais seguro; trocar exige atualizar o programa).
2. O comprador paga o aluguel do recibo (~0,0015 SOL de teste por compra).
3. O tesouro é quem publica e quem pode atualizar o programa (sem chave nova pra guardar além da do endereço).
4. Com `MERCADO_PROGRAMA_ID` vazio o app usa o caminho de hoje — o deploy pode vir depois do merge.
