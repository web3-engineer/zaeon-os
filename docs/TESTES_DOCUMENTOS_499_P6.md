# Testes do #499 (Parte 6): comparar documentos pelo mesmo pipeline completo com páginas

Pedido da issue [#499](https://github.com/web3-engineer/zaeon-os/issues/499) (Parte 6): quando o aluno envia 2 ou mais arquivos, cada documento passa pelo mesmo caminho completo da Parte 3 (extração única por hash, páginas preservadas sem corte de 40 págs, busca por documento), e a síntese cruzada compara convergências, divergências e lacunas citando páginas de cada arquivo.

## O que muda

### 1. Vários arquivos pelo mesmo pipeline por hash da Parte 3 ([`components/chat/useAnexoChat.tsx`](../components/chat/useAnexoChat.tsx), [`lib/chat/anexoCliente.ts`](../lib/chat/anexoCliente.ts), [`lib/chat/auraClient.ts`](../lib/chat/auraClient.ts), [`components/study/StudyCoworkChat.tsx`](../components/study/StudyCoworkChat.tsx), [`components/research/ResearchChat.tsx`](../components/research/ResearchChat.tsx), [`lib/agent/anexos-server.ts`](../lib/agent/anexos-server.ts), [`app/api/ai/chat/route.ts`](../app/api/ai/chat/route.ts))
- `useAnexoChat` mantém os chips visuais do `lote` (e upload para a base), mas também preserva os payloads e hashes em `anexosLoteRef` quando múltiplos PDFs/DOCXs entram na conversa.
- `fetchChatComAnexo` aceita 1 ou múltiplos anexos: envia `anexos: [...]` no 1º turno e apenas `{ anexoId, anexoNome }` nos seguintes, com retry automático com `fileData` em `410`.
- `resolverAnexosDaRequisicao` em `anexos-server.ts` resolve cada arquivo via hash cache ou extração completa, atribuindo ids `a1`, `a2`, `a3`... em ordem e permitindo uso imediato mesmo sem dependência de embeddings na base.

### 2. Coleta por documento e síntese cruzada citando páginas ([`lib/agent/aura-harness.ts`](../lib/agent/aura-harness.ts), [`lib/agent/sintese.ts`](../lib/agent/sintese.ts))
- `passosDeAnexo` passa a gerar uma chamada `{ tool: "buscar_no_anexo", args: { pergunta, anexo: a.id } }` por documento em turnos com 2+ arquivos grandes/indexados, garantindo que cada PDF contribua igualmente com trechos e páginas (`p. N`).
- `anexosEmJogo` deixa de limitar o anexo aos primeiros caracteres da p. 1 quando há pergunta/páginas indexadas: seleciona os trechos mais relevantes por documento marcados com `[p. N]` via `buscarNoAnexo` (e eventuais achados visuais da evidência).
- `promptDaSintese` instrui o modelo a citar título e número de página (`Doc A, p. X vs. Doc B, p. Y`) em `comum`, `divergem`, `lacunas` e `porDocumento`.

## Testes automáticos e verificação

- `lib/agent/sintese.test.ts`: extração de páginas avançadas em `anexosEmJogo` com `[p. 37]` e regra explícita de citação de página no prompt da síntese.
- `lib/agent/aura-harness.sintese.test.ts`: comparação ponta a ponta de 2 PDFs de 45 páginas com fatos na p. 12 e na p. 37, disparando `buscar_no_anexo` por arquivo e propagando páginas para a síntese e rascunho.
- `lib/agent/anexos-cache.test.ts`: `resolverAnexosDaRequisicao` para 2 arquivos, reuso de hash sem reextrair e detecção de `cacheMiss`.
- `lib/chat/auraClient.test.ts` & `components/chat/useAnexoChat.test.tsx`: fluxo cliente multi-anexo e limpeza ao remover chip do lote.
- `npx vitest run` (20 suítes cobrindo toda a jornada de documentos `#499`: `anexos`, `anexos-cache`, `toolsAnexo`, `aura-harness.anexo`, `aura-harness.sintese`, `sintese`, `descreverImagem`, `renderPagina`, `trechos/achar`, `trechos/literal`, `irParaFontePdf`, `auraClient`, `auraClient.chamadores`, `anexosPr3`, `capacidades`, `falhas`, `runChatTurn`, `runChatTurn.cache`, `useAnexoChat`): **324/324 passando**.
- `NODE_OPTIONS="--max-old-space-size=4096" npx tsc --noEmit`: **0 erros**.
- `npx eslint` nos arquivos alterados e novos: **0 erros**.
