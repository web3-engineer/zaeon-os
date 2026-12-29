"""SearchProvider concreto — o SearXNG da casa (metabuscador self-hosted, sem chave).

web_search      → /search?format=json do SearXNG (SEARXNG_URL).
academic_search → o mesmo SearXNG, na categoria "science".

Sem SEARXNG_URL não há busca: devolve lista vazia (o turno segue sem os resultados).
(Até dez/2026 este provider era o Grounding com Google Search / Vertex AI Search.)
"""
from __future__ import annotations

from typing import Optional

import httpx

from app.core.config import settings
from app.providers.interfaces import SearchHit, SearchProvider


class SearxngSearch(SearchProvider):
    def __init__(self, http: Optional[httpx.AsyncClient] = None) -> None:
        self._http = http

    async def _buscar(self, query: str, k: int, categoria: str, fonte: str) -> list[SearchHit]:
        base = (settings.SEARXNG_URL or "").rstrip("/")
        if not base or not query.strip():
            return []
        http = self._http or httpx.AsyncClient()
        try:
            r = await http.get(
                f"{base}/search",
                params={"q": query, "format": "json", "categories": categoria, "language": "pt-BR"},
                timeout=settings.SEARXNG_TIMEOUT_S,
            )
            r.raise_for_status()
            resultados = r.json().get("results") or []
        except (httpx.HTTPError, ValueError):
            return []
        finally:
            if self._http is None:
                await http.aclose()
        return [
            SearchHit(title=str(x.get("title") or ""), url=str(x.get("url") or ""),
                      snippet=str(x.get("content") or ""), source=fonte)
            for x in resultados[:k] if x.get("url")
        ]

    async def web_search(self, query: str, *, k: int = 5) -> list[SearchHit]:
        return await self._buscar(query, k, "general", "web")

    async def academic_search(self, query: str, *, k: int = 5) -> list[SearchHit]:
        return await self._buscar(query, k, "science", "academic")
