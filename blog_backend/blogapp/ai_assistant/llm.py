from functools import lru_cache

from django.conf import settings
from langchain_ollama import ChatOllama, OllamaEmbeddings


@lru_cache(maxsize=1)
def get_embeddings():
    """Model that converts text into numbers (vectors). Created once and reused repeatedly."""
    return OllamaEmbeddings(
        model=settings.OLLAMA_EMBED_MODEL,
        base_url=settings.OLLAMA_BASE_URL,
    )


def get_llm(temperature: float = 0.2, streaming: bool = True):
    """
    Chat model. Lower temperature = more stable answers that stay close to the context.
    Use temperature=0 for judge tasks like grading or routing (same decision every time).
    """
    return ChatOllama(
        model=settings.OLLAMA_CHAT_MODEL,
        base_url=settings.OLLAMA_BASE_URL,
        temperature=temperature,
        num_ctx=4096,        # context window: max tokens the model sees at once
        streaming=streaming,
        keep_alive="10m",    # keep model in memory for 10 min so it does not reload on every request
    )