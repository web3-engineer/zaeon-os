# Zaeon para computador (Windows e Mac)

Uma janela própria que abre a Zaeon. As telas são as do site: o que é publicado lá chega aqui sem reinstalar.
Desenho: `docs/superpowers/specs/2026-12-25-apps-windows-mobile-design.md`.

## O que mora aqui

| Arquivo | Para quê |
|---|---|
| `src-tauri/src/main.rs` | a janela, e a regra do que fica nela e do que abre no navegador do sistema |
| `src-tauri/src/casa.rs` | o que é "de casa" (a origem exata da Zaeon) — com testes |
| `src/index.html` · `abrir.js` · `abrir.css` | a tela local de abertura e de "Sem conexão" |
| `src-tauri/tauri.conf.json` | nome, identificador, ícones e o instalador |
| `.github/workflows/app-windows.yml` (na raiz) | gera o instalador de Windows |

## Rodar aqui

Esta pasta tem as próprias dependências (não usa o `node_modules` da raiz).

```bash
cd apps/desktop
npm ci
npm test                                   # os testes da regra de navegação
npm run dev                                # abre a janela apontando para a produção
ZAEON_APP_URL=http://localhost:3101 npm run dev   # apontando para o servidor de desenvolvimento
```

`ZAEON_APP_URL` é lido **na compilação** (padrão `https://zaeon.com.br`).

## Gerar o instalador de Windows

Não dá para gerar no Mac. O fluxo `app-windows` do GitHub Actions gera numa máquina Windows:

- num PR que mexe nesta pasta, ou rodando o fluxo à mão: o `.exe` fica nos artefatos do run (`zaeon-windows`);
- criando a etiqueta `app-windows-vX.Y.Z`: o `.exe` vai para um lançamento do GitHub.

Sem certificado de assinatura, o Windows mostra o aviso do SmartScreen na primeira instalação.

## O que ainda não tem

- **Entrar com Google dentro da janela**: o botão abre o navegador do sistema e a entrada acontece lá, não no app
  (o Google recusa login em janela embutida). E-mail e senha funcionam. A ponte de volta para o app é a etapa 2.
- Atualização automática da casca (o conteúdo já se atualiza sozinho, porque é o site).
- No Mac, vídeos embutidos de fora do YouTube e do Vimeo abrem no navegador (`casa.rs`, `embutido_conhecido`).
