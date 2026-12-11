from typing import Any, Literal
from pydantic import BaseModel, Field

SupportedLanguage = Literal["en", "te", "auto"]
ResolvedLanguage = Literal["en", "te"]
AdvisoryDomain = Literal["agriculture", "schemes", "livestock", "mixed", "out_of_domain"]
RagPipelineDomain = Literal["agriculture", "schemes", "livestock"]
EligibilityOutcome = Literal["Eligible", "Not eligible", "Needs more information"]


class ConversationCreateRequest(BaseModel):
    session_token: str = Field(..., min_length=8, max_length=128)
    title: str | None = Field(default="New Advisory Session", max_length=200)
    language: SupportedLanguage = "en"


class FeedbackCreateRequest(BaseModel):
    message_id: int = Field(..., gt=0)
    helpful: bool
    rating: int | None = Field(default=None, ge=1, le=5)
    category: str | None = Field(default=None, max_length=64)
    comment: str | None = Field(default=None, max_length=1000)


class NlpAnalyzeRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=2000)
    language_hint: SupportedLanguage | None = "auto"


class ChatRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=2000)
    language: SupportedLanguage = "auto"
    conversation_id: int | None = None
    session_token: str | None = None
    input_mode: Literal["text", "voice"] = "text"
    farmer_profile: dict[str, Any] | None = None


class EligibilityCheckRequest(BaseModel):
    scheme_slug: str = Field(..., min_length=2, max_length=128)
    profile: dict[str, Any] = Field(default_factory=dict)


class VoiceSynthesizeRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=1200)
    language: ResolvedLanguage = "en"
    voice: str | None = None
    speed: float | None = Field(default=1.0, ge=0.5, le=2.0)


class RetrievalTestRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=1000)
    domain: RagPipelineDomain
    top_k: int = Field(default=5, ge=1, le=20)
