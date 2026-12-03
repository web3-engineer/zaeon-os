# Testes do #896 (PR 1) — usabilidade do board atual da Sala de Estudos

Itens 13 a 18 do card #896, no board compartilhado que os alunos usam hoje (`components/estudos/`). Os itens 01 a 12 (sala nova do #895) vão no PR 2.

## O que muda

- **13. Botão "← blueprints" fora do caminho:** ele ficava no meio do rodapé, **em cima do zoom do board** (os dois em `bottom-3 left-1/2`, e ele por cima) e do texto dos cards. Agora fica num canto: à esquerda no celular e à direita no computador, onde a legenda do board ocupa a esquerda. O zoom (− 85% +) volta a aparecer. O botão ganhou 36 px de altura, letra de 12 px e foco visível.
- **14. Apagar card com "Desfazer":** o "✕" do card apagava na hora, com um clique, sem confirmação e sem volta, e parecia um "fechar". Agora:
  - o botão é uma lixeira com o nome "Apagar card";
  - o card some da tela na hora e aparece "Card “X” apagado · **Desfazer**" por 6 segundos;
  - o card só é apagado no servidor quando o aviso some. Desfazer não precisa recriar nada, então os **selos** do card (que o servidor não aceita vindos do navegador) e a ligação dos **filhos** com ele ficam intactos;
  - apagar um segundo card confirma o primeiro na hora;
  - trocar de board ou sair da tela confirma o apagar na hora.
- **15. Um botão principal no card:** no card de Estudo, "⟵ Gerar percurso" fica em âmbar cheio; no card de Percurso, "⟵ Resposta certeira". Os outros (Resposta certeira, Blueprint, + Especulação, + Nota) ficam iguais entre si, com borda ciano. A letra dos botões passa de 10,5 px para 12 px.
- **16. "Pessoas" igual aos outros botões:** estava "pessoas", em minúscula e sem ícone. Agora tem o ícone de pessoas e o mesmo estilo dos botões Nota, Pergunta e Link.
- **17. Estudo sem fileira de zeros:** com o estudo ainda vazio, o card mostrava "PROFUNDIDADE 0/100" e "0 confirmações · 0 fontes · 0 especulações · 0 passos". Agora mostra "Comece por “Gerar percurso”: cada passo do estudo vira um card à esquerda." (para o leitor: "Este estudo ainda não tem passos."). Quando há algo, a profundidade volta e só aparecem os contadores que existem, no singular ou no plural ("1 passo · 3 fontes"). Letra de 10 para 11 px.
- **18. Legenda do rodapé legível:** de 10 px e 60% de opacidade para 12 px e 85%, com fundo, e as cores da especulação (lilás) e do percurso (âmbar) iguais às dos cards.

O carimbo dos cards ("ESTUDO · E-01") ficou como está: é parte da estética de prancha técnica do board.

## Para o Martinez

- **Área:** Sala de Estudos (`components/estudos/` e o botão "← blueprints" em `app/workstation/student/StudyRoomContent.tsx`).
- **O servidor não mudou.** O apagar continua sendo o mesmo `PATCH` com `remove`, só que sai 6 segundos depois.
- **Não precisa de `prisma db push`.**
- **Limite conhecido:** se a pessoa fechar a aba (ou o navegador) nos 6 segundos do "Desfazer", o card **não** é apagado. É o lado seguro: nada se perde, mas o card volta na próxima visita.

## Testes automáticos

- `components/estudos/BoardEstudos.visual.test.tsx` (6 testes novos):
  - apagar tira o card da tela na hora e só manda o `remove` depois de `DESFAZER_MS`;
  - Desfazer devolve o card e o filho, sem nenhum `remove`;
  - apagar um segundo card confirma o primeiro;
  - sair da tela com um card esperando manda o `remove`;
  - estudo vazio mostra o próximo passo, sem "PROFUNDIDADE" nem zeros, e tem um único botão principal;
  - estudo com passo mostra a profundidade e "1 passo".
  - O teste do leitor agora procura "Apagar card".
- `components/estudos/ConvitesBoard.test.tsx`: os 5 testes procuram o botão "Pessoas" sem diferenciar maiúscula.
- Rodados: os testes de `components/estudos` e `StudyRoomContent.test.tsx` passam. `VitrineEstudos.mercado.test.tsx` falha também no `main` sem este PR (estoura o tempo no Windows); não é deste PR.

## Verificado na prévia

- Não foi aberto no navegador. As telas de antes e depois estão nas imagens 13 a 18 do card #896.

## Como testar em produção

1. Abra **Laboratório → Sala de Estudos → Abrir board compartilhado**.
2. **13:** o botão "← blueprints" está no canto (direito no computador, esquerdo no celular) e o zoom "− 85% +" aparece no meio do rodapé.
3. **14:** num card de teste, clique na lixeira. O card some e aparece "Card “…” apagado · Desfazer".
   - Clique em **Desfazer**: o card volta, com as linhas para os filhos.
   - Apague de novo e espere 6 segundos: o aviso some. Recarregue a página: o card continua apagado.
4. **15:** no card de Estudo, só "Gerar percurso" está em âmbar cheio.
5. **16:** na barra de cima, "Pessoas" tem ícone e o mesmo formato de "Nota".
6. **17:** crie um estudo novo: aparece "Comece por “Gerar percurso”…", sem zeros. Gere o percurso: aparecem a profundidade e "N passos".
7. **18:** no computador, a legenda no canto inferior esquerdo está legível.
8. **Leitor:** abra um board como leitor. Não aparecem a lixeira nem os botões de ação.

## Resultado dos testes

| Teste | Resultado |
|---|---|
| Testes automáticos do board | ✅ 29/11: 12/12 no `BoardEstudos.visual.test.tsx` |
| 13. Botão no canto e zoom visível | ✅ 30/11, produção (computador): "← blueprints" à direita, zoom "− 100% +" inteiro |
| 14. Apagar e Desfazer | ✅ 01/12, produção: o card some e aparece "Desfazer"; Desfazer devolve no mesmo lugar; sem Desfazer, depois de 6 s e F5 continua apagado |
| 15. Botão principal | ✅ 30/11, produção: só "Gerar percurso" em âmbar cheio |
| 16. Pessoas | ✅ 30/11, produção: ícone e formato iguais aos de "Nota" |
| 17. Estudo vazio e com passos | ✅ 30/11 e 01/12, produção: dica "Comece por “Gerar percurso”…" no vazio; depois do percurso, "PROFUNDIDADE 14/100" e "7 passos" |
| 18. Legenda | ✅ 30/11, produção (computador): legenda legível |
| Leitor | ✅ 01/12, produção (segunda conta pelo link de leitura): "Só leitura"; sem + Estudo, Nota, Pergunta e Link; sem lápis, lixeira e ações nos cards |
