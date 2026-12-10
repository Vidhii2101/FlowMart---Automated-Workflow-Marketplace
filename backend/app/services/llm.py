"""Single-shot LLM calls (analysis, runbook generation) through OpenRouter."""

import json
import re

from openai import OpenAI

from ..core.config import settings


class LLMError(Exception):
    pass


def _client() -> OpenAI:
    if not settings.openrouter_api_key:
        raise LLMError("OPENROUTER_API_KEY is not set in backend/.env")
    return OpenAI(
        api_key=settings.openrouter_api_key,
        base_url=settings.openrouter_base_url,
        default_headers={"X-Title": settings.app_name},
    )


def complete_text(system: str, user: str, model: str | None = None, temperature: float = 0.2) -> str:
    try:
        response = _client().chat.completions.create(
            model=model or settings.agent_llm_model,
            temperature=temperature,
            messages=[{"role": "system", "content": system}, {"role": "user", "content": user}],
        )
    except LLMError:
        raise
    except Exception as exc:  # network, auth, rate limit
        raise LLMError(f"LLM request failed: {exc}") from exc
    content = (response.choices[0].message.content or "").strip()
    if not content:
        raise LLMError("The LLM returned an empty response")
    return content


def complete_json(system: str, user: str, model: str | None = None) -> dict:
    """Ask for a JSON object and parse it strictly."""
    text = complete_text(system, user, model=model, temperature=0)
    return parse_json_object(text)


def parse_json_object(text: str) -> dict:
    cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", text.strip())
    try:
        data = json.loads(cleaned)
    except json.JSONDecodeError:
        match = re.search(r"\{.*\}", cleaned, re.DOTALL)
        if not match:
            raise LLMError("The LLM did not return JSON")
        try:
            data = json.loads(match.group(0))
        except json.JSONDecodeError as exc:
            raise LLMError("The LLM returned malformed JSON") from exc
    if not isinstance(data, dict):
        raise LLMError("The LLM returned JSON that is not an object")
    return data
