"""Three isolated domain RAG pipelines (Python FastAPI parity)."""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Literal

RagDomain = Literal["agriculture", "schemes", "livestock"]

VET_RED_FLAG_DISEASES = {
    "Mastitis",
    "Foot and Mouth Disease (FMD)",
    "Hemorrhagic Septicemia (HS)",
    "Black Quarter (BQ)",
    "Brucellosis",
    "Lumpy Skin Disease (LSD)",
    "Bloat / Tympany",
    "Milk Fever",
}

VET_RED_FLAG_RE = re.compile(
    r"\b(antibiotic|injection|medicine|dosage|bloat|bleeding|mastitis|swollen udder|clots in milk|fever)\b"
    r"|పొదుగు వాపు|జ్వరం|గాలికుంటు|గొంతువాపు",
    flags=re.IGNORECASE,
)


@dataclass
class DomainGuardrailAssessment:
    domain: RagDomain
    veterinary_alert_required: bool = False
    safety_notes: list[str] = field(default_factory=list)


def evaluate_domain_guardrails(
    domain: RagDomain,
    query: str,
    entities: dict[str, list[str]] | None = None,
) -> DomainGuardrailAssessment:
    entities = entities or {}
    notes: list[str] = []
    vet_alert = False

    if domain == "agriculture":
        if entities.get("pest") or entities.get("disease") or re.search(r"spray|pesticide|fungicide|dosage", query, re.I):
            notes.append(
                "Verify Economic Threshold Levels (ETL) and recommended label dosage with your local Krishi Vigyan Kendra (KVK) before chemical sprays."
            )
    elif domain == "schemes":
        if re.search(r"annadata|rythu|andhra pradesh", query, re.I):
            notes.append(
                "Confirm current-year Andhra Pradesh Government Orders (GOs) at your local Rythu Seva Kendra (RSK) or https://apagrisnet.gov.in."
            )
    elif domain == "livestock":
        diseases = set(entities.get("disease", []))
        if (diseases & VET_RED_FLAG_DISEASES) or entities.get("symptoms") or VET_RED_FLAG_RE.search(query):
            vet_alert = True
            notes.append(
                "VETERINARY SAFETY GUARDRAIL: Consult a registered veterinarian or Government Veterinary Hospital immediately. Do not self-prescribe unverified antibiotics or injections."
            )

    return DomainGuardrailAssessment(
        domain=domain,
        veterinary_alert_required=vet_alert,
        safety_notes=notes,
    )
