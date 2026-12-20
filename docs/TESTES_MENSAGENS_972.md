# Testes — #972 Mensagens: acabamento da lista, carregando e textos

Card: #972. Refs #968 (achados do teste em produção das PRs #969 e #971, 14/12).
Branch: `972-mensagens-acabamento`, a partir da main do upstream (b85defbf).

## O que mudou

### Defeitos
1. **Fundo branco embaixo das fotos da fileira.** A moldura branca de cada foto era `block`. Como a foto é inline, o espaço da linha do texto ficava embaixo dela: a moldura tinha 53px e a foto, 46px. Agora é `flex` e tem o tamanho da foto. No escuro o defeito não aparecia porque o fundo é escuro.
2. **Esqueleto enquanto carrega.** A lista começava vazia e dizia "Ninguém ainda. Use o lápis…" até a resposta do servidor (no celular, de 4 a 7 segundos). Agora mostra o desenho da fileira e de 3 linhas, piscando devagar. Quem pede menos movimento vê o esqueleto parado. "Ninguém ainda" só aparece quando a lista chega vazia. Nas boas-vindas, o lugar do "Falar com a Aura" fica guardado e o botão não "pula" para dentro depois.
3. **Selo do dia sólido.** O "Hoje" fica parado no alto ao rolar. Com o fundo de vidro, a letra da mensagem aparecia por baixo dele. Agora tem fundo sólido, sombra e não pega o clique.
4. **Fileira em ordem fixa e agente marcado num lugar só.**
   - A fileira segue a Aura primeiro e depois a ordem dos agentes. Antes ia pela conversa mais recente: as fotos trocavam de lugar e o agente pouco usado sumia no "ver todos".
   - "Agentes com conversa" continua pela mais recente.
   - Com a conversa de um agente aberta, só a linha de baixo fica marcada. A foto da fileira só fica marcada para agente sem conversa.

### Visual
5. **Foto do grupo.** Os agentes do grupo (`Canal.agentes`) entram na foto, depois das pessoas.
   - 2 ou mais: as 2 primeiras fotos empilhadas, como antes.
   - 1: a foto dele com um pequeno ícone de grupo no canto, para não parecer conversa privada.
   - Ninguém: o ícone de grupo, sempre na cor da Zaeon. Acabou o "#" de cor sorteada.
6. **"ver todos" na cor da Zaeon** no tema claro (`cyan-700`, era `blue-700`).
7. **Lápis da altura da busca:** os dois com 40px (o lápis tinha 44px).
8. **Alfinete da fixada** cheio e na cor da Zaeon (era cinza).
9. **"ver todos (N)"**, com o número de agentes.

### Textos
10. **Prévia do aviso de entrada mais curta:** "Fulana entrou na conversa" no lugar de "Fulana aceitou o convite e entrou na conversa". Só na prévia da lista; na conversa o aviso continua inteiro. O nome é o nome da conta da pessoa, que já é o nome de exibição (a conta de teste se chama assim).
11. **Nova conversa sem "Contato" e sem "Grupo".**
    - Pessoa: "online" (em verde), "visto hoje às…" ou, sem nenhum registro, "Conversa privada".
    - Grupo: quem está nele, como no topo da conversa.
12. **O topo do grupo conta os agentes:** "Você, Giulia e Zaeon". No máximo 3 nomes além do "Você"; o resto vira "mais N".

### Achados dos prints da Giulia (14/12, conversa com a Aura, 1920px)
13. **Número de não lidas na conversa aberta.** Quando a resposta chegava, a lista recarregava em 1,5s e o "li" (POST /lida) também saía em 1,5s. Se a lista perguntava antes, o servidor ainda contava 1 e o número voltava na foto da Aura até a próxima atualização (20s). Agora a lista nunca mostra número na conversa que está aberta.
14. **Balão com teto de 640px.** Ia até 78% da conversa: em 1920px a resposta da Aura ficou com uns 1100px e 150 letras por linha. Agora vai até 78%, mas no máximo 640px. No notebook e no celular não muda.
15. **Foto de quem está digitando.** Os três pontinhos ficavam com um espaço vazio no lugar da foto. Agora mostram a foto do agente (ou da pessoa), como nas mensagens.
16. **✓✓ com o agente digitando.** Na conversa com agente, o ✓✓ só vinha com a resposta. Se ele já está digitando, já leu: o ✓✓ aparece desde já.

## Para o `@web3-engineer`
- **Sem mudança no banco.** `Canal.agentes` já existia.
- **`/api/mensagens`:** cada grupo vem com `agentesNoGrupo` (só os agentes que a pessoa conhece, com nome e foto). A ordem dos agentes ficou fixa.

## Testes automáticos
- **Novos:**
  - `components/mensagens/Mensagens.972.test.tsx`: 21 testes, um ou mais por item. O do número na conversa aberta foi conferido falhando sem a correção.
  - `app/api/mensagens/route.972.test.ts`: 2 testes (agentes do grupo e prévia curta saindo da rota; ordem fixa).
- **Ajustados:**
  - `Mensagens.968pr1.test.tsx`: o grupo com 1 membro mostra a foto com o ícone de grupo, não mais o "#".
  - `Mensagens.963.test.tsx`: o selo do dia ganhou `pointer-events-none` antes do `sticky`.

## Rodadas
- **Testes novos:** 18/18 e 2/2 passaram; com os itens 13 a 16, 21/21.
- **Área (Mensagens, rota, coletivo e estudo):** 76 arquivos; 718 testes passaram e 1 falhou. A falha é a `VitrineEstudos.mercado` (catálogo pago na devnet), que já falhava antes desta mudança.
- **Janelinhas de chat da Sala de Estudos (`JanelasDeChat.test.tsx`):** 10/10.
- **Área de novo, com os itens 13 a 16 (14/12):**
  - 1ª tentativa: travou. O `Mensagens.test.tsx` ficou rodando quase 1 hora, com um processo usando o processador sem parar, e foi parado. Rodando arquivo por arquivo, só ele travava; cada teste dele, sozinho, passava.
  - Causa: a 1ª versão do item 13 montava uma lista nova a cada recarga, mesmo sem nada para zerar. Nesse teste, que devolve sempre o mesmo objeto, a tela passou a redesenhar e recarregar sem parar.
  - Correção: só monta uma lista nova quando a conversa aberta tem número para zerar. Na tela de verdade cada resposta já chega como lista nova, então não muda nada lá.
  - 2ª tentativa: 76 arquivos em 67 s; 721 testes passaram e 1 falhou (a mesma `VitrineEstudos.mercado`). `Mensagens.test.tsx`: 8/8.
- **`tsc`:** limpo.
- **`eslint`:** só o aviso antigo do `<img>` em `AvatarPessoa.tsx`.

## Suíte inteira
- **Rodada (14/12, Windows, 479 s):** 1083 arquivos passaram, 30 falharam e 4 foram pulados. Testes: 10631 passaram, 72 falharam e 132 foram pulados.
- **Nenhuma falha nas Mensagens, no perfil, na Sala de Estudos ou no coletivo.** São as falhas conhecidas do Windows, do Docker, da vitrine e dos agentes.
- **Comparado com a lista de falhas do #947**, 2 arquivos novos:
  - `lib/conselho/c3.test.ts`: o teste de fonte compara caminhos com `/` e no Windows vem `lib\conselho\orquestrador.ts`. É do Windows e veio da main; esta branch não mexe em `lib/conselho`.
  - `lib/studio/imagen.test.ts`: passou rodando sozinho (37 testes com o c3, só o do c3 falhou). Falhou na suíte por tempo.
- O snapshot da `ArvoreNeuronal` mudou de novo e foi restaurado.
- **2ª rodada, com os itens 13 a 16 (14/12, 479 s):** 1084 arquivos passaram, 29 falharam e 4 foram pulados. Testes: 10635 passaram, 71 falharam e 132 foram pulados. Nenhuma falha nas Mensagens. Os 29 são os mesmos da 1ª rodada, menos o `lib/studio/imagen.test.ts`, que desta vez passou. O snapshot da `ArvoreNeuronal` foi restaurado de novo.

## Para testar depois do deploy
Conta de teste em zaeon.com.br, no notebook (1366×657) e no celular (375×812), nos dois temas.
1. **Fotos da fileira (claro):** sem meia-lua branca embaixo.
2. **Carregando:** ao abrir as Mensagens, o esqueleto aparece e nunca "Ninguém ainda".
3. **Selo do dia (celular):** numa resposta longa da Aura, o "Hoje" não mistura com o texto.
4. **Ordem fixa:** mandar mensagem para um agente e ver que a fileira não muda de ordem. Com a conversa da Aura aberta, só a linha de "Agentes com conversa" fica marcada.
5. **Grupos:** "zaeon explica" com a foto da GIULIA e a do Zaeon; "Meu escritório" com o ícone de grupo.
6. **"ver todos (11)"** em ciano no tema claro.
7. **Lápis e busca** da mesma altura.
8. **Alfinete** em ciano numa conversa fixada.
9. **Prévia do grupo:** "… entrou na conversa".
10. **Nova conversa:** "online" ou "visto …" embaixo das pessoas e quem está em cada grupo.
11. **Topo do grupo:** "Você, GIULIA e Zaeon".
12. **Conversa aberta:** com a Aura aberta, mandar mensagem e esperar a resposta: nenhum número aparece na foto dela.
13. **Tela grande (1920px):** a resposta longa da Aura fica numa coluna de no máximo 640px.
14. **Digitando:** os três pontinhos aparecem com a foto da Aura, e a minha mensagem já fica com ✓✓.

## Não coberto aqui
- Sem prévia local: a tela foi conferida pelo código e pelos testes; o visual é conferido em produção depois do deploy.
- O estudo em comum na conversa vazia com pessoa (item 10 do #968) segue de fora.
- O quiz da Aura entrega as respostas junto com as perguntas: é dos agentes, fica para outro card.

## PR
- **Fork:** giu8550/zaeon-os#108 (commit e7d596d7), aberta em 14/12 com Auto-fix ligado. CI do fork (build-test) passou em 10m59s (run 49303383013).
- **Upstream:** web3-engineer/zaeon-os#974, aberta em 14/12 com Auto-fix ligado. CI do upstream (build-test) passou em 15m31s (run 49379267230). Sourcery não revisou (cota do mês); sem resposta.
- **Merge:** 14/12 às 20:19 UTC, merge 804418f8. PR do fork #108 fechada com comentário.
- **Deploy (VPS):** 20:19 → 20:42 UTC, sucesso (run 49383437493).

## Teste em produção (14/12, depois do deploy)
Conta de teste em zaeon.com.br, no notebook (1366×657) e no celular (375×812), nos dois temas. Prints guardados só no computador.
1. **Carregando:** ao abrir as Mensagens aparece o esqueleto (5 círculos e 3 linhas). "Ninguém ainda" não apareceu. **OK**
2. **Fotos da fileira:** moldura com 46px, a mesma altura da foto (antes 53px). No tema claro, sem a meia-lua branca. **OK**
3. **"ver todos (11)"** em ciano (rgb 14,116,144) no tema claro. **OK**
4. **Lápis e busca:** os dois com 40px. **OK**
5. **Grupos:** "zaeon explica" com duas fotos e "Meu escritório" com a foto da Aura e o ícone de grupo no canto. Nenhum "#". **OK**
6. **Prévia do grupo:** "… entrou na conversa". **OK**
7. **Topo do grupo:** "Você, GIULIA, Aura e Zaeon". O grupo tem a Aura e o Zaeon, por isso os dois aparecem. **OK**
8. **Nova conversa:** "visto hoje às 09:29" embaixo da GIULIA e quem está em cada grupo. **OK**
9. **Digitando:** mandei uma mensagem para a Aura. Os três pontinhos apareceram com a foto dela, e a minha mensagem ficou com ✓✓ enquanto ela digitava. **OK**
10. **Conversa aberta:** a resposta chegou em uns 14 s. Fiquei olhando por mais 25 s e nenhum número apareceu na lista (a recarga de 1,5 s passou nesse tempo). **OK**
11. **Balão:** a resposta longa ficou com 640px numa conversa de 904px (antes seriam 78%, uns 705px). **OK**
12. **Selo do dia:** fundo branco sólido no claro; no celular, o "Hoje" fica legível por cima do texto. **OK**
13. **Ordem fixa:** depois de falar com a Aura, a fileira continua Aura, Zaeon, Nina, Caio, Téo, e só a linha de "Agentes com conversa" fica marcada. **OK**
- Tema voltou para escuro e a tela para o tamanho normal no fim.

**Não testado:** alfinete em ciano (a conta de teste não tem conversa fixada; está coberto pelo teste automático) e a tela de 1920px (o teto de 640px já apareceu em 1366px).

**Visto, fora do #972:** a resposta da Aura sobre fotossíntese trouxe trechos de outro material (engenharia de produção e energia elétrica). É dos agentes, não das Mensagens; vai para o card dos agentes.

**Achado depois do teste (print da Giulia, 22:23):** depois de ler uma conversa, o "1" do ícone de Mensagens na barra lateral fica até 1 minuto. Reproduzido com a conta de teste: a lista zerou em 3 s e a barra levou mais 61 s. A barra usa outra consulta, que só atualiza a cada 60 s ou com o foco da janela. Já existia antes do #972; anotado em CARD_MENSAGENS_ACHADOS.md.

## Teste em produção (15/12, 13:55)
- **Alfinete:** fixei a conversa com a GIULIA na conta de teste. O alfinete ficou em ciano nos dois temas: rgb(103,232,249) no escuro e rgb(14,116,144) no claro. Depois desafixei, e o tema voltou para escuro. **OK**
- **"Visto ontem":** não deu para testar, porque a GIULIA estava online. As datas "ontem" na lista e o selo "Ontem" na conversa apareceram certos.
- **Limite de 5 fixadas (teste da Giulia com a conta dela, 13:59):** com 5 fixadas, a sexta não fixou e apareceu "Você já fixou 5 conversas. Desafixe uma para fixar esta." **OK**. Achado: o aviso fica por cima da caixa de mensagem e não some sozinho; anotado em CARD_MENSAGENS_ACHADOS.md.
- **"Visto ontem" (print da Giulia, 15/12, 14:01):** na conversa com andressa.silva aparece "visto ontem às 15:11". **OK**
