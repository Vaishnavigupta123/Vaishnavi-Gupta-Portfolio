"""The language model behind a small interface. The only module that knows about Gemini."""
import logging
from collections.abc import Iterator

from django.conf import settings

logger = logging.getLogger(__name__)

TIMEOUT_MS = 30_000  # a stalled provider must not leave the visitor waiting forever
BUSY_STATUSES = {429, 503}

MESSAGES = {
    "llm_not_configured": "The answering model is not set up on this server.",
    "llm_busy": "The model is busy or the free quota is used up. Please try again later.",
    "llm_unavailable": "The model could not answer right now. Please try again.",
}


class LLMError(Exception):
    """A failure whose message is safe to show to the user."""

    def __init__(self, code: str):
        super().__init__(MESSAGES[code])
        self.code = code


class GeminiLLM:
    def __init__(self, api_key: str, model_name: str, client=None):
        self.model_name = model_name
        self._api_key = api_key
        self._client = client

    def _connect(self):
        if self._client is None:
            if not self._api_key:
                raise LLMError("llm_not_configured")
            from google import genai
            from google.genai import types

            self._client = genai.Client(
                api_key=self._api_key, http_options=types.HttpOptions(timeout=TIMEOUT_MS)
            )
        return self._client

    def stream(self, system: str, prompt: str, temperature: float) -> Iterator[str]:
        """Yield the answer in pieces as the model writes it."""
        try:
            from google.genai import types

            response = self._connect().models.generate_content_stream(
                model=self.model_name,
                contents=prompt,
                config=types.GenerateContentConfig(
                    system_instruction=system, temperature=temperature
                ),
            )
            for part in response:
                if part.text:
                    yield part.text
        except LLMError:
            raise
        except Exception as exc:
            status = getattr(exc, "code", None)
            # Only the type and status are logged: library messages can echo request details.
            logger.error("language model call failed: %s (status %s)", type(exc).__name__, status)
            code = "llm_busy" if status in BUSY_STATUSES else "llm_unavailable"
            raise LLMError(code) from None


def get_llm() -> GeminiLLM:
    if settings.LLM_PROVIDER != "gemini":
        logger.error("unknown LLM_PROVIDER %r", settings.LLM_PROVIDER)
        raise LLMError("llm_not_configured")
    return GeminiLLM(settings.GEMINI_API_KEY, settings.GEMINI_MODEL)
