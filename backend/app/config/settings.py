from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_env: str = "development"
    app_host: str = "0.0.0.0"
    app_port: int = 8000
    cors_allowed_origins: str = "http://localhost:3000,http://localhost:5173"
    jwt_secret_key: str = ""
    admin_emails: str = ""

    # PostgreSQL
    postgres_host: str = "localhost"
    postgres_port: int = 5432
    postgres_db: str = "agriguide"
    postgres_user: str = "agriguide_user"
    postgres_password: str = ""

    # Qdrant
    qdrant_url: str = "http://localhost:6333"
    qdrant_api_key: str = ""
    qdrant_collection_agriculture: str = "agriguide_agriculture"
    qdrant_collection_schemes: str = "agriguide_schemes"
    qdrant_collection_livestock: str = "agriguide_livestock"

    # Gemini
    gemini_api_key: str = ""
    gemini_model: str = "gemini-4-hydrogen"

    # Embeddings & Chunking
    embedding_model_name: str = "intfloat/multilingual-e5-base"
    chunk_size_tokens: int = 450
    chunk_overlap_tokens: int = 80

    # Vachana AI Speech Services
    vachana_api_key_id: str = ""
    vachana_stt_url: str = "https://api.vachana.ai/stt/v3"
    vachana_tts_url: str = "https://api.vachana.ai/api/v1/tts/inference"
    vachana_stt_model: str = "prisma-v3.0"
    vachana_tts_model: str = "timbre-v2.5"
    vachana_default_tts_voice: str = "Nalini"
    vachana_telugu_tts_voice: str = "Nalini"
    vachana_default_tts_language: str = "en-IN"
    vachana_telugu_language_code: str = "te-IN"
    vachana_tts_speed: float = 1.0
    vachana_audio_sample_rate: int = 48000
    vachana_audio_channels: int = 1
    vachana_audio_sample_width: int = 2
    vachana_audio_encoding: str = "linear_pcm"
    vachana_audio_container: str = "mp3"
    vachana_max_tts_chars: int = 1200

    max_upload_mb: int = 15

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_allowed_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
