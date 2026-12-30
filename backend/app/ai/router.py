"""
LLM Router.

Resolves which provider and model to use for a request.
Supports explicit selection, auto-routing, and failover.

Priority:
  1. Explicit provider + model from request
  2. Conversation-level default
  3. Auto: first available provider's default model
"""

from collections.abc import Iterator

from app.ai.providers.base import BaseLLMProvider, LLMMessage, LLMResponse, LLMStreamEvent
from app.ai.registry import allowed_models, get_available_providers, get_provider


def _available_providers(api_keys: dict[str, str] | None = None):
    # Preserve compatibility with registry substitutes that expose the original signature.
    return get_available_providers(api_keys) if api_keys else get_available_providers()

# Default model per provider when none is specified
_PROVIDER_DEFAULTS: dict[str, str] = {
    "groq": "openai/gpt-oss-20b",
    "gemini": "gemini-flash-latest",
    "openrouter": "openrouter/free",
    "cerebras": "gpt-oss-120b",
    "sambanova": "Meta-Llama-3.3-70B-Instruct",
    "huggingface": "openai/gpt-oss-120b:fastest",
    "mistral": "mistral-small-latest",
    "cohere": "command-a-plus-05-2026",
    "nvidia": "meta/llama-3.1-8b-instruct",
}

_TOOL_MODEL_DEFAULTS: dict[str, str] = {
    "groq": "openai/gpt-oss-20b",
    "gemini": "gemini-flash-latest",
    "openrouter": "openrouter/free",
    "cerebras": "gpt-oss-120b",
    "sambanova": "Meta-Llama-3.3-70B-Instruct",
    "huggingface": "openai/gpt-oss-120b:fastest",
    "mistral": "mistral-small-latest",
    "cohere": "command-a-plus-05-2026",
    "nvidia": "meta/llama-3.1-8b-instruct",
}

def _default_model_for(provider_name: str, *, tools: bool) -> str:
    if tools:
        return _TOOL_MODEL_DEFAULTS.get(
            provider_name, _PROVIDER_DEFAULTS.get(provider_name, "")
        )
    return _PROVIDER_DEFAULTS.get(provider_name, "")


def _allowed_default_for(provider: BaseLLMProvider, *, tools: bool) -> str:
    models = allowed_models(provider)
    configured = _default_model_for(provider.provider_name, tools=tools)
    if any(model.model_id == configured for model in models):
        return configured
    return models[0].model_id if models else ""


def _provider_owns_model(provider: BaseLLMProvider, model_id: str) -> bool:
    return any(m.model_id == model_id for m in allowed_models(provider))


def _resolve(
    provider_name: str | None,
    model_id: str | None,
    *,
    tools: bool = False,
    api_keys: dict[str, str] | None = None,
) -> tuple[BaseLLMProvider, str]:
    """
    Resolve a (provider, model) pair intelligently.
    Never send a model id that belongs to a different provider.
    """
    provider_name = provider_name.strip() if provider_name else None
    model_id = model_id.strip() if model_id else None

    available_providers = _available_providers(api_keys)
    if not available_providers:
        raise ValueError("No AI provider is configured. Add an API key in Settings.")

    if provider_name:
        provider = get_provider(provider_name)
        if not provider or provider not in available_providers:
            raise ValueError(f"Selected provider '{provider_name}' is unavailable. Choose another provider or Auto.")
        if model_id:
            if not _provider_owns_model(provider, model_id):
                raise ValueError(f"Selected model '{model_id}' is not available for '{provider_name}' under the current model policy. Choose a listed model.")
            return provider, model_id
        default_model = _allowed_default_for(provider, tools=tools)
        if not default_model:
            raise ValueError("No model is available for the selected provider.")
        return provider, default_model

    if model_id:
        for provider in available_providers:
            if _provider_owns_model(provider, model_id):
                return provider, model_id
        raise ValueError(f"Selected model '{model_id}' is unavailable. Choose a listed model or Auto.")

    provider = available_providers[0]
    default_model = _allowed_default_for(provider, tools=tools)
    if not default_model:
        raise ValueError("No zero-cost model is available.")

    return provider, default_model


def _invoke(provider, messages, model, api_keys=None, **kwargs):
    response = provider.chat(
        messages,
        model,
        _api_key=(api_keys or {}).get(provider.provider_name),
        **kwargs,
    )
    response.routing_model = model
    return response


def route_chat(
    messages: list[LLMMessage],
    provider_name: str | None = None,
    model_id: str | None = None,
    api_keys: dict[str, str] | None = None,
    **kwargs,
) -> LLMResponse:
    """Send a chat request. Explicit provider is not silently swapped to Groq."""
    provider_name = provider_name.strip() if provider_name else None
    model_id = model_id.strip() if model_id else None
    has_tools = bool(kwargs.get("tools"))

    if provider_name or model_id:
        provider, model = _resolve(
            provider_name, model_id, tools=has_tools, api_keys=api_keys
        )
        try:
            return _invoke(provider, messages, model, api_keys=api_keys, **kwargs)
        except Exception as exc:
            raise RuntimeError(
                f"Selected model {provider.provider_name}/{model} failed. "
                f"No other model was substituted. {exc}"
            ) from exc

    available = _available_providers(api_keys)
    if not available:
        raise ValueError("No AI provider is configured. Add an API key in Settings.")

    providers_to_try = [
        (p, _allowed_default_for(p, tools=has_tools)) for p in available
    ]

    errors: list[str] = []
    for provider, model in providers_to_try:
        if not model:
            continue
        try:
            return _invoke(provider, messages, model, api_keys=api_keys, **kwargs)
        except Exception as exc:
            errors.append(f"{provider.provider_name}/{model}: {exc}")
            continue

    raise RuntimeError("All providers failed. " + " | ".join(errors))


def route_stream(
    messages: list[LLMMessage],
    provider_name: str | None = None,
    model_id: str | None = None,
    metadata: dict | None = None,
    api_keys: dict[str, str] | None = None,
    **kwargs,
) -> Iterator[str]:
    """Stream a chat response from the resolved provider."""
    if metadata is None:
        metadata = {}
    provider_name = provider_name.strip() if provider_name else None
    model_id = model_id.strip() if model_id else None
    tools = bool(kwargs.get("tools"))

    if provider_name or model_id:
        provider, model = _resolve(
            provider_name, model_id, tools=tools, api_keys=api_keys
        )
        metadata.update(
            provider=provider.provider_name, model=model, routing_model=model
        )
        try:
            yield from provider.stream(
                messages,
                model,
                _metadata=metadata,
                _api_key=(api_keys or {}).get(provider.provider_name),
                **kwargs,
            )
        except Exception as exc:
            raise RuntimeError(
                f"Selected model {provider.provider_name}/{model} failed. "
                f"No other model was substituted. {exc}"
            ) from exc
        return

    available = _available_providers(api_keys)
    if not available:
        raise ValueError("No AI provider is configured. Add an API key in Settings.")

    errors: list[str] = []
    for provider in available:
        model = _allowed_default_for(provider, tools=tools)
        if not model:
            continue
        metadata.update(
            provider=provider.provider_name, model=model, routing_model=model
        )
        stream = iter(provider.stream(
            messages,
            model,
            _metadata=metadata,
            _api_key=(api_keys or {}).get(provider.provider_name),
            **kwargs,
        ))
        try:
            first_chunk = next(stream)
        except StopIteration:
            errors.append(f"{provider.provider_name}/{model}: empty response")
            continue
        except Exception as exc:
            errors.append(f"{provider.provider_name}/{model}: {exc}")
            continue
        yield first_chunk
        yield from stream
        return

    raise RuntimeError("All streaming providers failed. " + " | ".join(errors))


def _provider_stream_events(provider, messages, model, api_keys, metadata, kwargs):
    stream_events = getattr(provider, "stream_events", None)
    if stream_events is not None:
        return iter(
            stream_events(
                messages,
                model,
                _metadata=metadata,
                _api_key=(api_keys or {}).get(provider.provider_name),
                **kwargs,
            )
        )
    return iter(
        LLMStreamEvent(content=chunk)
        for chunk in provider.stream(
            messages,
            model,
            _metadata=metadata,
            _api_key=(api_keys or {}).get(provider.provider_name),
            **kwargs,
        )
    )


def route_stream_events(
    messages: list[LLMMessage],
    provider_name: str | None = None,
    model_id: str | None = None,
    metadata: dict | None = None,
    api_keys: dict[str, str] | None = None,
    **kwargs,
) -> Iterator[LLMStreamEvent]:
    """Stream text and complete tool calls, with pre-output auto-provider failover."""
    if metadata is None:
        metadata = {}
    provider_name = provider_name.strip() if provider_name else None
    model_id = model_id.strip() if model_id else None
    tools = bool(kwargs.get("tools"))

    if provider_name or model_id:
        provider, model = _resolve(
            provider_name, model_id, tools=tools, api_keys=api_keys
        )
        metadata.update(
            provider=provider.provider_name, model=model, routing_model=model
        )
        try:
            yield from _provider_stream_events(
                provider, messages, model, api_keys, metadata, kwargs
            )
        except Exception as exc:
            raise RuntimeError(
                f"Selected model {provider.provider_name}/{model} failed. "
                f"No other model was substituted. {exc}"
            ) from exc
        return

    available = _available_providers(api_keys)
    if not available:
        raise ValueError("No AI provider is configured. Add an API key in Settings.")

    errors: list[str] = []
    for provider in available:
        model = _allowed_default_for(provider, tools=tools)
        if not model:
            continue
        metadata.update(
            provider=provider.provider_name, model=model, routing_model=model
        )
        stream = _provider_stream_events(
            provider, messages, model, api_keys, metadata, kwargs
        )
        try:
            event = next(stream)
            while not event.content and not event.tool_calls:
                event = next(stream)
        except StopIteration:
            errors.append(f"{provider.provider_name}/{model}: empty response")
            continue
        except Exception as exc:
            errors.append(f"{provider.provider_name}/{model}: {exc}")
            continue

        yield event
        yield from stream
        return

    raise RuntimeError("All streaming providers failed. " + " | ".join(errors))
