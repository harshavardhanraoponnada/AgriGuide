"""Deterministic Government Scheme Eligibility Engine (Python FastAPI parity)."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Literal

EligibilityOutcome = Literal["Eligible", "Not eligible", "Needs more information"]


@dataclass
class EligibilityEvaluation:
    scheme_id: int
    scheme_slug: str
    scheme_name: str
    outcome: EligibilityOutcome
    explanation: str
    matched_criteria: list[str]
    failed_criteria: list[str]
    missing_fields: list[str]
    rule_version: str
    last_verified_date: str
    official_source_url: str
    requires_verification: bool
    sanitized_profile: dict[str, Any]


def _coerce_value(raw: Any, field_type: str) -> Any:
    if raw is None:
        return None
    if field_type == "boolean":
        if isinstance(raw, bool):
            return raw
        if isinstance(raw, str):
            norm = raw.strip().lower()
            if norm in {"true", "yes", "1"}:
                return True
            if norm in {"false", "no", "0"}:
                return False
        return None
    if field_type == "number":
        if isinstance(raw, (int, float)) and not isinstance(raw, bool):
            return float(raw)
        if isinstance(raw, str) and raw.strip():
            try:
                return float(raw.strip())
            except ValueError:
                return None
        return None
    if isinstance(raw, str) and raw.strip():
        return raw.strip()
    return None


def _compare_rule(actual: Any, operator: str, expected: Any) -> bool:
    if operator == "eq":
        if isinstance(actual, str) and isinstance(expected, str):
            return actual.strip().lower() == expected.strip().lower()
        return actual == expected
    if operator == "neq":
        if isinstance(actual, str) and isinstance(expected, str):
            return actual.strip().lower() != expected.strip().lower()
        return actual != expected
    if operator == "lte":
        return isinstance(actual, (int, float)) and isinstance(expected, (int, float)) and actual <= expected
    if operator == "gte":
        return isinstance(actual, (int, float)) and isinstance(expected, (int, float)) and actual >= expected
    if operator == "lt":
        return isinstance(actual, (int, float)) and isinstance(expected, (int, float)) and actual < expected
    if operator == "gt":
        return isinstance(actual, (int, float)) and isinstance(expected, (int, float)) and actual > expected
    if operator == "in":
        if not isinstance(expected, list):
            return False
        if isinstance(actual, str):
            lower_actual = actual.strip().lower()
            return any(str(item).strip().lower() == lower_actual for item in expected)
        return actual in expected
    return False


def sanitize_profile(
    raw_profile: dict[str, Any],
    required_fields: list[dict[str, Any]],
) -> dict[str, Any]:
    sanitized: dict[str, Any] = {}
    for field in required_fields:
        key = field["key"]
        if key not in raw_profile:
            continue
        coerced = _coerce_value(raw_profile[key], field["type"])
        if coerced is None:
            continue
        options = field.get("options")
        if field["type"] == "select" and isinstance(options, list) and options:
            matched = next((opt for opt in options if str(opt).lower() == str(coerced).lower()), None)
            if matched is not None:
                sanitized[key] = matched
        else:
            sanitized[key] = coerced
    return sanitized


def evaluate_scheme_eligibility(
    *,
    scheme_id: int,
    scheme_slug: str,
    scheme_name: str,
    official_url: str,
    rule_version: str,
    last_verified_date: str,
    verification_status: str,
    required_fields: list[dict[str, Any]],
    inclusion_rules: list[dict[str, Any]],
    exclusion_rules: list[dict[str, Any]],
    raw_profile: dict[str, Any] | None = None,
) -> EligibilityEvaluation:
    sanitized = sanitize_profile(raw_profile or {}, required_fields)
    matched: list[str] = []
    failed: list[str] = []
    missing_labels: list[str] = []

    for field in required_fields:
        if field["key"] not in sanitized:
            missing_labels.append(field["label"])

    for rule in inclusion_rules:
        val = sanitized.get(rule["field"])
        if val is None:
            continue
        if _compare_rule(val, rule["operator"], rule["value"]):
            matched.append(rule["description"])
        else:
            failed.append(rule["description"])

    for rule in exclusion_rules:
        val = sanitized.get(rule["field"])
        if val is None:
            continue
        if _compare_rule(val, rule["operator"], rule["value"]):
            failed.append(f"Exclusion triggered: {rule['description']}")
        else:
            matched.append(f"No exclusion: {rule['description']}")

    if failed:
        outcome: EligibilityOutcome = "Not eligible"
    elif missing_labels:
        outcome = "Needs more information"
    else:
        outcome = "Eligible"

    requires_verification = verification_status == "requires_verification"
    parts: list[str] = []
    if outcome == "Eligible":
        parts.append(
            f"Based on the details provided, the applicant meets all {len(matched)} checked rule criteria for {scheme_name} (Rule v{rule_version}, verified {last_verified_date})."
        )
        parts.append("Final sanction remains subject to official document verification and portal enrollment.")
    elif outcome == "Not eligible":
        parts.append(
            f"Based on the structured eligibility rules for {scheme_name} (Rule v{rule_version}), the applicant is currently not eligible because mandatory criteria or exclusion rules were not satisfied."
        )
    else:
        parts.append(
            f"Cannot determine final eligibility for {scheme_name} yet because {len(missing_labels)} required detail(s) are missing. Provide the remaining information to complete the deterministic rule evaluation."
        )

    if requires_verification:
        parts.append(
            f"Note: State scheme operational rules and payout schedules can vary by fiscal year; confirm current Government Orders (GOs) on {official_url} or at your local Rythu Seva Kendra (RSK)."
        )

    return EligibilityEvaluation(
        scheme_id=scheme_id,
        scheme_slug=scheme_slug,
        scheme_name=scheme_name,
        outcome=outcome,
        explanation=" ".join(parts),
        matched_criteria=matched,
        failed_criteria=failed,
        missing_fields=missing_labels,
        rule_version=rule_version,
        last_verified_date=last_verified_date,
        official_source_url=official_url,
        requires_verification=requires_verification,
        sanitized_profile=sanitized,
    )
