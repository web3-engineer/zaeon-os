"""Core forging logic: LLM call + JSON parse + deterministic scoring + retry.

The LLM call goes ONLY through the house gateway (LiteLLM: our local models + Claude) — no provider
SDK. It is isolated in `_call_llm` so tests mock it without a key.
Per engine_spec.md §5: up to 3 attempts at decreasing temperature; the tier is
always recomputed by the classifier (overrides the LLM); after retries are
exhausted, surviving inconsistencies are downgraded deterministically.
"""
from __future__ import annotations

import json
import os
import re
import uuid
from datetime import datetime, timezone

import httpx
from pydantic import ValidationError

import classifier
from models import ForgeRequest, ForgeResponse, Suggestion, SuggestionAxes
from prompts import build_system_prompt, build_user_message

# Grupo do gateway (infra/litellm.config.yaml). Trocar = SUGGESTION_FORGE_MODEL.
_MODEL_NAME = "claude-sonnet"
_CHAVES = ("GATEWAY_KEY_SUGGESTION_FORGE", "GATEWAY_KEY_DEFAULT", "GATEWAY_MASTER_KEY")

# Decreasing temperature per attempt (engine_spec.md §5).
TEMPERATURES = (0.7, 0.5, 0.3)
# Violations that justify a re-prompt (vs. those fixed deterministically / structurally).
RETRIABLE = {"I-1", "I-2", "I-3", "I-5", "I-6", "I-9"}


def _gateway() -> tuple[str, str]:
    """(endereço, chave) do gateway da casa. Sem os dois não há IA: erro declarado."""
    base = (os.environ.get("GATEWAY_URL") or "").strip().rstrip("/")
    if base.endswith("/v1"):
        base = base[:-3]
    chave = next((os.environ[k].strip() for k in _CHAVES if (os.environ.get(k) or "").strip()), "")
    if not base or not chave:
        raise RuntimeError("GATEWAY_URL and a gateway key (GATEWAY_KEY_DEFAULT) env vars not set")
    return base, chave


def _call_llm(system_prompt: str, user_message: str, temperature: float) -> str:
    base, chave = _gateway()
    modelo = (os.environ.get("SUGGESTION_FORGE_MODEL") or _MODEL_NAME).strip()
    corpo: dict = {
        "model": modelo,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_message},
        ],
        "max_tokens": 8192,
    }
    # Claude rejects a non-default temperature; only the local models receive it (the retries
    # still re-prompt — with Claude the variation comes from the re-ask, not from the sampler).
    if "claude" not in modelo.lower():
        corpo["temperature"] = temperature
    r = httpx.post(
        f"{base}/v1/chat/completions",
        json=corpo,
        headers={"Authorization": f"Bearer {chave}"},
        timeout=120.0,
    )
    r.raise_for_status()
    conteudo = ((r.json().get("choices") or [{}])[0].get("message") or {}).get("content")
    if isinstance(conteudo, list):
        conteudo = "".join(p.get("text", "") for p in conteudo if isinstance(p, dict))
    return conteudo or ""


def _extract_json(raw: str) -> dict:
    """Strip markdown fences and parse JSON. Raises ValueError on malformed output."""
    cleaned = re.sub(r"```(?:json)?\s*", "", raw).replace("```", "").strip()
    try:
        data = json.loads(cleaned)
    except json.JSONDecodeError as e:
        raise ValueError(f"Model returned invalid JSON: {e}\nRaw: {raw[:400]}")
    if not isinstance(data, dict):
        raise ValueError("Model output is not a JSON object")
    return data


def _coverage(data: dict) -> str:
    summary = (data.get("coverage_summary") or "").strip()
    if len(summary) < 20:
        summary = "Forja concluída; resumo de cobertura indisponível nesta geração."
    return summary[:600]


def _parse(raw: str, request: ForgeRequest) -> tuple[list[Suggestion], str]:
    """Parse raw model output into validated, tier-overridden Suggestions.

    Raises ValueError on structurally invalid output (caught by the retry loop).
    """
    data = _extract_json(raw)
    raw_suggestions = data.get("suggestions")
    if not isinstance(raw_suggestions, list) or not raw_suggestions:
        raise ValueError("Model returned no suggestions")

    n_refs = len(request.references)
    out: list[Suggestion] = []
    for sd in raw_suggestions:
        if not isinstance(sd, dict):
            raise ValueError("suggestion entry is not an object")
        classifier.sanitize_ref_indices(sd, n_refs)  # I-8
        try:
            axes = SuggestionAxes(**sd["axes"])
            sd["id"] = sd.get("id") or str(uuid.uuid4())
            # quality_tier is server-owned — always recompute, overriding the LLM.
            sd["quality_tier"] = classifier.compute_tier(axes, float(sd.get("gap_score", 0.0)))
            out.append(Suggestion(**sd))
        except (KeyError, TypeError, ValueError, ValidationError) as e:
            raise ValueError(f"invalid suggestion: {e}")

    # I-10: drop near-duplicates of excluded titles (never drop the whole set).
    if request.exclude_titles:
        kept = [
            s for s in out
            if not any(
                classifier.levenshtein_ratio(s.title.lower(), ex.lower()) <= 0.15
                for ex in request.exclude_titles
            )
        ]
        out = kept or out

    return out, _coverage(data)


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def generate_suggestions(request: ForgeRequest) -> ForgeResponse:
    min_gap_types = min(request.count, 3)
    system_prompt = build_system_prompt(request.language, request.count, min_gap_types)
    user_message = build_user_message(request)

    suggestions: list[Suggestion] | None = None
    coverage = ""
    last_error: Exception | None = None

    for attempt, temperature in enumerate(TEMPERATURES):
        raw = _call_llm(system_prompt, user_message, temperature)
        try:
            suggestions, coverage = _parse(raw, request)
        except ValueError as e:
            last_error = e
            suggestions = None
            if attempt == len(TEMPERATURES) - 1:
                raise
            continue

        violations: set[str] = set()
        for s in suggestions:
            violations |= {v for v in classifier.suggestion_violations(s, len(request.references)) if v in RETRIABLE}
        violations |= {v for v in classifier.set_violations(suggestions, request) if v in RETRIABLE}

        if not violations:
            break  # clean — stop retrying

    if suggestions is None:  # pragma: no cover - defensive
        raise last_error or ValueError("forge produced no suggestions")

    # Deterministic calibration of whatever the LLM never fixed (I-1/I-2/I-3).
    final: list[Suggestion] = []
    overconfidence = 0
    for s in suggestions:
        fixed = classifier.downgrade_to_consistent_tier(s)
        if fixed.quality_tier != s.quality_tier:
            overconfidence += 1
        final.append(fixed)

    return ForgeResponse(
        suggestions=final,
        coverage_summary=coverage,
        generated_at=_now_iso(),
        gemini_overconfidence_count=overconfidence,
    )
