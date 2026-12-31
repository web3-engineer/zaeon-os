# Testes — #998: consertos e novidades das Mensagens

Card: web3-engineer/zaeon-os#998. Sucessor do #991 (`docs/TESTES_MENSAGENS_991.md`).

# PR 1: consertos (itens 1 a 8)

## O que mudou
| Item | Antes | Agora |
|---|---|---|
| 1. PDF | abrir, baixar e a prévia davam erro 500 | abre, baixa e mostra a 1ª página. Os PDFs já enviados voltam a abrir |
| 2. Mensagens antigas | só as últimas 60 | rolar para cima traz as de antes, até a primeira, sem a tela pular. A busca procura nas 5.000 mais recentes da conversa. Tocar numa resposta citada e o "Ir até ela" das Salvas também alcançam as antigas |
| 3. Encaminhar | do PDF ia só o nome; da enquete, só a pergunta | o PDF vai junto. A enquete não tem "Encaminhar" |
| 4. Editar | aparecia na enquete e no PDF | a enquete não tem. No PDF, só com legenda, e edita só ela |
| 5. 🔖 | tirar pela lista só valia ao reabrir a conversa | some na hora, e a lista também acompanha a conversa |
| 6. 🔖 discreto | cheio na mensagem; botão com borda e fundo na lista | só o contorno, 10px e mais apagado; o botão sem borda e sem fundo |
| 7. Fim da conversa | escondido ao anexar um PDF ou votar | quem está no fim continua no fim; quem lê mais acima não é mexido |
| 8. Scroll dos Estudos | dois scrolls, um dentro do outro, e a barra do sistema | quando a lista não cabe, ela abre inteira e só o Menu rola, com a barra fina da Zaeon |

## Causa do erro 500 (item 1)
`abrirAnexo` pegava o `Readable` de `await import("node:stream")`. Esse módulo exporta uma função, e o empacotador do Next só copia os itens de módulos que são objetos: `Readable` vinha vazio. Conferido com o webpack que vem no Next, com as duas formas:
- `import()` dentro da função: `Readable.toWeb` = `undefined`;
- `import` no alto do arquivo: `Readable.toWeb` = função.

O teste do #991 não viu porque trocava `abrirAnexo` inteiro por um de mentira. O teste novo usa o de verdade.

## Para revisar
- **Rotas novas** (só quem lê a conversa; respeitam "apagar para mim" e "apagar conversa"):
  - `GET /api/canal/[id]/antigas?antes=<cursor>[&ate=<mensagem>]`: 60 por página; com `ate`, até 600 por pedido;
  - `GET /api/canal/[id]/buscar?q=`: devolve só os ids, no máximo 500.
- **Encaminhar o PDF:** o arquivo não é copiado. O mesmo arquivo ganha a outra conversa em `metadata.canais` (GridFS). O servidor confere se quem encaminha lê a conversa de origem e se a mensagem não foi apagada.
- **Sem mudança no schema** e sem `db push`.
- **Item 8** vale também para a lista das conversas da Aura: é a mesma medida. A barra corrigida (`.custom-scrollbar`) aparece em outras listas do Laboratório.

## Testes automáticos
- `app/api/canal/[id]/rotas.998.test.ts`: páginas sem repetir nem pular, mensagens no mesmo milésimo, `ate`, quem não pode ler, busca sem acento, encaminhar com PDF, o que não se edita.
- `lib/mensagens/anexosServidor.998.test.ts`: o PDF pelo caminho de verdade, com só o Mongo de mentira.
- `components/mensagens/Mensagens.998.test.tsx`: rolar, busca, citação, encaminhar, editar, 🔖 e o fim da conversa.
- `lib/lab/useRamosDaBarra.test.tsx`: ajustado, porque sem espaço a lista agora abre inteira.

**Suíte completa (24/12, no Windows):** 11.046 testes passaram e 75 falharam, em 32 arquivos. Nenhum é das Mensagens, das rotas da conversa ou da barra do Menu.
- 29 já falhavam antes desta PR no Windows (quebra de linha, barra do caminho, permissão de arquivo, tempo).
- `lib/agent/anexos-cache` e `anexos-fila` vieram com o #995 e falham pelo mesmo tipo de motivo (permissão de arquivo e quebra de linha).
- `VitrineEstudos.mercado` falhou com a máquina cheia e passou sozinho (9 de 9).

**Medido no Edge, numa página solta com a mesma estrutura (não é o site):**
- as antigas entram em cima e a mensagem que estava no alto não sai do lugar (0px);
- a área encolhe 65px, ou a última mensagem cresce: o fim continua à vista (0px escondidos);
- lendo mais acima, a rolagem não muda;
- lista dos Estudos: antes rolavam a de dentro e a de fora; agora, só a de fora.

## Como testar depois do deploy
1. **PDF:** abrir um já enviado e um novo com acento no nome; baixar; ver a prévia. Repetir na outra conta e no Android.
2. **Antigas:** numa conversa com mais de 60 mensagens, rolar até a primeira. Buscar uma palavra antiga e usar as setas. Tocar numa resposta a uma mensagem antiga.
3. **Encaminhar:** um PDF para 2 conversas, e abrir nas duas. Na enquete, "Encaminhar" não aparece.
4. **Editar:** na enquete e no PDF sem legenda, não aparece. No PDF com legenda, muda só a legenda.
5. **🔖:** com a conversa aberta, tirar pela lista: some na hora. Ver o tamanho nos dois temas e a 375px.
6. **Fim:** no fim da conversa, anexar um PDF e votar numa enquete: a última mensagem fica à vista. Rolar para cima e anexar: nada se mexe.
7. **Menu:** janela baixa e celular deitado, com os Estudos abertos: um scroll só, sem setas.

## Resultado em produção (24/12, web3-engineer/zaeon-os#999, conta de teste)
Deploy em 14 min 32 s, de primeira.

| Item | Resultado |
|---|---|
| 1. PDF | ✅ o PDF que já estava enviado (o do erro 500) responde 200, na abertura e na prévia, com o acento no nome. A prévia aparece |
| 2. Antigas | ✅ conversa com 68 mensagens: abre com 60; rolar para cima traz as 8 em 1,1 s, sem pulo (0px). A busca, a resposta citada e o "Ir até ela" chegam numa mensagem fora das 60 |
| 3. Encaminhar | ✅ o PDF abre na conversa de destino; nenhum agente respondeu. A enquete não tem "Encaminhar" |
| 4. Editar | ✅ não aparece na enquete nem no PDF sem legenda; o servidor recusa editar enquete (400) |
| 5. 🔖 | ✅ some da mensagem em 0,1 s ao tirar pela lista |
| 6. 🔖 discreto | ✅ só o contorno, 10px, opacidade 0,7; botão da lista sem borda e sem fundo |
| 7. Fim da conversa | ✅ com a bandeja do PDF aberta, a lista encolheu 58px e o fim continuou à vista (0px). Ao votar na última enquete, ela continuou inteira na tela (7px de sobra) |
| 8. Menu | ✅ em 1366×768, só a lista de fora rola, com a barra de 8px sem setas |

**Achados**
- **A. Enquete no celular (vem do #991):** a 375px as opções passam 20px da borda do balão, a porcentagem fica para fora e a conversa ganha uma rolagem para o lado. Causa: `min-w-[min(260px,70vw)]` em `CartaoEnquete` é maior que o espaço dentro do balão.
- **B. Prévia do PDF no celular (vem do #991):** a imagem é cortada nas laterais (desenhada com 290px, aparece em 225px), então o começo das linhas some.
- **D. Fechar o PDF sai do aplicativo (Android de verdade, Zaeon instalado):** tocar no PDF abre as 2 páginas certo, mas o X do visualizador leva para a tela inicial do celular, e não de volta para a conversa. O cartão abre o arquivo com `target="_blank"`, ou seja, numa janela do navegador, fora da tela da Zaeon. Ao abrir a Zaeon de novo, ela começou na tela inicial (o chat da Aura), não na conversa. A seta ◀ do Android faz a mesma coisa: sai do aplicativo. Ou seja, com a Zaeon instalada não há como voltar do PDF para a conversa. Sugestão: abrir o PDF dentro da própria Zaeon, com fechar e baixar, e a seta ◀ fechando só o PDF.
- **E. Traço deitado no chat da Aura (Android):** acima do campo de mensagem aparece uma barra de rolagem para o lado, sinal de que algo na resposta é mais largo que a tela. Fora das Mensagens. Causa não confirmada; suspeita: o diagrama da resposta.
- **F. Prévia em branco num PDF grande (Android):** num PDF de 13,2 MB e 64 páginas, o quadro da prévia ainda estava em branco 6 minutos depois do envio. Repetido no notebook com a conta de teste: continuou "carregando" depois de 90 s, sem erro. Causa: a prévia baixa o arquivo inteiro (a rota não manda em pedaços, Range), e o site entregou só 1,2 MB em 94 s (cerca de 13 KB/s); nesse ritmo, os 13,8 milhões de bytes levam uns 17 minutos. No mesmo momento, a internet do notebook baixava de outro site a 860 KB/s. O limite não é do PDF: arquivos comuns do site também vieram devagar. Sugestão: em PDF grande, não carregar a prévia (só o cartão) e mostrar que está carregando nos outros; a velocidade do servidor é assunto para o Martinez.
- **G. O voto volta sozinho (Android de verdade, 26/12; vem do #991):** tocando de novo para tirar o voto, às vezes a opção aparece marcada outra vez. Cada toque muda a tela na hora e manda um pedido; a resposta de um pedido anterior chega depois e desenha por cima o voto antigo. Fica mais fácil de ver com o site lento.
  Confirmado em 26/12 com toques de 0,2 s de intervalo: no voto, a opção volta por um instante e depois acerta. **Na reação é pior:** 3 de 3 vezes a reação tirada voltou e ficou gravada no servidor. A rota da reação lê a lista, muda e grava tudo de volta, então dois pedidos juntos se atrapalham; pelo código, duas pessoas reagindo ao mesmo tempo também podem perder uma reação (não testado).
- **H. Menu sem a lista com o celular deitado (tela simulada, 740×340):** o Menu abre só com Layout, Foco e Cyberespaço; a lista de cima (Aura, Estudos, Marketplace, Perfil) fica com altura 0, então não dá para chegar nos Estudos por ali. Em telas mais largas (800×360 e 873×393) a lista rola, mas mostra só 1 ou 2 ícones (49 e 82px). Causa: o pé do Menu tem 153px fixos e fica com quase toda a altura. Não vem desta PR. **Confirmado no Android de verdade (26/12):** só aparece meia linha, a da Aura, cortada e apagada; Estudos, Marketplace e Perfil ficam escondidos.
- **C. Lentidão passageira:** por alguns minutos, por volta de 16:10, as rotas com login levaram de 3 a 10 s (uma chegou a 30 s), inclusive as que esta PR não mudou. Às 16:16 voltaram a 0,5–1,1 s. Causa não investigada.

## Falta e limites
- Android de verdade (24/12, Zaeon instalada), aprovados: o PDF abre com as 2 páginas; encaminhar leva o cartão e nenhum agente responde; ao anexar, a última mensagem continua à vista; editar a legenda muda só ela e o PDF fica ("editada"); o botão 🔖 da lista está discreto.
- Tela de celular simulada (26/12, 375px, conta de teste), aprovados: rolar para cima trouxe as 9 mais antigas sem pulo (0px) até a primeira; segurar o dedo abre o menu; Salvar põe o 🔖 de 10px perto da hora; tirar pela lista limpa os salvos.
- Não visto no Android de verdade: as mensagens antigas e o 🔖 dentro da conversa. Com duas contas: os votos da enquete chegam ao vivo na outra tela, sem recarregar (celular → notebook, e notebook → celular). O "@" em grupo silenciado (do #991) aparece na linha do grupo, com o sininho cortado e o número em cinza; a aba Mensagens também ganha o número ao mesmo tempo. A tela de celular abaixo é simulada.
- Não testado no site: a rolagem de várias páginas de antigas (a conversa tinha só 8 além das 60).
- PDF encaminhado para um **agente**: chega o cartão, mas o agente não lê o arquivo (ele lê o que é anexado direto na conversa dele).
- Do #991, vistos no Android de verdade (26/12, celular deitado): a conversa cabe com o campo de escrever inteiro; no Foco, somem a barra da Zaeon e as do Android, e a conversa ocupa a tela toda. O aviso "Para sair da tela cheia…" é do próprio Android e cobre o campo enquanto aparece.

---

# PR 2: novidades e os defeitos achados no celular (itens 9 a 19)

## O que mudou
| Item | O que faz |
|---|---|
| 9. Foto | clipe → Foto, colar ou arrastar; até 5 arquivos por mensagem (PDF e foto juntos), com legenda. Tocar abre grande, com zoom e baixar |
| 10. Arquivos da conversa | menu ⋮: PDFs, fotos e links, por mês, com quem mandou |
| 11. Fixar no topo | menu da mensagem; uma por conversa, para todo mundo; tocar na faixa vai até ela |
| 12. Informações do grupo | tocar no nome: quem está nele, trocar o nome, adicionar, sair. Trocar o nome e adicionar: só quem criou |
| 13. Quem leu | menu das minhas mensagens, no grupo: quem leu e quem ainda não |
| 14. PDF dentro da Zaeon (achado D) | abre por cima da conversa; o ✕, o ◀ do celular e o Esc fecham só ele |
| 15. Último toque vence (achado G) | voto e reação não voltam com toques rápidos, na tela e no servidor |
| 16. Prévia (achado F) | PDF acima de 3 MB: só o cartão. Os outros: sinal de carregando, e desiste depois de 20 s |
| 17. Prévia cortada (achado B) | desenhada na largura do cartão |
| 18. Enquete (achado A) | nunca mais larga que o balão |
| 19. Menu deitado (achado H) | Layout, Foco e Cyberespaço rolam junto com a lista |

## Para revisar
- **Schema:** `Canal` ganha `fixadaId` e `fixadaPor`, opcionais e sem índice. Sem `db push`.
- **Rotas novas**
  - `POST /api/canal/[id]/fixada`: quem pode escrever na conversa;
  - `GET /api/canal/[id]/arquivos`: quem lê a conversa; respeita "apagar para mim" e "apagar conversa";
  - `GET /api/canal/[id]/mensagem/[mid]/leituras`: só o autor da mensagem, só em grupo;
  - `GET` e `PATCH /api/mensagens/grupo/[id]`: ver, quem está no grupo; mudar, só quem criou, e só com contatos dela;
  - `POST /api/mensagens/grupo/[id]/sair`: se quem sai criou o grupo, ele passa para a primeira pessoa da lista.
- **Foto:** o tipo vem dos bytes (JPG, PNG, WebP, GIF), nunca do nome; SVG não entra. Até 10 MB no servidor. O navegador reduz para 1600px antes de enviar, o que também tira a localização da foto. O GIF vai como está.
- **Reação:** agora grava só a de quem tocou (`$pull`/`$addToSet`), num comando só, em vez de ler e regravar a lista toda. O corpo ganhou `ligar: true|false`; sem ele (aba antiga aberta), continua invertendo.
- **Quem leu não mostra a hora:** a Zaeon guarda só até onde cada pessoa leu, não quando leu cada mensagem.
- **Grupo da turma de um estudo:** a lista de pessoas segue o estudo, então ali não dá para adicionar nem sair.
- **Agentes:** foto não vai para conversa com agente; lá o clipe continua só com PDF.

## Testes automáticos da PR 2
- `lib/mensagens/pr2-998.test.ts`: último toque, tipo da foto pelos bytes, arquivos por mês, textos.
- `app/api/canal/[id]/rotas.998pr2.test.ts`: as rotas novas e quem pode usar cada uma.
- `components/mensagens/Mensagens.998pr2.test.tsx`: as telas, com respostas do servidor atrasadas de propósito.
- 10 testes antigos foram atualizados, porque fixavam o que mudou: clipe só com PDF, foto recusada, corpo da reação.

**Suíte completa (26/12, no Windows):** 11.381 testes passaram e 82 falharam, em 38 arquivos, nenhum mudado por esta PR. Os 38 arquivos foram rodados de novo aqui e numa cópia limpa da `main` (`ad8025e2`): 79 falhas aqui, 80 na `main`, e nenhuma que só aconteça aqui. As outras 3 só apareceram com a máquina cheia. `tsc`: 0 erros. `eslint`: 0 erros.

**Visto no Edge, numa página solta com os componentes de verdade e dados inventados (não é o site):** 44 telas, em 1366×768 e 375×740, nos dois temas. Nenhuma rolagem para o lado; enquete e cartões dentro do balão; o PDF abre com as páginas desenhadas.

**Item 19, medido no site a 740×340:** com a mudança aplicada só na tela aberta, a lista do Menu passa de 0 para 174px, e o último botão aparece rolando.

## Como testar a PR 2 depois do deploy
1. **Foto:** pelo clipe, colando e arrastando; com e sem legenda; duas juntas. Tocar, dar zoom e fechar. Ver na outra conta.
2. **PDF no Android:** abrir e fechar pelo ✕ e pelo ◀. A conversa continua no lugar.
3. **Toques rápidos:** reagir e tirar, votar e tirar, várias vezes. Recarregar: fica o último.
4. **Fixar:** numa conta, ver na outra sem recarregar; tocar na faixa; desafixar; apagar a mensagem fixada.
5. **Arquivos:** as três abas, e abrir um de cada.
6. **Grupo:** trocar o nome, adicionar e sair; com a conta que não criou, os botões de mudar não aparecem.
7. **Quem leu:** antes e depois de a outra conta abrir a conversa.
8. **Celular a 375px:** a prévia do PDF e a enquete. Deitado: o Menu com a lista.

## Resultado da PR 2 em produção (26/12, web3-engineer/zaeon-os#1025, conta de teste)
Deploy terminou às 14:59, de primeira. No navegador, a 1366×768, e com a tela do celular simulada.

| Item | Resultado |
|---|---|
| 9. Foto | ✅ uma foto de 3000×2000 chegou com 1600×1067, em JPG, pronta em 1,3 s; duas coladas juntas foram numa mensagem; a legenda foi junto; abre grande |
| 10. Arquivos | ✅ PDFs, fotos e links com quem mandou; fechar o PDF volta para os arquivos |
| 11. Fixar | ✅ fixa, troca, desafixa; tocar na faixa vai até a mensagem; apagar a mensagem tira a faixa |
| 12. Grupo | ✅ pessoas e nome novo, que muda na lista na hora; quem não criou recebe 403; conversa a dois, 404 |
| 13. Quem leu | ✅ mostra quem ainda não leu e, depois que ela abriu a conversa, "Lida por 1" |
| 14. PDF | ✅ abre por cima da conversa; o ✕ e o voltar fecham só ele. No Android de verdade, o ✕ e a seta ◀ também |
| 15. Toques rápidos | ✅ 5 de 5 no voto e 5 de 5 na reação: nada voltou, na tela nem no servidor (antes, a reação voltava 3 de 3) |
| 16. Prévia | ✅ PDF de 4 MB: só o cartão. O pequeno mostrou a 1ª página |
| 17. Prévia no celular | ✅ a 375px, a página inteira em 225px, sem corte |
| 18. Enquete | ✅ a 375px, nada passa do balão e não há rolagem para o lado |
| 19. Menu deitado | ✅ a 740×340, a lista tem 174px (antes, 0) e o último botão aparece rolando |

## Falta e limites da PR 2
- ✅ No Android de verdade (26/12): o PDF abriu dentro da Zaeon, com as páginas desenhadas, e tanto o ✕ quanto a seta ◀ voltaram para a conversa. A prévia apareceu inteira.
- ✅ No Android de verdade (26/12): votar e tirar o voto várias vezes, bem rápido, ficou normal; o voto não voltou sozinho.
- ✅ No Android de verdade (26/12, deitado): a lista do Menu aparece e rola até o Cyberespaço.
- ✅ No Android de verdade (26/12): foto da galeria enviada pelo clipe; apareceu inteira na conversa e abriu grande, também com o celular deitado.
- Falta no Android de verdade: foto tirada na hora com a câmera (ver se chega em pé).
- ✅ Com duas contas (26/12): a foto e o voto do celular chegaram na outra conta, a mensagem fixada apareceu para as duas, e "Quem leu" passou a mostrar "Lida por 1".
- ✅ Com duas contas (26/12): a faixa fixada mudou sozinha no Android, com a conversa aberta; sair do grupo voltou para a lista, com o aviso, e o grupo sumiu dela (no servidor, ficou 1 pessoa).
- Adicionar uma pessoa (26/12): funcionou para quem criou o grupo, que voltou a ter 2 pessoas. ✅ No Android (28/12), o grupo reapareceu para quem foi adicionado, com as mensagens antigas e os avisos "saiu do grupo" e "entrou no grupo".
- A lentidão para baixar arquivos (achado F) continua: a PR só evita a prévia pesada e mostra o carregando.
- **Achado (pequeno, visto no Android de verdade):** com o PDF aberto e sem zoom, aparece uma barra de rolagem deitada embaixo. Causa provável: em `components/mensagens/VerAnexo.tsx`, a largura da tela é arredondada para cima, e a página fica com uma fração de pixel a mais. Não atrapalha a leitura. Sugestão: arredondar para baixo.
- **Achado (visto no Android de verdade):** votar e tirar o voto bem rápido na enquete manda um ❤️ sem querer. Dois toques em menos de 0,3 s em qualquer lugar do balão contam como o atalho do coração (`components/mensagens/Bolha.tsx`), até em cima dos botões da enquete. Vem do #988. Sugestão: o atalho não valer em cima de botões e links.
- **Melhoria (ideia do teste no Android):** no celular, o Menu abre com a lista de Estudos aberta em qualquer tela fora da Aura e da Pesquisa, até nas Mensagens. É a regra do #938 (`lib/lab/ramosDaBarra.ts`), não um erro, mas confunde e empurra Marketplace, Perfil e Foco para baixo. Sugestão: a lista só abrir sozinha nos Estudos; nas outras telas, abrir com um toque numa setinha.
- **A confirmar (foto):** em Chrome no Android 14 ou mais novo, há relatos de que o campo de foto só com `image/*` abre a galeria sem oferecer a câmera. É o que a Zaeon usa em `components/mensagens/Conversa.tsx`.

## Fotos: teste por outra IA (26/12, tela simulada) e conferência no código
- **Defeito confirmado: o zoom da foto empurra a imagem para fora da tela.** Em `components/mensagens/VerAnexo.tsx`, a área cresce, mas a rolagem fica no canto de cima, à esquerda. No PDF isso já é tratado; na foto, não. No notebook, no zoom máximo, a tela fica quase vazia.
- **Confirmados:** responder e encaminhar não mostram a miniatura; a foto em pé aparece com o topo e o pé cortados no balão; a resposta apagada continua com a citação; na bandeja não dá para ver grande nem mudar a ordem.
- **Não confirmado: Ctrl+V não anexar a foto.** O código trata a colagem no campo, e colar funcionou no teste da PR 2. O relato usou um evento simulado. Falta um Ctrl+V de verdade.
- **PNG com fundo transparente:** pelo código, o fundo vira branco. Falta ver na tela.
- **A confirmar, fora das fotos:** no grupo de teste, a Aura respondeu sem ser chamada, com "Deu um problema aqui. Tenta de novo em instantes.", nas 2 mensagens com texto. Causa não investigada.
- **Não testado:** 5 fotos juntas, foto muito comprida, arquivo acima de 10 MB e internet caindo no envio.

## "Online" sem a pessoa estar (relato do Martinez, 28/12): confirmado
- **Defeito, reproduzido num teste temporário:** com as Mensagens abertas numa aba escondida, chegar uma mensagem recarrega a lista (`EV_CHEGOU_JANELA` → `carregar`, em `components/mensagens/Mensagens.tsx`). Esse pedido vai sem `fundo=1`, e a rota `/api/mensagens` marca a pessoa como vista agora. Ela aparece "online" por até 3 minutos, e o "visto" também fica errado. Sem mensagem chegando, a aba escondida não marca nada.
- **Pela regra atual (#963):** "online" quer dizer visto há menos de 3 minutos. Quem fecha a Zaeon continua "online" até esse tempo passar. Quem deixa a tela aberta e sai de perto também continua.
- **Sugestão:** a aba escondida nunca conta como "online"; avisar ao fechar ou esconder; sem mexer no mouse, no teclado ou na tela por alguns minutos, deixa de contar.
- Não dá para provar que foi exatamente isso no caso que ele viu.

## Ideia (28/12): remover uma pessoa do grupo
- Nas Mensagens, hoje dá para adicionar e sair, mas não há como remover alguém. A linha é sempre "Fulana saiu do grupo".
- No escritório existe "Remover", e a linha é "Fulana não está mais no escritório". Quem foi removido só vê o aviso "Você não está mais em…" se estiver com a conversa aberta nas Mensagens.
- Sugestão: só quem criou o grupo remove; no grupo, "Ana removeu Leo"; para quem saiu à força, um aviso claro, mesmo com a conversa fechada.

## Câmera no Android (28/12): confirmado que não aparece
- 📎 → "Foto" abre direto a galeria (Google Fotos), sem opção de câmera à vista. Para mandar uma foto na hora, é preciso sair da Zaeon, tirar a foto e voltar. A solução já está prevista na PR 2 do card das fotos (câmera separada da galeria).
- ✅ Foto feita com a câmera do celular e escolhida na galeria: chegou em pé, com os números do calendário legíveis.
- **Achado:** depois de enviar, a foto aparece aos pedaços, de cima para baixo (o quadro fica vazio até completar). Causa: ao enviar, `Conversa.tsx` joga fora a cópia que já está no aparelho (`soltarPrevia`), e o balão baixa a mesma foto de volta do servidor (`FotosDaBolha`, `urlDoAnexo`). Quem envia espera subir e depois baixar.
- **Sugestão:** quem envia continua vendo a cópia do aparelho; quem recebe vê uma versão pequena e desfocada até a foto completar.
