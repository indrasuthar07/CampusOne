"""Thin adapter over google-genai for pinned embeddings and structured generation."""

from google import genai
from google.genai import types
from pydantic import BaseModel

from app.config import Settings

CHAT_MODEL = "gemini-2.5-flash"
EMBEDDING_MODEL = "gemini-embedding-001"
EMBEDDING_DIMENSIONS = 3072
DEFAULT_EMBEDDING_PROFILE_ID = "40000000-0000-4000-8000-000000000001"


def _client(settings: Settings | None = None) -> genai.Client:
    resolved = settings or Settings()
    if not resolved.gemini_api_key:
        raise RuntimeError("GEMINI_API_KEY is not configured")
    return genai.Client(
        api_key=resolved.gemini_api_key, http_options=types.HttpOptions(timeout=45000)
    )


def embed_texts(
    texts: list[str],
    *,
    task_type: str = "RETRIEVAL_DOCUMENT",
    settings: Settings | None = None,
) -> list[list[float]]:
    """Embed a list of texts using the pinned Gemini embedding model."""
    if not texts:
        return []
    client = _client(settings)
    vectors: list[list[float]] = []
    # Batch in chunks of 32 to stay well within request limits.
    for start in range(0, len(texts), 32):
        batch = texts[start : start + 32]
        result = client.models.embed_content(
            model=EMBEDDING_MODEL,
            contents=batch,
            config=types.EmbedContentConfig(
                task_type=task_type,
                output_dimensionality=EMBEDDING_DIMENSIONS,
            ),
        )
        for item in result.embeddings:
            values = list(item.values)
            if len(values) != EMBEDDING_DIMENSIONS:
                raise RuntimeError(
                    f"Expected {EMBEDDING_DIMENSIONS} embedding dims, got {len(values)}"
                )
            vectors.append(values)
    return vectors


def generate_structured[T: BaseModel](
    prompt: str,
    *,
    response_schema: type[T],
    system_instruction: str,
    temperature: float = 0.2,
    settings: Settings | None = None,
) -> T:
    """Call Gemini and parse directly into a validated Pydantic model."""
    client = _client(settings)
    response = client.models.generate_content(
        model=CHAT_MODEL,
        contents=prompt,
        config=types.GenerateContentConfig(
            system_instruction=system_instruction,
            temperature=temperature,
            response_mime_type="application/json",
            response_schema=response_schema,
        ),
    )
    if response.parsed is not None and isinstance(response.parsed, response_schema):
        return response.parsed
    if not response.text:
        raise RuntimeError("Empty response from Gemini")
    return response_schema.model_validate_json(response.text)
