# Estudo coletivo

Sala onde cada pessoa estuda sozinha com a Aura um tema da árvore de habilidades, só avança com domínio + teste, e a
IA aplica um teste em grupo quando outra pessoa alcança o mesmo tema. A turma se vê no board (roda da turma), fala
por balões e por áudio.

Design: `docs/superpowers/specs/2026-12-05-estudo-coletivo-design.md` · Plano: `docs/superpowers/plans/2026-12-05-estudo-coletivo.md`

## Ligar / desligar (prod)

```bash
gh variable set ESTUDO_COLETIVO --body 1   # ligar
gh variable set ESTUDO_COLETIVO --body 0   # desligar
gh run rerun <id do último deploy>         # a Variable só entra no próximo deploy
```

Conferir: `curl https://zaeon.com.br/api/coletivo/flag` → `{"ligado":true}`.

Depende de (já ligados em prod): `NEXT_PUBLIC_ESCRITORIO_COWORK=1` (o canal da turma), Pusher (`/api/health` →
`tempoReal: "on"`), `AURA_ECONOMY=1` (AURA do tema validado em grupo). As coleções novas (`salas_coletivas`,
`testes_sala`, `quadros_tema`, `blocos_sala`) e o campo `Canal.salaColetivaId` entram pelo `prisma db push` do deploy.
Voz: STUN público sempre; TURN da VPS se `TURN_URLS`/`TURN_SECRET` existirem (redes muito fechadas precisam dele).

## Onde fica

- Entrada: Sala de Estudos → lista dos estudos → "Estudos coletivos" → "Novo estudo coletivo" (pede o tema).
- A sala: `/coletivo/<id>` (tela cheia). Convite: botão "Convidar" (só quem criou) → link de 7 dias.
- Prévia sem login: `/zz-coletivo`.

## Como funciona

| Peça | Onde |
|---|---|
| Temas e domínio | `SkillTree` do tema + `SkillProgress` da pessoa; o juiz do chat sobe o domínio (`skillTopic`/`skillNodeId`) |
| Trava de avançar | `lib/coletivo/progresso.ts` — tema libera com o TESTE dos pré-requisitos aprovado |
| Testes | `lib/coletivo/teste.ts` (3 perguntas, ≥ 4/6; coletivo 2 por pessoa, ≥ 3/4), `lib/coletivo/server.ts` |
| Teste coletivo | `lib/coletivo/coletivo.ts`, desviado em `app/api/canal/[id]/mensagem` (sem turno de IA durante o teste) |
| Quadro do tema | `lib/coletivo/quadro.ts` (cache global por tema), blocos da turma em `BlocoSala` |
| Ao vivo | `lib/coletivo/aoVivo.ts`, `components/coletivo/useSalaAoVivo.ts`, rotas `pusher-auth`, `voz`, `sinal` |
| Voz | `components/cyber/Voz.ts` (a malha WebRTC do cyberespaço) com signaling pelo servidor |

## O que ainda não faz
Busca de parceiros; mapa mental editável à mão; arrastar/redimensionar blocos; artefatos do Studio pedidos no meio do
chat individual (mapa mental, flashcards…) — o quadro do tema já traz resumo/conceitos/exercícios/mapa; vídeo.

## Não testado
Logado com banco de verdade e com duas pessoas ao mesmo tempo (o `.env` local aponta pro Atlas de prod); a voz entre
dois navegadores reais. Os testes automáticos cobrem a lógica, as rotas e a tela.
