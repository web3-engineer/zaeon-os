"""Tests for the engine: JSON parsing, tier override, retry loop, downgrade.

The model is always mocked (no network, no key needed) by monkeypatching
engine._call_llm.
"""
import json
import pathlib
import uuid

import pytest

import classifier
import engine
from _factories import make_request
from models import ForgeRequest

FIXTURES = pathlib.Path(__file__).parent / "fixtures"


# --- raw-model-output builders (no id / quality_tier — server computes those) ---

def gemini_suggestion(axes=None, desdobramentos=None, **over):
    base = dict(
        title="Bioeletroquímica de compósitos celulose-grafeno bacteriano",
        rationale="A literatura documenta a síntese mas não caracteriza o desempenho elétrico em ciclos longos.",
        novelty_angle="Primeiro estudo a quantificar retenção pós-10k ciclos",
        gap_type="metodologica",
        gap_score=0.78,
        axes=dict(difficulty="phd", relevance=0.82, innovation=0.81, estimated_months_min=30, estimated_months_max=42),
        desdobramentos=dict(
            publication_targets=["Qualis A1"], required_methods=["voltametria"],
            material_resources=[], prerequisites=[], risks=["risco técnico"],
            milestones=["M1", "M2", "M3"], evidence_refs=[0], cross_link_refs=[],
        ),
    )
    if axes is not None:
        base["axes"].update(axes)
    if desdobramentos is not None:
        base["desdobramentos"].update(desdobramentos)
    base.update(over)
    return base


def gemini_payload(suggestions, coverage="Forjadas propostas cobrindo lacunas diversas e suficientes para o tópico."):
    return json.dumps({"suggestions": suggestions, "coverage_summary": coverage})


class FakeGemini:
    """Records temperatures; returns queued responses (last repeats)."""

    def __init__(self, *responses):
        self.responses = list(responses)
        self.temps = []

    def __call__(self, system_prompt, user_message, temperature):
        self.temps.append(temperature)
        return self.responses[min(len(self.temps) - 1, len(self.responses) - 1)]


# --- _extract_json ----------------------------------------------------------

def test_extract_json_strips_markdown_fences():
    data = engine._extract_json('```json\n{"suggestions": [], "coverage_summary": "x"}\n```')
    assert data["coverage_summary"] == "x"


def test_extract_json_raises_on_malformed():
    with pytest.raises(ValueError):
        engine._extract_json('```json\n{ "suggestion": { broken json')


# --- _parse -----------------------------------------------------------------

def test_parse_assigns_uuid_and_overrides_tier():
    raw = gemini_payload([gemini_suggestion(quality_tier="excepcional")])  # LLM lies; server overrides
    suggs, coverage = engine._parse(raw, make_request(count=1))
    s = suggs[0]
    assert uuid.UUID(s.id)  # valid uuid4 assigned by server
    assert s.quality_tier == classifier.compute_tier(s.axes, s.gap_score)
    assert coverage.startswith("Forjadas")


def test_parse_sanitizes_out_of_range_ref_indices():
    raw = gemini_payload([gemini_suggestion(desdobramentos=dict(evidence_refs=[0, 99], cross_link_refs=[1, 50]))])
    suggs, _ = engine._parse(raw, make_request(count=1))  # request has 3 references
    assert suggs[0].desdobramentos.evidence_refs == [0]
    assert suggs[0].desdobramentos.cross_link_refs == [1]


# --- generate_suggestions ---------------------------------------------------

def test_generate_returns_forge_response(monkeypatch):
    fake = FakeGemini(gemini_payload([gemini_suggestion(), gemini_suggestion(gap_type="temporal")]))
    monkeypatch.setattr(engine, "_call_llm", fake)
    resp = engine.generate_suggestions(make_request(count=2))
    assert len(resp.suggestions) == 2
    assert resp.generated_at  # ISO timestamp present
    assert fake.temps == [0.7]  # clean on first try, no retry


def test_generate_retries_on_invariant_violation_then_succeeds(monkeypatch):
    bad = gemini_payload([gemini_suggestion(axes=dict(difficulty="grad", relevance=0.95, innovation=0.95,
                                                      estimated_months_min=12, estimated_months_max=18),
                                            gap_score=0.95)])  # score>=0.73 -> excepcional, but grad -> I-1
    good = gemini_payload([gemini_suggestion()])
    fake = FakeGemini(bad, good)
    monkeypatch.setattr(engine, "_call_llm", fake)
    resp = engine.generate_suggestions(make_request(count=1))
    assert fake.temps == [0.7, 0.5]  # retried once with lower temperature
    assert resp.gemini_overconfidence_count == 0  # good response needed no calibration


def test_generate_downgrades_after_exhausting_retries(monkeypatch):
    bad = gemini_payload([gemini_suggestion(axes=dict(difficulty="grad", relevance=0.95, innovation=0.95,
                                                      estimated_months_min=12, estimated_months_max=18),
                                            gap_score=0.95)])
    fake = FakeGemini(bad)  # always overconfident
    monkeypatch.setattr(engine, "_call_llm", fake)
    resp = engine.generate_suggestions(make_request(count=1))
    assert fake.temps == [0.7, 0.5, 0.3]  # all three attempts
    assert resp.gemini_overconfidence_count >= 1
    assert resp.suggestions[0].quality_tier == "muito_bom"  # grad excepcional cascades down


def test_generate_raises_on_persistently_malformed_output(monkeypatch):
    fake = FakeGemini("not json at all {{{")
    monkeypatch.setattr(engine, "_call_llm", fake)
    with pytest.raises(ValueError):
        engine.generate_suggestions(make_request(count=1))


# --- fixtures (engine_spec.md §6) -------------------------------------------

def test_sample_request_fixture_is_a_valid_forge_request():
    data = json.loads((FIXTURES / "sample_request.json").read_text())
    req = ForgeRequest(**data)
    assert req.count == 3
    assert len(req.references) == 3


def test_malformed_fixture_makes_extract_json_raise():
    raw = json.loads((FIXTURES / "malformed_gemini_output.json").read_text())["raw"]
    with pytest.raises(ValueError):
        engine._extract_json(raw)


def test_overconfident_fixture_is_downgraded(monkeypatch):
    fake = FakeGemini((FIXTURES / "overconfident_response.json").read_text())
    monkeypatch.setattr(engine, "_call_llm", fake)
    resp = engine.generate_suggestions(make_request(count=1))
    assert resp.suggestions[0].quality_tier == "muito_bom"  # grad excepcional cascades down
    assert resp.gemini_overconfidence_count >= 1


# --- ligação com o gateway da casa (sem chave / transporte falso) ------------

_GW = ("GATEWAY_URL", "GATEWAY_KEY_SUGGESTION_FORGE", "GATEWAY_KEY_DEFAULT", "GATEWAY_MASTER_KEY", "SUGGESTION_FORGE_MODEL")


def _sem_gateway(monkeypatch):
    for nome in _GW:
        monkeypatch.delenv(nome, raising=False)


def test_sem_gateway_falha_declarado(monkeypatch):
    _sem_gateway(monkeypatch)
    # credencial de provedor de fora NÃO conta: só o gateway da casa
    monkeypatch.setenv("GEMINI_API_KEY", "k")
    monkeypatch.setenv("GOOGLE_API_KEY", "k")
    with pytest.raises(RuntimeError):
        engine._call_llm("sys", "usr", 0.5)
    monkeypatch.setenv("GATEWAY_URL", "http://litellm:4000")  # endereço sem chave
    with pytest.raises(RuntimeError):
        engine._call_llm("sys", "usr", 0.5)


class _RespFalsa:
    def __init__(self, conteudo):
        self._conteudo = conteudo

    def raise_for_status(self):
        return None

    def json(self):
        return {"choices": [{"message": {"content": self._conteudo}}]}


def test_call_llm_pede_ao_gateway(monkeypatch):
    _sem_gateway(monkeypatch)
    monkeypatch.setenv("GATEWAY_URL", "http://litellm:4000/v1/")
    monkeypatch.setenv("GATEWAY_KEY_DEFAULT", "chave-falsa")
    pedidos = []

    def post(url, json=None, headers=None, timeout=None):
        pedidos.append({"url": url, "json": json, "headers": headers})
        return _RespFalsa('{"suggestions": [], "coverage_summary": "x"}')

    monkeypatch.setattr(engine.httpx, "post", post)
    out = engine._call_llm("sys", "usr", 0.42)
    assert "suggestions" in out
    p = pedidos[0]
    assert p["url"] == "http://litellm:4000/v1/chat/completions"  # /v1 da base não duplica
    assert p["headers"]["Authorization"] == "Bearer chave-falsa"
    assert p["json"]["model"] == "claude-sonnet"
    assert [m["role"] for m in p["json"]["messages"]] == ["system", "user"]
    assert "temperature" not in p["json"]  # o Claude recusa temperatura fora do padrão

    # modelo local: a temperatura da tentativa vai no pedido
    monkeypatch.setenv("SUGGESTION_FORGE_MODEL", "zaeon-local-lfm2")
    engine._call_llm("sys", "usr", 0.42)
    assert pedidos[1]["json"]["model"] == "zaeon-local-lfm2" and pedidos[1]["json"]["temperature"] == 0.42
