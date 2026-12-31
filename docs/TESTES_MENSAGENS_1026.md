# Testes: Mensagens, fotos melhores e "online" certo (#1026, PR 1)

Itens 1 a 12 do card. Os itens 13 a 18 (câmera, prévia grande, girar, cortar, ordem e remover pessoa do grupo) são da PR 2.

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

## Falta testar em produção

No celular Android:

- [ ] Abrir uma foto, dar zoom com dois dedos e com dois toques, e chegar às quatro bordas
- [ ] Arrastar para a próxima e para a anterior
- [ ] Girar o celular com a foto aberta e com zoom
- [ ] Enviar uma foto: aparece inteira na hora. Do outro lado: desfocada até completar
- [ ] Enviar 5 fotos juntas; uma com fundo transparente; uma de mais de 10 MB; cair a internet no meio do envio
- [ ] Responder e encaminhar uma foto com legenda
- [ ] Votar e tirar o voto rápido: não manda ❤️
- [ ] Menu nas Mensagens: a lista de estudos fechada, abre e fecha na setinha; em Estudos abre sozinha
- [ ] PDF sem zoom: sem a barra deitada; com zoom, com a barra

No notebook:

- [ ] Clique duplo, Ctrl + roda do mouse, setas do teclado e da tela, Esc
- [ ] Só com o teclado: abrir a foto, passar, dar zoom e fechar
- [ ] Foto aberta pela janela "Arquivos da conversa"

"Online", com duas contas:

- [ ] Aba escondida recebendo mensagem: continua fora
- [ ] Fechar a Zaeon: sai do "online" em cerca de 1 minuto
- [ ] 5 minutos parada com a aba aberta: sai; mexeu, volta
- [ ] Celular e notebook abertos, fechar um: continua online
