# Testes — #998 PR 1: consertos das Mensagens

Card: web3-engineer/zaeon-os#998. Sucessor do #991 (`docs/TESTES_MENSAGENS_991.md`).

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

## Falta e limites
- Nada disto foi testado ainda no site nem num celular de verdade.
- PDF encaminhado para um **agente**: chega o cartão, mas o agente não lê o arquivo (ele lê o que é anexado direto na conversa dele).
- Ainda do #991: no Android, a altura da conversa e a dica do Foco; com duas contas, o "@" em grupo silenciado e os votos ao vivo.
