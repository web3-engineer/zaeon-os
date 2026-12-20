# Testes — #986 PR 1: defeitos das Mensagens

Card: **Mensagens: segurar no celular, resposta dupla do agente, texto longo e acabamentos** (#986).
Esta é a **PR 1 (os defeitos)**. Os acabamentos (barra de baixo no celular, caixa que cresce, busca vazia, emoji grande e detalhes) ficam para a PR 2.

Os achados vieram do teste em produção da #983 PR 2 (17/12), feito no notebook e num celular Android de verdade, e de uma revisão de experiência feita pelo Antigravity e conferida em produção.

## O que mudou

| Achado | Antes | Agora | Onde |
|---|---|---|---|
| **Q.** Segurar o texto no celular | O Android selecionava o texto (bolinhas azuis e a barra do Google) junto com o menu | Em tela de toque a bolha não seleciona texto (`[@media(hover:none)]:select-none`), e a seleção que o aparelho tenha começado é limpa ao abrir o menu. No computador continua dando para selecionar com o mouse. | `Bolha.tsx` |
| **R.** Segurar fora do texto | O menu abria e fechava sozinho: o cronômetro abria e, logo depois, o `contextmenu` do Android chamava o mesmo liga/desliga e fechava | Segurar e o `contextmenu` só **abrem** (`onSegurar`). O liga/desliga fica só na setinha. | `Bolha.tsx`, `Conversa.tsx` |
| **Y.** Botão de ações no celular | A setinha era escondida em tela de toque (`hidden`), e o leitor de tela não tinha como abrir o menu | A setinha some da tela, mas continua para o leitor de tela (`sr-only`) | `Bolha.tsx` |
| **U.** O agente respondia duas vezes | Figurinha e logo depois uma pergunta: as duas vezes do agente liam a pergunta e respondiam a mesma coisa | A vez de uma mensagem que já tem outra mais nova da mesma pessoa (na conversa só com o agente; no grupo, só se a nova menciona ele) é pulada (`motivo: "superada"`). A mais nova responde lendo as duas. **O harness (`lib/agent`) não mudou.** | `lib/canal/agent-turn.ts` (`superadaPorMaisNova`) |
| **V.** Acima de 4.000 caracteres | A caixa era limpa, a rota recusava e o texto ficava preso numa bolha com `!` | Contador a partir de 3.500 ("3.600/4.000", vermelho quando passa), o Enviar trava, e o Enter mostra "Máximo de 4.000 caracteres. Divida em duas mensagens." **com o texto ainda na caixa** | `Conversa.tsx`, `lib/mensagens/acoes.ts` |
| **W.** Mensagem que falhou | Só um `!` pequeno, sem menu | Embaixo da bolha: "Não enviada · **Tentar de novo** · Descartar". Tentar de novo manda o mesmo texto com a mesma resposta. | `Bolha.tsx`, `Conversa.tsx` (`postar`) |
| **P.** Selo do dia | Nunca sumia: o código esperava o selo a até 9px do topo, e no site ele gruda a 16px | O limite soma o `top` do selo e o espaço interno da lista. O selo também some ao abrir a conversa parada e na hora em que está em cima da linha "N mensagens novas". | `Conversa.tsx` |
| **N.** Citação de figurinha | Só um rostinho de 16px, sem texto | Miniatura de 32px e a palavra "Figurinha" | `Bolha.tsx` |
| **X.** "1 não lida" com a conversa aberta | Quando o agente respondia, o título virava "(1) Zaeon…" e o 1 aparecia na barra lateral por alguns segundos | A conversa aberta (aba visível e no fim) se registra; o aviso "chegou" dela não faz o selo perguntar ao servidor antes de o cursor ser gravado. O leitor de tela fala "1 não lida" (singular). | `lib/mensagens/useMensagensResumo.ts`, `Conversa.tsx`, `public/locales/pt/common.json` |

## Testes automáticos
- **Novo: `components/mensagens/Mensagens.986.test.tsx`** (10 testes)
  1. R: segurar abre o menu, e o `contextmenu` logo depois (duas vezes) não fecha.
  2. R: a setinha continua abrindo e fechando.
  3. Q: a bolha tem `select-none` só em tela de toque, e a seleção é limpa ao abrir.
  4. Y: a setinha é `sr-only` no celular, e não `hidden`.
  5. N: a citação de `:aura-adorei:` mostra "Figurinha", e não o código.
  6. V: o contador aparece a partir de 3.500, o Enviar trava acima de 4.000, o Enter mostra o aviso, o texto fica no campo e nada é enviado.
  7. W: falhou, aparece "Não enviada"; Tentar de novo dá certo e o aviso some.
  8. W: Tentar de novo manda com a mesma resposta; Descartar tira a mensagem.
  9. P: o selo a 16px do topo (com o espaço interno da lista) some ao parar. Com o limite antigo, esse teste falha.
  10. P: um selo no meio da tela não some.
- **Novo: `lib/canal/agent-turn.986.test.ts`** (7 testes)
  - U: `superadaPorMaisNova` na conversa só com o agente, depois de o agente já ter respondido, no grupo (com e sem menção, e de outra pessoa), e sem a mensagem.
  - U: o `executarTurno` da vez superada para antes de gerar.
  - X: o registro da conversa na tela, e uma conversa nova não é apagada quando a antiga sai.
- **Rodadas:**
  - Os 2 arquivos novos: 10/10 e 7/7.
  - tsc: sem erro.
  - **Área** (`components/mensagens`, `lib/mensagens`, `lib/canal`, `app/api/canal`, `app/api/mensagens`, `components/office`): 92 arquivos, 1.140 testes, todos passaram.
  - **Suíte completa (Windows):** 10.760 testes passaram; 35 arquivos falharam.
    - 28 são as falhas conhecidas do Windows, as mesmas de antes da mudança.
    - Os outros 7 foram lentidão: a suíte levou 12 minutos, o dobro do normal. Rodados um por um, passaram:
      - `VitrineEstudos.mercado`: 9/9
      - `mcp-real`: 1/1
      - `runChatTurn`: 19/19
      - `proNasPesadas`: 9/9
      - `orquestra/console`: 18/18
      - `orquestra/conversa`: 8/8
      - `hermesApp`: 3/3
    - `workerEnv.test.ts`: o arquivo não carregou na suíte; rodado sozinho, não tem teste para rodar. Nenhum deles mexe em Mensagens.

## Não coberto aqui
- **Sem prévia local:** o comportamento no celular de verdade (segurar, seleção do Android, leitor de tela) só dá para conferir em produção, **num Android de verdade**. O toque simulado não dispara o `contextmenu` do aparelho, e foi por isso que o R não apareceu nos testes da #983.
- **iPhone (Safari):** ninguém testou ainda.
- **A resposta dupla (U):** só aparece com o agente de verdade. Em produção: mandar uma figurinha e logo depois uma pergunta, e conferir que vem uma resposta só.

## Merge, deploy e teste em produção (18/12)
- Merge na upstream: #987, merge c1298899. O Deploy (VPS) terminou com sucesso às 08:30 UTC.
- Teste feito no notebook (1366×768), na conta de teste, na conversa com a Aura.

| Achado | Resultado |
|---|---|
| **V.** Limite | OK. Com 3.400 caracteres não aparece contador. Com 3.600 aparece "3.600/4.000". Com 4.117 aparece "4.117/4.000" em vermelho, o Enviar trava e o Enter mostra "Máximo de 4.000 caracteres. Divida em duas mensagens.". Os 4.117 caracteres ficam na caixa. |
| **Y.** Setinha | OK. A classe `[@media(hover:none)]:sr-only` está na página e a regra existe no CSS. |
| **U.** Resposta dupla | OK. Figurinha e logo depois "qual a capital da França?" → **uma** resposta só ("Paris é a capital da França."). Esperei mais 25 segundos e não veio outra. |
| **X.** "1 não lida" | OK. Com a conversa aberta e no fim, o título não mudou enquanto a Aura respondia (conferido a cada 150 ms por 45 s). Com a conversa rolada para cima, o "(1)" aparece (certo: a pessoa não está lendo) e some ao descer até o fim. |
| **N.** Citação de figurinha | OK. Miniatura de 32px e a palavra "Figurinha". |
| **P.** Selo do dia | **Ainda falha.** O código agora marca o selo como escondido (`data-escondido="1"`), mas ele continua na tela. A regra do Tailwind `data-[escondido=1]:opacity-0` vira o seletor `[data-escondido=1]`, que **não é CSS válido** (o valor começa com número e está sem aspas). O navegador descarta a regra inteira: na página não existe nenhuma regra com "escondido". O teste automático só confere o atributo e a classe, e por isso passou. **Achado P2**, ainda não corrigido. |
| **W.** Tentar de novo | Não deu para provocar uma falha de envio em produção. Coberto pelos testes automáticos. |
| **Q/R.** Segurar no celular | Falta testar num Android de verdade. |

- **Observação (fora deste PR):** ao responder a figurinha com "citando a figurinha", a Aura repetiu "Paris é a capital da França" com fontes, em vez de falar da figurinha. É qualidade da resposta do agente, e não resposta dupla: veio uma resposta só para essa mensagem.
