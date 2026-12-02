# Testes — falhas de segurança novas no `tar` (02/12)

PR separado que destrava a CI de novo. Na madrugada de 02/12 a catraca de segurança (`node scripts/vet-audit.mjs`, passo "SCA (npm audit, catraca)") passou a falhar em **qualquer PR** por 3 advisories novas high no `tar`:
- GHSA-mhqm-9wj8-w7r4
- GHSA-hqgx-p3r3-2cfg
- GHSA-gvrf-jx37-rjv5

Apareceu no PR do #901 (fork #83, upstream #903), mas não tem relação com ele.

## De onde vem o `tar`

`pdfjs-dist` 3.x → `canvas` (dependência **opcional**) → `@mapbox/node-pre-gyp` 1.0.11 → **`tar` 6.2.1**.

O `tar` só é usado **na instalação** do `canvas`, para descompactar o binário pronto. E a Zaeon **não usa o `canvas`**: o leitor de PDF (`lib/pdf/pdfjs.ts`) já define os globais que o pdf.js pediria ao `canvas` e funciona sem ele; o Dockerfile não instala o que o `canvas` precisa.

## O que muda

- `package.json`: `"tar": "^8.0.5"` em `overrides`.
- `package-lock.json`: `tar` 6.2.1 → 8.0.5; saem as dependências antigas dele (`chownr`, `fs-minipass`, `minizlib`, `mkdirp`, `minipass` 3), porque o `tar` 8 não tem nenhuma.

### Por que o 8
- Toda a linha 6 e a 7 até 7.5.24 (a última da 7) estão na faixa vulnerável; só o 8.0.5 corrige.
- O `npm audit` sugere subir o `pdfjs-dist` de 3 para 6: mudança grande no leitor de PDF, para um card próprio.
- O `@mapbox/node-pre-gyp` mais novo (2.0.3) já usa a API do `tar` 7+, então a forma de chamar é a mesma.

### O ponto de atenção: Node 20
O `tar` 8 pede **Node 22** (`engines`), e a CI e o Dockerfile usam **Node 20**. O `npm ci` só avisa (não para). Se o `node-pre-gyp` falhar ao instalar o `canvas` por causa disso, o `canvas` fica de fora, como já fica nesta máquina, e **nada muda para a Zaeon**, que não usa o `canvas`.

## Para o Martinez

- Afeta o projeto inteiro só na instalação; nada muda no banco, nas rotas ou no código.
- A catraca agora diz que **23 advisories da baseline já não aparecem** e podem sair de `config/vetting/audit-baseline.json` (fora deste PR).
- Resolver de vez é subir o `pdfjs-dist` para a versão 6 (ou tirar o `canvas` opcional): card próprio.

## Testes automáticos

- `node scripts/vet-audit.mjs`: ✔ nenhuma advisory high/critical nova.
- **Suíte completa no Windows (02/12, 11 min):** 959 arquivos, 930 passaram, 3 pulados; os 26 que falham são os mesmos de sempre no Windows (lista idêntica à do #901). Nenhuma falha nova.
- **`tsc`:** 0 erros. **`next build`** com as variáveis da CI: passou.

## Verificado na prévia

- Não há tela nova.

## Como testar em produção

Depois do deploy:
1. No chat, anexe um PDF e peça um resumo: a Aura lê o texto (o caminho do pdf.js).
2. Confira `https://zaeon.com.br/api/health`: o `commit` é o deste PR.

## Resultado dos testes

| Teste | Resultado |
|---|---|
| Catraca de segurança (`vet-audit`) | ✅ 02/12: nenhuma advisory nova |
| Suíte completa | ✅ 02/12: nenhuma falha nova (só as 26 do Windows) |
| `tsc` | ✅ 02/12: 0 erros |
| `next build` | ✅ 02/12: passou com as variáveis da CI |
| PDF no chat (produção) | ⏳ |
