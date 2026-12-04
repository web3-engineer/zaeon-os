# Testes — falhas de segurança novas no `dompurify` e no `mongoose` (04/12)

Commit separado dentro do PR de ajustes do #914, para destravar a CI. Em 04/12 a catraca de segurança (`node scripts/vet-audit.mjs`, passo "SCA (npm audit, catraca)") passou a falhar por 2 advisories novas high, sem relação com o #914:

| Pacote | Advisory | Faixa vulnerável | Corrigido em |
|---|---|---|---|
| `dompurify` | GHSA-hrxw-jjj6-2g2j (SAFE_FOR_TEMPLATES contornado com `<form>` aninhado) | < 3.5.0 | 3.5.0 |
| `mongoose` | GHSA-xfcm-rmv3-crmq (`sanitizeProjection` deixa incluir campo com `select: false`) | 8.5.0 a 8.24.9 | 8.24.10 |

## O que muda

- `package.json`:
  - `mongoose` `^8.24.8` → `^8.24.12` (a última da linha 8; só correções);
  - `"dompurify": "^3.5.0"` em `overrides`. Ele vem do `mermaid` 11.17.2, que pede `^3.3.3`, então a 3.5 cabe na faixa dele.
- `package-lock.json`: `mongoose` 8.24.8 → 8.24.12 e `dompurify` 3.4.17 → 3.5.1 (4 pacotes).

## Para o Martinez

- Nada muda no banco, nas rotas ou no código. O `mongoose` sobe só dentro da linha 8.
- A catraca continua dizendo que **23 advisories da baseline já não aparecem** e podem sair de `config/vetting/audit-baseline.json` (fora deste PR).

## Testes automáticos

- `node scripts/vet-audit.mjs`: ✔ nenhuma advisory high/critical nova.
- `tsc`: 0 erros.
- `npm ls`: `dompurify@3.5.1 overridden`, `mongoose@8.24.12`.
