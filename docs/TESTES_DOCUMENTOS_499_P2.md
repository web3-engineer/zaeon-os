# Testes do #499 (Parte 2): sempre ler o anexo, mesmo em pergunta curta

Pedido da issue [#499](https://github.com/web3-engineer/zaeon-os/issues/499) (Parte 2): garantir que uma pergunta curta sobre o documento anexado não caia no caminho rápido (`quick`) sem ler o arquivo, nem receba resposta genérica do cache compartilhado.

## O que muda

### 1. Anexo tira o turno do modo `quick` ([`lib/agent/aura-harness.ts`](../lib/agent/aura-harness.ts))
- Antes: apenas turnos com link colado (`temUrl && passosDeUrl > 0`) subiam de `quick` para `elaborated` no `classify()`.
- Como `trajectory.ts` pula `plan()` inteiro quando `mode === "quick"`, uma pergunta curta como `"qual o valor na p. 6?"` caía em `duvida_rapida` (`quick`) e respondia sem executar `ler_anexo`.
- Agora: quando há anexo no turno (`passosDeAnexo(c).length > 0`) e a intenção não é `sobre_a_aura`, o `classify()` sobe `mode` de `"quick"` para `"elaborated"`, garantindo que `plan()` e `ler_anexo` rodem sempre.
- Perguntas sobre a própria Aura (`sobre_a_aura`) e turnos sem anexo continuam em `quick`.

### 2. Turno com anexo ou imagem não usa nem grava o cache compartilhado ([`lib/agent/runChatTurn.ts`](../lib/agent/runChatTurn.ts))
- `usaCache` agora exige `!(params.anexos?.length) && !(params.imagens?.length)`: uma pergunta curta e autocontida com PDF ou imagem anexados não pode ser respondida por `aura_cache_respostas` sem ler o arquivo, nem gravar resposta dependente do arquivo do aluno no cache compartilhado.

## Testes automáticos

- `lib/agent/aura-harness.anexo.test.ts` (+3 testes, 12/12 passando):
  - com anexo, `quick` (`duvida_rapida`, `conversa`, `explicar_conceito`) sobe para `elaborated`; sem anexo, continua `quick`;
  - `sobre_a_aura` continua `quick` mesmo com anexo na conversa;
  - ponta a ponta: pergunta curta `"qual o valor na p. 6?"` sobre fato plantado (`R$ 42.500,00`) roda `ler_anexo`, entrega o conteúdo da p. 6 ao rascunho e não marca o turno como degradado.
- `lib/agent/runChatTurn.cache.test.ts` (+1 teste, 6/6 passando):
  - turno com anexo nem consulta nem grava no cache compartilhado.
- `lib/agent/aura-harness.url.test.ts` (15/15), `lib/agent/aura-harness.sobreAura.test.ts` (4/4) e `lib/agent/runChatTurn.test.ts` (19/19) passando.

## Como testar no app (logado)

1. Suba uma apostila ou PDF com um fato específico em uma página (ex.: valor na página 6).
2. Envie uma pergunta curta (até 8 palavras), como `"qual o valor na p. 6?"`.
3. Confirme que a Aura anuncia a coleta/leitura do anexo e responde com o valor da página 6 (em vez de responder sem ler ou dizer que não tem acesso).

## Resultado dos testes

| Teste | Resultado |
|---|---|
| `aura-harness.anexo.test.ts` (12) + `runChatTurn.cache.test.ts` (6) + `url` (15) + `sobreAura` (4) + `runChatTurn` (19) | ✅ 56/56 passando |
| `anexos.test.ts` (23) + `anexosPr3.test.ts` (11) + `chatDocumentosPr3b.test.ts` (15) + `chatDocumentosPr4.test.ts` (14) + `router` (21) + `perguntaDeCapacidade` (11) | ✅ 95/95 passando |
| `npx tsc --noEmit` (com `--max-old-space-size=4096`) + `eslint` nos arquivos alterados | ✅ 0 erros |
| Teste logado no app com PDF real | ⏳ pronto para validar com a Parte 3 |
