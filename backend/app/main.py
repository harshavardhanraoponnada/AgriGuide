from datetime import datetime, timezone
import shutil
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from app.api.routes import api_router
from app.config.settings import get_settings
from app.core.rate_limit import SlidingWindowRateLimitMiddleware

settings = get_settings()

app = FastAPI(
    title="AgriGuide Advisory API",
    description="Multilingual, voice-enabled agricultural advisory backend with independent NLP, three domain RAG pipelines, deterministic scheme eligibility engine, Gemini synthesis, and Vachana AI speech services.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)
app.add_middleware(SlidingWindowRateLimitMiddleware, max_requests=120, window_seconds=60)
app.include_router(api_router)


@app.exception_handler(Exception)
async def unhandled_exception_handler(_request: Request, _exc: Exception):
    return JSONResponse(
        status_code=500,
        content={"error": "An unexpected server error occurred."},
    )


@app.get("/api/health")
async def health_check():
    vachana_configured = bool(settings.vachana_api_key_id)
    ffmpeg_available = shutil.which("ffmpeg") is not None
    return {
        "status": "ok",
        "service": "AgriGuide Advisory API",
        "version": "1.0.0",
        "phase": "Phase 11 — Production Release & Documentation",
        "runtime": "python-fastapi",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "capabilities": {
            "database_configured": bool(settings.postgres_host and settings.postgres_db),
            "gemini_configured": bool(settings.gemini_api_key),
            "vachana_configured": vachana_configured,
            "qdrant_configured": bool(settings.qdrant_url),
            "ffmpeg_available": ffmpeg_available,
        },
        "supported_languages": [
            {
                "code": "en",
                "label": "English",
                "text_supported": True,
                "stt_verified": vachana_configured,
                "tts_verified": vachana_configured and ffmpeg_available,
            },
            {
                "code": "te",
                "label": "Telugu (తెలుగు)",
                "text_supported": True,
                "stt_verified": vachana_configured,
                "tts_verified": vachana_configured and ffmpeg_available,
            },
        ],
        "rag_domains": ["agriculture", "schemes", "livestock"],
    }
