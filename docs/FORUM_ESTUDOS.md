# Fórum de estudos (o board compartilhado como feed)

Desenho: `docs/superpowers/specs/2026-12-06-forum-estudos-design.md` · Plano: `docs/superpowers/plans/2026-12-06-forum-estudos.md`

## O que é

"Abrir board compartilhado" (Sala de Estudos) abre o **fórum**: um feed sobre os **mesmos cards** do canvas.

- **Tema** = card sem pai; o mais novo fica em cima (`em`; os antigos, sem `em`, pela posição na lista).
- **Subcards** embaixo do tema, recuados e ligados por uma linha (subtópicos, respostas da IA, vídeos fixados, os ramos do harness).
- Em cada card: **+** (Subtópico · Perguntar à IA · Vídeo de referência), **💬** (discussão com respostas), editar, apagar (com Desfazer; apagar um tema leva os subcards).
- **Modal de vídeo**: a IA indica um vídeo do tema (SearXNG `categories=videos`, reserva `site:youtube.com`); "Não serviu" + o que faltou → outro vídeo; o recusado nunca volta pra pessoa e o motivo guia a busca. "Fixar no tema" vira subcard de vídeo. O histórico é de cada pessoa.
- **Ver como board** mostra o canvas (lembrado por board no navegador); no canvas, **Ver como fórum** volta.
- A conversa por mensagem (balões) e a voz (#924) continuam no canto.
- A sala individual (Blueprint) não mudou.

## Papéis

Ler, comentar e pedir vídeo: todos no board. Criar/editar/apagar cards, Perguntar à IA e fixar vídeo: dono e editor.

## Ligar em prod

Flag de runtime `FORUM_ESTUDOS=1` (GitHub → Settings → Secrets and variables → Actions → Variables), depois re-rodar o deploy
(`gh run rerun <id> --repo web3-engineer/zaeon-os`). Desligada, tudo fica como antes (rotas novas dão 404).
O deploy cria a coleção `forum_videos` (`prisma db push`).

## Onde está

- `lib/estudos/forum.ts` (puro: ordem do feed, árvore, id do YouTube, flag), `lib/estudos/forum-server.ts` (comentários, vídeos, fixar)
- `lib/search/videos.ts` (busca de vídeos)
- Rotas: `/api/estudos/board/:id/comentarios[/:cid]`, `/videos`, `/videos/:vid/fixar`, `/gerar` com `acao: "conversa"`
- Tela: `components/estudos/ForumEstudos.tsx`, `ComentariosDoCard.tsx`, `ModalVideo.tsx`; troca de visão em `BoardEstudos.tsx`
- Prévia sem login: `/zz-forum`
