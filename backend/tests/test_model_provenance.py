import httpx
import pytest
from app.ai.providers import groq, openrouter, gemini
from app.ai.providers.base import LLMMessage


@pytest.mark.parametrize(('module', 'class_name'), [(groq, 'GroqProvider'), (openrouter, 'OpenRouterProvider')])
def test_provider_uses_reported_model(module, class_name, monkeypatch):
    class Client:
        def __init__(self, **kwargs): pass
        def __enter__(self): return self
        def __exit__(self, *args): pass
        def post(self, *args, **kwargs):
            return httpx.Response(200, request=httpx.Request('POST', 'https://example.com'),
                json={'model':'actual/model-version', 'choices':[{'message':{'content':'Hello'}}], 'usage':{}})
    monkeypatch.setattr(module.httpx, 'Client', Client)
    result = getattr(module, class_name)().chat([LLMMessage(role='user', content='hello')], 'router-alias')
    assert result.model == 'actual/model-version'


def test_gemini_uses_reported_version(monkeypatch):
    monkeypatch.setattr(gemini.GeminiProvider, '_post_generate', lambda *args: {
        'modelVersion':'gemini-reported-version', 'candidates':[{'content':{'parts':[{'text':'Hello'}]}}]})
    result = gemini.GeminiProvider().chat([LLMMessage(role='user', content='hello')], 'gemini-flash-latest')
    assert result.model == 'gemini-reported-version'


def test_stream_reports_metadata_without_sending_it_in_payload(monkeypatch):
    from app.ai import router
    from app.ai.providers.base import ModelInfo
    class Provider:
        provider_name = 'test'
        def is_available(self): return True
        def list_models(self): return [ModelInfo('test', 'alias', 'Alias', 1000)]
        def stream(self, messages, model, **kwargs):
            kwargs['_metadata']['model'] = 'actual-version'
            yield 'hello'
    provider = Provider()
    monkeypatch.setattr(router, 'get_available_providers', lambda: [provider])
    monkeypatch.setattr(router, 'get_provider', lambda name: provider)
    metadata = {}
    assert list(router.route_stream([], 'test', 'alias', metadata=metadata)) == ['hello']
    assert metadata == {
        'provider':'test',
        'model':'actual-version',
        'routing_model':'alias',
    }


def test_event_stream_preserves_routing_alias_separately_from_reported_model(monkeypatch):
    from app.ai import router
    from app.ai.providers.base import LLMStreamEvent, ModelInfo

    class Provider:
        provider_name = "test"

        def is_available(self):
            return True

        def list_models(self):
            return [ModelInfo("test", "alias", "Alias", 1000)]

        def stream_events(self, _messages, _model, **kwargs):
            kwargs["_metadata"]["model"] = "actual-version"
            yield LLMStreamEvent(content="hello")

    provider = Provider()
    monkeypatch.setattr(router, "get_available_providers", lambda: [provider])
    monkeypatch.setattr(router, "get_provider", lambda _name: provider)
    metadata = {}

    events = list(router.route_stream_events([], "test", "alias", metadata=metadata))

    assert events == [LLMStreamEvent(content="hello")]
    assert metadata == {
        "provider": "test",
        "model": "actual-version",
        "routing_model": "alias",
    }


def test_openai_stream_preserves_content_and_tool_call_deltas(monkeypatch):
    from app.ai.providers.openai_compatible import OpenAICompatibleProvider

    lines = [
        'data: {"model":"actual-model","choices":[{"delta":{"content":"Searching"}}]}',
        'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"call-1","function":{"name":"search_knowledge","arguments":"{\\"query\\":\\"project"}}]}}]}',
        'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"arguments":" files\\"}"}}]}}]}',
        "data: [DONE]",
    ]

    class StreamResponse:
        def __enter__(self):
            return self

        def __exit__(self, *_args):
            pass

        def raise_for_status(self):
            pass

        def iter_lines(self):
            return iter(lines)

    class Client:
        def __init__(self, **_kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *_args):
            pass

        def stream(self, *_args, **_kwargs):
            return StreamResponse()

    monkeypatch.setattr("app.ai.providers.openai_compatible.httpx.Client", Client)
    provider = OpenAICompatibleProvider(
        name="test",
        base_url="https://example.com",
        api_key=lambda: "key",
        models=[],
    )
    metadata = {}

    events = list(provider.stream_events([], "alias", _metadata=metadata))

    assert events[0].content == "Searching"
    assert events[1].tool_calls == [
        {
            "id": "call-1",
            "name": "search_knowledge",
            "arguments": {"query": "project files"},
        }
    ]
    assert metadata["model"] == "actual-model"
