# Testes: Mensagens, fotos melhores e "online" certo (#1026, PR 1)

Itens 1 a 12 do card. Os itens 13 a 19 (câmera, prévia grande, girar, cortar, ordem, remover pessoa do grupo e PDF lento) são da PR 2, no fim deste documento.

## O que mudou

| Item | Antes | Agora |
|---|---|---|
| 1. Zoom | empurrava a foto para fora da tela | a foto fica no centro e dá para chegar a todas as bordas |
| 2. Foto em pé na conversa | cortava o alto e o pé | aparece inteira; só a muito comprida é cortada, mostrando o começo |
| 3. Responder e encaminhar | só "📷 Foto" | miniatura, "📷 Foto" e a legenda |
| 4. Resposta apagada | mostrava o trecho em cima | só "Mensagem apagada" |
| 5. ❤️ sem querer | tocar rápido na enquete mandava ❤️ | o toque duplo não vale em botão nem link |
| 6. Menu do celular | a lista de estudos abria em toda tela | abre sozinha só em Estudos; nas outras, pela setinha |
| 7. PDF no Android | barra deitada mesmo sem zoom | a barra só aparece com zoom |
| 8. Foto aos pedaços | quem enviou via a foto baixar de volta | quem envia vê a cópia do aparelho; quem recebe vê a foto desfocada até completar |
| 9. "Online" | aba escondida contava quando chegava mensagem | escondida, fechada ou 5 minutos parada não conta |
| 10. Zoom | só + e − | dois dedos, dois toques, Ctrl + roda do mouse, + e − |
| 11. Próxima foto | fechar e abrir outra | arrastar para o lado, setas na tela e no teclado |
| 12. Foto aberta | só "Foto" | quem mandou, a hora, "1 de 3" e a legenda |

**Sobre o "online" (item 9):** ao fechar ou esconder a Zaeon, a pessoa deixa de aparecer online em cerca de 1 minuto, e não na
hora. Esse tempo existe para ela não piscar "offline" quando está com outra aba ou outro aparelho em uso.

**Banco:** entra um campo opcional, `User.saiuEm`. Não precisa de `db push`. Fotos antigas não têm a versão desfocada: mostram o
fundo com o carregando.

## Testes automáticos

- `lib/mensagens/fotos.1026.test.ts`: contas do zoom, troca de foto, miniatura, foto desfocada, cópia do aparelho e "online".
- `lib/mensagens/estouAqui.1026.test.ts`: aba escondida, 5 minutos parada, aviso de saída uma vez só, volta na hora.
- `app/api/mensagens/saiu/route.test.ts`: a rota que recebe o aviso de saída.
- `components/mensagens/Mensagens.1026.test.tsx`: foto aberta, foto na conversa, resposta, apagada, ❤️ e encaminhar.
- `lib/lab/ramosDaBarra.test.ts`: a setinha dos estudos (item 6).

**Suíte completa (28/12, no Windows):** 11.427 testes passaram e 74 falharam, em 32 arquivos, nenhum mudado por esta PR. Os 32
arquivos foram rodados de novo aqui e numa cópia limpa da `main` (`edf7ca52`): as mesmas 73 falhas nos dois lugares, e nenhuma
que só aconteça aqui. A outra (`VitrineEstudos.mercado`) passou ao rodar de novo.

## Visto no navegador, com as peças isoladas

Foto aberta e balões num Edge sem janela, com fotos de mentira (em pé, deitada e muito comprida). Não foi o site rodando nem um
celular de verdade.

- [x] Balões em 375 px, claro e escuro: a foto em pé inteira, a comprida mostrando o começo, a miniatura e a apagada
- [x] Foto aberta em 1366×768, em 375×812 e com o celular deitado (812×375)
- [x] Zoom de 2x pelo botão: o centro da foto não saiu do lugar
- [x] Pinça e arrastar para a próxima, com toques simulados

## Resultado em produção (28/12, web3-engineer/zaeon-os#1027, conta de teste)

O primeiro deploy passou do limite de 25 minutos e foi cortado; o segundo subiu em 8 minutos. Testado no navegador do computador,
em 1366×768 e com a tela do celular simulada (375×812 e 812×375), com fotos de mentira. **Não é um celular de verdade.**

| Item | Resultado |
|---|---|
| 1 e 10. Zoom | ✅ clique duplo, roda com Ctrl (evento simulado), + e − do teclado; arrastando, a foto parou nas bordas; virar a tela com zoom manteve a foto no lugar |
| 2. Foto em pé | ✅ inteira na conversa, com os quatro cantos, em 1366 e em 375 px |
| 3. Responder e encaminhar | ✅ miniatura e legenda na barra, na resposta e na janela de encaminhar (o envio do encaminhar não foi feito) |
| 5. ❤️ sem querer | ✅ 17 toques rápidos simulados no voto, nenhum ❤️; dois toques no texto continuam mandando |
| 6. Menu | ✅ nas Mensagens a lista vem fechada, abre e fecha na setinha; em Estudos abre sozinha |
| 7. PDF | ✅ sem zoom, sem barra deitada; com zoom, com a barra |
| 8. Foto aos pedaços | ✅ quem envia não baixou a foto de volta; depois de recarregar, a foto apareceu desfocada até completar |
| 9. "Online" | ✅ só no navegador, com a aba escondida simulada: avisou a saída (204) e, ao chegar mensagem, a pergunta foi com `fundo=1`; ao voltar, contou de novo. Falta ver pela outra conta |
| 11. Próxima foto | ✅ setas do teclado e da tela |
| 12. Foto aberta | ✅ quem mandou, a hora, "1 de 3" e a legenda |
| Envio | ✅ 5 fotos juntas; uma PNG de 17 MB virou JPG de 1,1 MB; fundo transparente virou branco; queda simulada mostrou "Sem conexão", e tentar de novo funcionou |

- O voto rápido leva uns 3 a 7 segundos para o servidor alcançar a tela. Nas 4 repetições, a tela ficou certa e o voto não voltou.

## Falta testar

No celular Android:

- [x] Zoom com os dedos, chegando aos quatro cantos (28/12)
- [x] Arrastar para outra foto: foi da "EM PE" para a "N4", com "5 de 5" (28/12)
- [x] Girar o celular com a foto aberta: sem zoom ficou no centro; com zoom, o zoom continuou (28/12)
- [x] Enviar uma foto: apareceu inteira na hora (28/12)
- [x] Votar e tirar o voto: não mandou ❤️ (28/12)
- [x] PDF sem zoom: sem a barra deitada, em pé e com o celular deitado (28/12)

Com duas contas:

- [x] Fechar a Zaeon: a bolinha verde apareceu no Android e, depois de sair às 17:26:35, já tinha sumido no print das 17:28 (28/12)
- [ ] 5 minutos parada com a aba aberta: sai; mexeu, volta
- [ ] Celular e notebook abertos, fechar um: continua online

Em qualquer aparelho:

- [ ] Apagar uma resposta para todos: fica só "Mensagem apagada" (item 4)

## Achado (28/12, no Android): PDF de 4 MB demora para abrir

- É a lentidão já anotada como achado F no #991 e no #998, e não algo desta PR.
- Medido no computador, no mesmo arquivo (4,2 MB, 64 páginas): 17,7 s na primeira vez, com 13,8 s até começar a chegar; depois,
  5,9 s e 5,3 s. Um PDF de 1 KB levou 0,8 s.
- No código, cada abertura busca o arquivo inteiro no banco (`abrirAnexo`, em `lib/mensagens/anexosServidor.ts`), sem cópia no
  servidor nem entrega por partes. É a causa provável, mas não foi medido onde o tempo é gasto.
- Sugestão: guardar uma cópia no servidor e entregar o PDF por partes, para a primeira página aparecer antes do resto.

## Em investigação (28/12): a conta de teste ficou online sem ninguém usar

- Às 17:26:35 a conta de teste saiu da Zaeon no navegador do teste, e a bolinha sumiu. Às 17:29 chegou um "Oi" no grupo e, às
  17:30, a bolinha tinha voltado, com esse navegador ainda fora da Zaeon.
- Causa provável: a conta está aberta em outra aba ou navegador, com a versão de antes da PR 1. Nela, a chegada de uma mensagem
  recarregava a lista (`GET /api/mensagens`) sem o `fundo=1`, e isso contava como "estou aqui" mesmo com a aba escondida.
- Falta confirmar: achar essa aba, fechar ou recarregar, e repetir o "Oi". Se a bolinha voltar de novo, a causa é outra.

# PR 2 — antes de enviar, grupo e PDF (itens 13 a 19)

## O que mudou

| Item | Como ficou | Onde |
|---|---|---|
| 13. Câmera e Galeria | No celular o clipe mostra as duas, separadas. No computador continua "Foto" | `components/mensagens/Conversa.tsx` |
| 14. Foto grande | Escolheu, a foto abre grande por cima da conversa; a legenda é o campo de sempre. ✕, Esc e ◀ voltam sem perder as fotos | `PrepararFotos.tsx` |
| 15. Girar | Um quarto de volta por toque. Girar várias vezes seguidas sobe uma foto só | `lib/mensagens/editarFoto.ts`, `prepararFoto.ts` |
| 16. Cortar | Moldura com cantos e lados, no dedo, no mouse ou nas setas. Dá para refazer: o corte sai sempre da foto original | `CortarFoto.tsx` |
| 17. Ordem | Arrastar a miniatura ou Ctrl + ← →; tirar uma ou juntar mais uma. Vão na ordem que aparecem | `PrepararFotos.tsx` |
| 18. Remover do grupo | Só quem criou, com confirmação. No grupo: "Ana removeu Leo". Quem saiu vê o aviso, que fica até ser fechado, mesmo se estava com a Zaeon fechada | `app/api/mensagens/grupo/[id]`, `lib/mensagens/removido.ts` |
| 19. PDF lento | O servidor manda o arquivo em pedaços e atende um trecho só; o que foi lido fica na memória (até 48 MB) | `lib/mensagens/lerAnexo.ts` |

- GIF não gira nem corta: perderia o movimento.
- Banco: dois campos opcionais em `CanalLeitura` (`removidoEm`, `removidoPor`). Não precisa de `db push`.
- O grupo da turma de um estudo continua seguindo o estudo: ali ninguém é removido por esta tela.

## PDF lento: a medida

Em produção, com o PDF de 4,2 MB e 64 páginas: cerca de 0,6 s para conferir quem pode abrir, 9 s (de 1,9 a 13 s) até o primeiro
byte, e 2,3 s de rede. Os 9 s são o banco: o leitor do GridFS pede o arquivo todo e só entrega quando chega tudo.

Na simulação (banco de mentira com 150 ms de ida e volta e 0,47 MB/s, no Edge, com o mesmo leitor de PDF):

| | Antes | Agora |
|---|---|---|
| Primeira vez, se a velocidade do banco for por conexão | 10 s | 2,9 a 4,2 s |
| Primeira vez, se for dividida entre as conexões | 10 s | 10 s |
| Abrir de novo | 10 s | 0,8 a 0,9 s |

O ganho da primeira vez só dá para saber em produção. Depois de um deploy a memória do servidor começa vazia.

## Testado no computador

- [x] Testes novos: `lib/mensagens/pr2-1026.test.ts`, `app/api/canal/[id]/rotas.1026pr2.test.ts` e
  `components/mensagens/Mensagens.1026pr2.test.tsx`
- [x] Suíte inteira no Windows: 11.458 testes passaram; 75 falharam, em 33 arquivos, nenhum de Mensagens. Numa cópia com final de
  linha do Linux, 20 desses arquivos passam. Os outros 13 falham igual com e sem esta PR: 12 por permissões, caminhos e
  tempo no Windows, e um que também falhava na CI (abaixo)
- [x] CI do fork: travou em duas coisas que já estavam na `main`, corrigidas aqui. A biblioteca `tar` tinha dois alertas novos (foi
  para 8.2.3), e o teste `ZaeonDocumentos` procurava o nome antigo das imagens da Aura (só o teste mudou)
- [x] Tipos e lint sem erro
- [x] Telas de verdade com fotos de mentira no Edge, em 1366×768, 375×700 e 740×340 (deitado), nos temas claro e escuro (cada tela
  em parte dessas combinações)
- [x] Girar e cortar com imagem de verdade: conferido pelos pixels (o canto marcado foi para o lugar certo; a borda cortada sumiu)
- [x] Foto em pé, deitada e muito comprida juntas

## Falta testar em produção

No celular Android:

- [ ] Clipe: Câmera abre a câmera, Galeria abre as fotos
- [ ] Foto grande com o teclado aberto: a legenda e o enviar continuam na tela
- [ ] Girar uma foto que saiu de lado; cortar com o dedo; enviar e conferir na conversa
- [ ] Arrastar as miniaturas com o dedo; ◀ volta para a conversa sem perder as fotos
- [ ] Celular deitado: miniaturas na barra de cima
- [ ] PDF de 4 MB: tempo da primeira vez e da segunda

Com duas contas:

- [ ] Remover com a conversa aberta do outro lado: ela fecha e o aviso aparece
- [ ] Remover com a Zaeon fechada do outro lado: o aviso aparece ao voltar
- [ ] Quem não criou o grupo não vê o botão de remover

Também: foto pequena, transparente e com mais de 10 MB; 5 fotos juntas; internet caindo no meio; só com o teclado.
