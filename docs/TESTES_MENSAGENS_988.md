# Testes — #988: selo do dia, acabamentos, destacar a mensagem, gestos no celular e encaminhar

Card: **Mensagens: selo do dia, acabamentos, destacar a mensagem, gestos no celular e encaminhar** (#988).
Uma PR só para o card inteiro. Ela também traz **18 docs de testes antigos** que estavam prontos e não tinham sido commitados (lista no fim).

## O que mudou

### P2 — o selo do dia que nunca sumia
| Antes | Agora | Onde |
|---|---|---|
| A classe era `data-[escondido=1]:opacity-0`. O Tailwind gera `[data-escondido=1]`, que **não é um seletor válido** (valor que começa com número precisa de aspas). O navegador joga a regra fora, então o selo nunca apagava, mesmo com o código marcando certo. Achado em produção na #986: nenhuma regra com "escondido" nas folhas de estilo. | O valor virou palavra: `data-[escondido=sim]`. Um teste varre `components/mensagens` e `lib/mensagens` e falha se voltar a aparecer `data-[x=<número>]`. | `Conversa.tsx`, `lib/mensagens/mensagens988.test.ts` |

> Fora das Mensagens, o mesmo defeito existe em `components/cyber/ControlesVoo.tsx` (`group-data-[aceso=1]`). Não mexi: é outra área.

### Acabamentos
| Item | Antes | Agora | Onde |
|---|---|---|---|
| Barra de baixo no celular | Ficava por cima da conversa aberta, roubando espaço do campo | Some enquanto uma conversa está aberta no celular e volta ao sair dela | `lib/mensagens/abrirConversa.ts`, `Mensagens.tsx`, `app/research-lab/page.tsx` |
| Campo que cresce | 44px fixos; texto longo rolava dentro de uma linha e, com o celular deitado, a 2ª linha aparecia cortada | Cresce com o texto até ~6 linhas (160px) e depois rola | `Conversa.tsx` |
| Busca da lista sem resultado | Lista vazia, sem explicação | "Nenhuma conversa encontrada para “…”" com o botão "Limpar a busca"; um **X** dentro do campo; **Esc** limpa | `ListaConversas.tsx` |
| Só emoji | 😂 pequeno dentro do balão | De 1 a 3 emojis sozinhos aparecem grandes e sem balão (como as figurinhas). Tom de pele, bandeira e família contam como um. | `lib/mensagens/soEmoji.ts`, `Bolha.tsx` |
| Busca dentro da conversa | Escondia as outras mensagens (perdia-se o contexto) | Todas continuam à vista. "2 de 5", setas ↑/↓ (e Enter / Shift+Enter) pulam entre os achados; o achado em foco ganha a borda e a palavra fica **marcada em amarelo** (CSS Custom Highlight; nos navegadores sem isso, fica só a borda) | `Conversa.tsx`, `app/globals.css` |
| "Agentes com conversa" | Na ordem da fileira | Da conversa mais recente para a mais antiga | `lib/mensagens/lista.ts` |
| Prévia na lista | Mostrava `**Resumo:**` com os asteriscos | Sem marcas de Markdown (negrito, itálico, código, títulos, citações, links) | `lib/mensagens/emojisAgentes.ts` (`semMarkdown`) |
| Enviar desligado (tema claro) | Azul a 40%: quase some no fundo claro | Cinza com texto escuro (contraste); no escuro continua como era | `Conversa.tsx` |
| Fundo da "Nova conversa" | Escurecia só a área das Mensagens (barra lateral e topo ficavam claros) | Cobre a tela toda (fica no `body`, `fixed inset-0`) | `NovaConversa.tsx` |
| "ver todos" | Alvo de toque com ~24px de altura | 44px | `ListaConversas.tsx` |
| Acessibilidade | O leitor de tela lia "Aura Aura" (a foto e o nome); dois `<main>` na página; campos sem `id`/`name` (aviso do Chrome) | A foto ao lado do nome escrito fica decorativa; a área da conversa é uma `section` "Conversa"; campo, buscas e o nome do grupo têm `id` e `name` | `AgentAvatar.tsx` (`decorativa`), `Mensagens.tsx`, `Conversa.tsx`, `ListaConversas.tsx`, `NovaConversa.tsx` |
| Erro no console ao trocar de conversa | "WebSocket is already in CLOSING or CLOSED state": cada conversa criava a sua conexão do Pusher e desligava a anterior ainda conectando | **Uma conexão só** para as Mensagens; trocar de conversa só troca o canal (cada canal sai quando ninguém mais usa) | `lib/mensagens/pusherCompartilhado.ts`, `Conversa.tsx`, `lib/mensagens/useMensagensResumo.ts` |

### Ideias 1 a 9
| # | O quê | Como ficou | Onde |
|---|---|---|---|
| 1 | Mostrar qual mensagem está selecionada | Com o menu aberto, as outras mensagens apagam (30%) e a escolhida ganha uma borda ciano | `Bolha.tsx`, `Conversa.tsx` |
| 2 | Vibrar ao segurar | Vibração curtinha (12 ms) quando o menu abre. **Só no Android**: o iPhone não deixa sites vibrarem (lá abre o menu igual, sem vibrar). | `Bolha.tsx` (`vibrar`) |
| 3 | Arrastar para a direita responde | A bolha anda junto com o dedo (até 76px), a setinha de responder aparece; passou de 56px vibra e, ao soltar, abre o "Respondendo a…". Arrastar para cima/baixo continua rolando a conversa. | `Bolha.tsx` |
| 4 | Dois toques = ❤️ | Dois toques rápidos (menos de 300 ms) reagem com ❤️; se já tem o meu ❤️, não tira | `Bolha.tsx`, `Conversa.tsx` |
| 5 | Aviso "Sem conexão" | Quando a internet ou a conexão ao vivo cai: "Sem conexão. Tentando de novo…" no alto da conversa. Voltou, some e busca o que chegou nesse meio-tempo. | `Conversa.tsx`, `lib/mensagens/pusherCompartilhado.ts` (`aoMudarConexao`) |
| 6 | ↑ edita a última | No computador, com o campo vazio, a seta ↑ abre a edição da minha última mensagem (se ainda dá para editar) | `Conversa.tsx` (`editarAUltima`) |
| 7 | Agrupar mensagens seguidas | Mensagens seguidas da mesma pessoa (até 5 min entre elas) viram um bloco: menos espaço entre elas e os cantos que se encostam ficam colados; só a primeira guarda o "rabinho". **Já existia em parte** (o nome e a foto só na primeira); agora os cantos e a pausa de 5 min completam. | `lib/mensagens/sequencia.ts`, `Bolha.tsx`, `Conversa.tsx` |
| 8 | Prévia de link | Mensagem de pessoa com link ganha um cartão (imagem, site, título e descrição) que abre em outra aba. Quem visita o site é o **servidor**, nunca o aparelho de quem lê. | `lib/mensagens/previaLink.ts`, `lib/mensagens/previaLink.server.ts`, `app/api/mensagens/previa-link/route.ts`, `PreviaLink.tsx` |
| 9 | Encaminhar | Item "Encaminhar" no menu → janela "Encaminhar para…" com busca e as conversas que já existem (sem a de agora) → manda o mesmo texto e avisa "Encaminhada para Fulana". Sem mudança no banco e sem o selo "encaminhada". | `Encaminhar.tsx`, `Conversa.tsx` |

**Proteção da prévia de link (ideia 8):**
- Só quem está logado, com a flag `MENSAGENS` ligada.
- Só endereço público (`http`/`https`): `localhost`, `127.0.0.1`, IPs internos e o endereço de metadados da nuvem são recusados antes de qualquer busca.
- A busca resolve o nome, confere o IP e conecta **no IP conferido** (o `buscarSeguro` que o Scholar já usa). Segue no máximo 3 redirecionamentos, conferindo cada um.
- Limites: 5 s por salto, 300 KB de página, 2 MB de imagem.
- Imagem: só PNG, JPEG, GIF, WebP e AVIF (SVG fica de fora porque pode ter script). Vai com `nosniff` e `Content-Security-Policy: default-src 'none'`.
- O resultado fica guardado por 6 h (no máximo 500 links).
- As respostas dos agentes não ganham cartão (trazem várias fontes, e aí o cartão seria barulho).

**Fora do card (de propósito):** as sugestões de agente e a lista do @.
- As sugestões para a conversa vazia com agente **já existem** (`lib/mensagens/conversaVazia.ts`).

## Testes automáticos

**Novo: `components/mensagens/Mensagens.988.test.tsx`** (21 testes). Os toques são simulados (jsdom): provam a lógica, não o aparelho.
1. Ideia 1: com o menu aberto, as outras esmaecem e a escolhida tem a borda; fechou, volta.
2. Ideia 2: segurar vibra (12 ms) e abre o menu.
3. Ideia 2: sem vibração (iPhone), o menu abre igual.
4. Ideia 3: arrastar além de 56px responde, e a bolha volta para o lugar.
5. Ideia 3: arrasto curto não responde, arrastar para baixo não mexe na bolha, e nada disso abre o menu.
6. Ideia 4: um toque não manda nada; dois toques mandam ❤️.
7. Ideia 5: `offline` mostra o aviso; `online` tira.
8. Ideia 6: campo vazio + ↑ abre a edição da minha última.
9. Ideia 6: com texto no campo, ↑ não edita.
10. Ideia 7: os cantos do bloco (a 1ª com o rabinho, a 2ª colada).
11. Ideia 8: o cartão do link com site, título e descrição, abrindo em outra aba com `noopener`.
12. Ideia 9: encaminhar para a Ana manda o mesmo texto para a conversa dela, avisa e fecha; a conversa de agora não aparece.
13. Ideia 9: a busca da janela diz quando não acha; Esc fecha.
14. Só emoji: grande, sem balão.
15. Busca na conversa: "2 de 2" → "1 de 2" pelas setas, pelo Enter e pelo Shift+Enter, sem esconder as outras; "Nada encontrado".
16. Campo que cresce: até 160px e depois rola.
17. Enviar desligado com contraste; campo e busca com `id` e `name`.
18. Um `<main>` só: a conversa é a região "Conversa".
19. Busca da lista sem resultado: a mensagem, o X e o Esc.
20. O fundo da "Nova conversa" fica no `body`, fixo e cobrindo tudo.
21. As funções da busca ("2 de 5" e a marcação sem acento).

**Novo: `lib/mensagens/mensagens988.test.ts`** (15 testes)
- Só emoji: de 1 a 3, tom de pele, bandeira e família; com texto, número ou mais de 3, não.
- Blocos: mesma pessoa e pouco tempo continuam; outra pessoa, aviso do sistema ou pausa de 5 min começam outro; as classes dos cantos estão escritas por inteiro (o Tailwind só gera o que acha escrito).
- Prévia: o primeiro link público (interno não conta); `og:title`, site, descrição e imagem absoluta; o `<title>` quando falta o `og:title`; imagem `javascript:` recusada; sem título, sem prévia.
- O servidor **não busca** `127.0.0.1`, `169.254.169.254` (metadados da nuvem) nem `10.0.0.1`.
- Pusher: duas assinaturas usam uma conexão só; o canal só sai quando ninguém mais usa; a conexão nunca é desligada; o aviso de caiu/voltou (o "connecting" do começo não conta); sem as chaves, nada quebra.
- A ordem dos "Agentes com conversa" e a prévia sem Markdown (sem estragar `snake_case` nem `2 * 3`).
- A varredura do P2: nenhum `data-[x=<número>]` nas Mensagens.

**Novo: `app/api/mensagens/previa-link/route.test.ts`** (5 testes)
- Sem login: 401, sem buscar nada.
- Flag desligada: 404.
- Endereço público: devolve a prévia.
- `127.0.0.1`, `localhost`, `file:`, `javascript:`, endereço longo demais ou vazio: 400, sem buscar.
- Imagem: o tipo certo, `nosniff` e CSP fechada; sem imagem, 404; endereço interno, 400.

**Atualizados**
- `Mensagens.983pr2.test.tsx` e `Mensagens.986.test.tsx`: o selo agora é `data-escondido="sim"`.
- `Mensagens.963pr2.test.tsx`: a busca na conversa não esconde mais as outras e diz "1 de 1".

**Rodadas**
- Os 3 arquivos novos: 21/21, 15/15 e 5/5.
- Área (`components/mensagens` e `lib/mensagens`): todos passaram.
- `tsc`: sem erro. `eslint` nas pastas mexidas: só um aviso antigo (`<img>` no `AvatarPessoa`).
- **Suíte completa (Windows):** 10.850 testes passaram; 31 arquivos falharam.
  - 28 são as falhas conhecidas do Windows, as mesmas de antes da mudança.
  - Os outros 3 foram lentidão (a suíte levou 11 minutos). Rodados sozinhos, passaram: `VitrineEstudos.mercado`, `runChatTurn` e `orquestra/console` (46/46).

## Teste manual em produção (depois do deploy)

Em https://zaeon.com.br/research-lab?tab=mensagens, com a conta de teste.

**No notebook (1366×768, tema claro e escuro):**
- [ ] O selo do dia some quando para de rolar (o P2).
- [ ] Buscar na conversa: "1 de N", setas, a palavra amarela.
- [ ] Campo vazio + ↑ edita a minha última.
- [ ] Mensagem só com 😂 aparece grande.
- [ ] Mandar um link (ex.: um artigo da Wikipédia) mostra o cartão.
- [ ] Encaminhar uma mensagem para outra conversa.
- [ ] Buscar "zzz" na lista: a mensagem e o X.
- [ ] Desligar o Wi-Fi: aparece "Sem conexão"; religar: some.
- [ ] Trocar de conversa várias vezes: nenhum erro de WebSocket no console.
- [ ] "Nova conversa": o fundo escuro cobre a tela toda.

**No celular de verdade (Android e, se der, iPhone):**
- [ ] Abrir uma conversa: a barra de baixo some; voltar: ela volta.
- [ ] Segurar uma mensagem: vibra (Android), o menu abre, as outras apagam.
- [ ] Arrastar uma mensagem para a direita: aparece a setinha e abre o "Respondendo a…".
- [ ] Rolar a conversa para cima e para baixo: não responde nada sem querer.
- [ ] Dois toques numa mensagem: ❤️.
- [ ] Escrever um texto longo: o campo cresce; com o celular deitado, nada cortado.

## Docs antigos que entram nesta PR
Estavam prontos, mas não tinham sido commitados. Em três deles, o nome da conta de teste foi trocado por "conta de teste".
- `TESTES_APP_927`
- `TESTES_FORUM_BOARD_926`
- `TESTES_MENSAGENS_963_PR2`
- `TESTES_MENSAGENS_968_PR1`
- `TESTES_MENSAGENS_968_PR2`
- `TESTES_MENSAGENS_972`
- `TESTES_MENSAGENS_978`
- `TESTES_MENSAGENS_978_PR2`
- `TESTES_MENSAGENS_EMOJIS_981`
- `TESTES_MENSAGENS_986` (com o teste em produção)
- `TESTES_PERFIL_914_AJUSTES`
- `TESTES_PERFIL_917`
- `TESTES_SALA_947`
- `TESTES_SALA_ACABAMENTO_936`
- `TESTES_SALA_BARRA_938`
- `TESTES_SALA_ESTUDOS_919`
- `TESTES_SALA_ESTUDOS_930`
- `TESTES_SIDEBAR_ESTUDOS_934`
