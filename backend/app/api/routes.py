from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import asc, desc, select
from sqlalchemy.orm import Session
from app.core.security import AuthenticatedPrincipal, require_admin
from app.database.session import get_db
from app.models.models import (
    Conversation,
    Document,
    EligibilityAssessment,
    Feedback,
    IngestionJob,
    Message,
    QueryLog,
    Scheme,
    SchemeEligibilityRule,
)
from app.eligibility.engine import evaluate_scheme_eligibility
from app.nlp.pipeline import analyze_query
from app.schemas.contracts import (
    ConversationCreateRequest,
    EligibilityCheckRequest,
    FeedbackCreateRequest,
    NlpAnalyzeRequest,
)

api_router = APIRouter(prefix="/api")


@api_router.post("/nlp/analyze")
def analyze_nlp_query(payload: NlpAnalyzeRequest):
    out = analyze_query(payload.text, payload.language_hint)
    return {
        "original_text": out.original_text,
        "normalized_text": out.normalized_text,
        "detected_language": out.detected_language,
        "language_confidence": out.language_confidence,
        "intent": out.intent,
        "intent_confidence": out.intent_confidence,
        "domain": out.domain,
        "domain_confidence": out.domain_confidence,
        "target_pipelines": out.target_pipelines,
        "entities": out.entities,
        "domain_scores": out.domain_scores,
    }


@api_router.get("/schemes")
def list_schemes(
    level: str | None = None,
    search: str | None = None,
    limit: int = Query(default=20, ge=1, le=50),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    rows = db.execute(select(Scheme).order_by(asc(Scheme.id))).scalars().all()
    active_rules = (
        db.execute(select(SchemeEligibilityRule).where(SchemeEligibilityRule.is_active.is_(True)))
        .scalars()
        .all()
    )
    rule_by_scheme = {r.scheme_id: r for r in active_rules}

    q = (search or "").strip().lower()
    filtered = []
    for item in rows:
        if level and level != "All" and item.level.lower() != level.lower():
            continue
        if q and not (
            q in item.name.lower()
            or q in item.short_name.lower()
            or q in item.summary.lower()
            or q in item.ministry_or_dept.lower()
        ):
            continue
        rule = rule_by_scheme.get(item.id)
        filtered.append(
            {
                "id": item.id,
                "slug": item.slug,
                "name": item.name,
                "shortName": item.short_name,
                "level": item.level,
                "state": item.state,
                "ministryOrDept": item.ministry_or_dept,
                "summary": item.summary,
                "benefits": item.benefits,
                "applicationProcess": item.application_process,
                "requiredDocuments": item.required_documents,
                "requiredEligibilityFields": rule.required_fields if rule else [],
                "officialUrl": item.official_url,
                "ruleVersion": item.rule_version,
                "lastVerifiedDate": item.last_verified_date,
                "verificationStatus": item.verification_status,
            }
        )

    return {
        "total": len(filtered),
        "limit": limit,
        "offset": offset,
        "schemes": filtered[offset : offset + limit],
    }


@api_router.post("/schemes/check-eligibility")
def check_scheme_eligibility(payload: EligibilityCheckRequest, db: Session = Depends(get_db)):
    scheme = db.execute(select(Scheme).where(Scheme.slug == payload.scheme_slug)).scalar_one_or_none()
    if not scheme:
        raise HTTPException(status_code=404, detail="Government scheme not found.")

    rule = db.execute(
        select(SchemeEligibilityRule).where(
            SchemeEligibilityRule.scheme_id == scheme.id,
            SchemeEligibilityRule.is_active.is_(True),
        )
    ).scalar_one_or_none()
    if not rule:
        raise HTTPException(status_code=500, detail="No active eligibility rules found for scheme.")

    evaluation = evaluate_scheme_eligibility(
        scheme_id=scheme.id,
        scheme_slug=scheme.slug,
        scheme_name=scheme.name,
        official_url=scheme.official_url,
        rule_version=rule.rule_version,
        last_verified_date=rule.verified_at or scheme.last_verified_date,
        verification_status=scheme.verification_status,
        required_fields=rule.required_fields or [],
        inclusion_rules=rule.inclusion_rules or [],
        exclusion_rules=rule.exclusion_rules or [],
        raw_profile=payload.profile,
    )

    record = EligibilityAssessment(
        scheme_id=scheme.id,
        submitted_profile=evaluation.sanitized_profile,
        outcome=evaluation.outcome,
        matched_rules=evaluation.matched_criteria,
        failed_rules=evaluation.failed_criteria,
        missing_fields=evaluation.missing_fields,
        explanation=evaluation.explanation,
        rule_version=evaluation.rule_version,
    )
    db.add(record)
    db.commit()
    db.refresh(record)

    return {
        "assessment_id": record.id,
        "scheme_id": evaluation.scheme_id,
        "scheme_slug": evaluation.scheme_slug,
        "scheme_name": evaluation.scheme_name,
        "outcome": evaluation.outcome,
        "explanation": evaluation.explanation,
        "matched_criteria": evaluation.matched_criteria,
        "failed_criteria": evaluation.failed_criteria,
        "missing_fields": evaluation.missing_fields,
        "rule_version": evaluation.rule_version,
        "last_verified_date": evaluation.last_verified_date,
        "official_source_url": evaluation.official_source_url,
        "requires_verification": evaluation.requires_verification,
    }


@api_router.get("/schemes/{scheme_id}")
def get_scheme_detail(scheme_id: str, db: Session = Depends(get_db)):
    if scheme_id.isdigit():
        stmt = select(Scheme).where(Scheme.id == int(scheme_id))
    else:
        stmt = select(Scheme).where(Scheme.slug == scheme_id)
    item = db.execute(stmt).scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=404, detail="Government scheme not found.")

    rule = db.execute(
        select(SchemeEligibilityRule).where(
            SchemeEligibilityRule.scheme_id == item.id,
            SchemeEligibilityRule.is_active.is_(True),
        )
    ).scalar_one_or_none()

    return {
        "scheme": {
            "id": item.id,
            "slug": item.slug,
            "name": item.name,
            "shortName": item.short_name,
            "level": item.level,
            "state": item.state,
            "ministryOrDept": item.ministry_or_dept,
            "summary": item.summary,
            "benefits": item.benefits,
            "applicationProcess": item.application_process,
            "requiredDocuments": item.required_documents,
            "requiredEligibilityFields": rule.required_fields if rule else [],
            "officialUrl": item.official_url,
            "ruleVersion": item.rule_version,
            "lastVerifiedDate": item.last_verified_date,
            "verificationStatus": item.verification_status,
        }
    }


@api_router.post("/conversations", status_code=201)
def create_conversation(payload: ConversationCreateRequest, db: Session = Depends(get_db)):
    conv = Conversation(
        session_token=payload.session_token,
        title=payload.title or "New Advisory Session",
        language=payload.language,
    )
    db.add(conv)
    db.commit()
    db.refresh(conv)
    return {"conversation": {"id": conv.id, "title": conv.title, "language": conv.language}}


@api_router.post("/feedback", status_code=201)
def submit_feedback(payload: FeedbackCreateRequest, db: Session = Depends(get_db)):
    msg = db.execute(select(Message).where(Message.id == payload.message_id)).scalar_one_or_none()
    if not msg:
        raise HTTPException(status_code=404, detail="Referenced message not found.")
    entry = Feedback(
        message_id=payload.message_id,
        helpful=payload.helpful,
        rating=payload.rating,
        category=payload.category,
        comment=payload.comment,
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return {"id": entry.id, "status": "recorded"}


@api_router.get("/documents")
def list_documents(
    domain: str | None = None,
    limit: int = Query(default=25, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    _admin: AuthenticatedPrincipal = Depends(require_admin),
    db: Session = Depends(get_db),
):
    stmt = select(Document).order_by(desc(Document.created_at)).limit(limit).offset(offset)
    if domain in {"agriculture", "schemes", "livestock"}:
        stmt = stmt.where(Document.domain == domain)
    docs = db.execute(stmt).scalars().all()
    return {"documents": docs, "limit": limit, "offset": offset}


@api_router.get("/knowledge/status")
def knowledge_status(
    _admin: AuthenticatedPrincipal = Depends(require_admin),
    db: Session = Depends(get_db),
):
    docs = db.execute(select(Document)).scalars().all()
    jobs = (
        db.execute(select(IngestionJob).order_by(desc(IngestionJob.started_at)).limit(15))
        .scalars()
        .all()
    )
    domain_stats = []
    for dom in ("agriculture", "schemes", "livestock"):
        dom_docs = [d for d in docs if d.domain == dom]
        domain_stats.append(
            {
                "domain": dom,
                "documents_indexed": sum(1 for d in dom_docs if d.status == "indexed"),
                "documents_failed": sum(1 for d in dom_docs if d.status == "failed"),
                "chunks_indexed": sum(d.chunk_count for d in dom_docs if d.status == "indexed"),
            }
        )
    return {"domains": domain_stats, "recent_jobs": jobs}


@api_router.get("/analytics")
def analytics_summary(
    _admin: AuthenticatedPrincipal = Depends(require_admin),
    db: Session = Depends(get_db),
):
    logs = db.execute(select(QueryLog)).scalars().all()
    fb = db.execute(select(Feedback)).scalars().all()
    total = len(logs)
    avg_latency = round(sum(l.total_latency_ms for l in logs) / total) if total else 0
    helpful_rate = round(sum(1 for f in fb if f.helpful) / len(fb), 3) if fb else None
    breakdown: dict[str, int] = {}
    for log in logs:
        breakdown[log.detected_domain] = breakdown.get(log.detected_domain, 0) + 1
    return {
        "total_queries": total,
        "insufficient_evidence_count": sum(1 for l in logs if l.insufficient_evidence),
        "avg_latency_ms": avg_latency,
        "helpful_feedback_rate": helpful_rate,
        "domain_breakdown": breakdown,
    }
