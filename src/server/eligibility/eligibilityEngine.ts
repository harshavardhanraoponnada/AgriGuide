import type { EligibilityAssessmentResult, EligibilityOutcome, ExtractedEntities } from '../../types/api.ts';

export interface EligibilityFieldDefinition {
  key: string;
  label: string;
  type: 'select' | 'number' | 'boolean';
  options?: string[];
  helper?: string;
}

export interface InclusionRuleDefinition {
  field: string;
  operator: 'eq' | 'neq' | 'lte' | 'gte' | 'lt' | 'gt' | 'in';
  value: string | number | boolean | string[];
  description: string;
}

export interface ExclusionRuleDefinition {
  field: string;
  operator: 'eq' | 'in' | 'gte' | 'gt' | 'lte' | 'lt';
  value: string | number | boolean | string[];
  description: string;
}

export interface SchemeRuleContext {
  schemeId: number;
  schemeSlug: string;
  schemeName: string;
  officialUrl: string;
  ruleVersion: string;
  lastVerifiedDate: string;
  verificationStatus: 'verified' | 'requires_verification' | string;
  requiredFields: EligibilityFieldDefinition[];
  inclusionRules: InclusionRuleDefinition[];
  exclusionRules: ExclusionRuleDefinition[];
}

export interface DeterministicEligibilityOutput {
  assessment: EligibilityAssessmentResult;
  sanitizedProfile: Record<string, string | number | boolean>;
  missingFieldKeys: string[];
}

function coerceFieldValue(
  raw: unknown,
  fieldType: EligibilityFieldDefinition['type'],
): string | number | boolean | undefined {
  if (raw === undefined || raw === null) return undefined;

  if (fieldType === 'boolean') {
    if (typeof raw === 'boolean') return raw;
    if (typeof raw === 'string') {
      const normalized = raw.trim().toLowerCase();
      if (['true', 'yes', '1'].includes(normalized)) return true;
      if (['false', 'no', '0'].includes(normalized)) return false;
    }
    return undefined;
  }

  if (fieldType === 'number') {
    if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
    if (typeof raw === 'string' && raw.trim() !== '') {
      const parsed = Number(raw.trim());
      if (Number.isFinite(parsed)) return parsed;
    }
    return undefined;
  }

  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }

  return undefined;
}

function compareRule(
  actual: string | number | boolean,
  operator: InclusionRuleDefinition['operator'],
  expected: string | number | boolean | string[],
): boolean {
  switch (operator) {
    case 'eq':
      if (typeof actual === 'string' && typeof expected === 'string') {
        return actual.trim().toLowerCase() === expected.trim().toLowerCase();
      }
      return actual === expected;
    case 'neq':
      if (typeof actual === 'string' && typeof expected === 'string') {
        return actual.trim().toLowerCase() !== expected.trim().toLowerCase();
      }
      return actual !== expected;
    case 'lte':
      return typeof actual === 'number' && typeof expected === 'number' && actual <= expected;
    case 'gte':
      return typeof actual === 'number' && typeof expected === 'number' && actual >= expected;
    case 'lt':
      return typeof actual === 'number' && typeof expected === 'number' && actual < expected;
    case 'gt':
      return typeof actual === 'number' && typeof expected === 'number' && actual > expected;
    case 'in':
      if (!Array.isArray(expected)) return false;
      if (typeof actual === 'string') {
        const lowerActual = actual.trim().toLowerCase();
        return expected.some((v) => String(v).trim().toLowerCase() === lowerActual);
      }
      return expected.includes(String(actual));
    default:
      return false;
  }
}

/**
 * Strips any unrecognized or sensitive PII fields (e.g., Aadhaar, phone, bank account)
 * so only schema-declared eligibility attributes are evaluated and persisted.
 */
export function sanitizeEligibilityProfile(
  rawProfile: Record<string, unknown>,
  requiredFields: EligibilityFieldDefinition[],
): Record<string, string | number | boolean> {
  const sanitized: Record<string, string | number | boolean> = {};
  for (const field of requiredFields) {
    if (!Object.prototype.hasOwnProperty.call(rawProfile, field.key)) continue;
    const coerced = coerceFieldValue(rawProfile[field.key], field.type);
    if (coerced !== undefined) {
      if (field.type === 'select' && field.options && field.options.length > 0) {
        const matchedOption = field.options.find(
          (opt) => opt.toLowerCase() === String(coerced).toLowerCase(),
        );
        if (matchedOption) {
          sanitized[field.key] = matchedOption;
        }
      } else {
        sanitized[field.key] = coerced;
      }
    }
  }
  return sanitized;
}

/**
 * Deterministic Government Scheme Eligibility Engine (zero LLM dependency).
 * Evaluates structured inclusion and exclusion criteria strictly against verified rules.
 */
export function evaluateSchemeEligibility(
  context: SchemeRuleContext,
  rawProfile: Record<string, unknown> = {},
): DeterministicEligibilityOutput {
  const sanitizedProfile = sanitizeEligibilityProfile(rawProfile, context.requiredFields);
  const matchedCriteria: string[] = [];
  const failedCriteria: string[] = [];
  const missingFieldLabels: string[] = [];
  const missingFieldKeys: string[] = [];

  for (const field of context.requiredFields) {
    if (sanitizedProfile[field.key] === undefined) {
      missingFieldKeys.push(field.key);
      missingFieldLabels.push(field.label);
    }
  }

  // 1. Evaluate inclusion rules for provided fields
  for (const rule of context.inclusionRules) {
    const value = sanitizedProfile[rule.field];
    if (value === undefined) continue;
    if (compareRule(value, rule.operator, rule.value)) {
      matchedCriteria.push(rule.description);
    } else {
      failedCriteria.push(rule.description);
    }
  }

  // 2. Evaluate exclusion rules for provided fields
  for (const rule of context.exclusionRules) {
    const value = sanitizedProfile[rule.field];
    if (value === undefined) continue;
    if (compareRule(value, rule.operator, rule.value)) {
      failedCriteria.push(`Exclusion triggered: ${rule.description}`);
    } else {
      matchedCriteria.push(`No exclusion: ${rule.description}`);
    }
  }

  // 3. Determine deterministic outcome:
  // Any failed inclusion or triggered exclusion immediately yields 'Not eligible'.
  // Otherwise, any missing required field yields 'Needs more information'.
  // Only when all required fields are present and all rules pass is outcome 'Eligible'.
  let outcome: EligibilityOutcome;
  if (failedCriteria.length > 0) {
    outcome = 'Not eligible';
  } else if (missingFieldKeys.length > 0) {
    outcome = 'Needs more information';
  } else {
    outcome = 'Eligible';
  }

  const requiresVerification = context.verificationStatus === 'requires_verification';
  const explanationParts: string[] = [];

  if (outcome === 'Eligible') {
    explanationParts.push(
      `Based on the details provided, the applicant meets all ${matchedCriteria.length} checked rule criteria for ${context.schemeName} (Rule v${context.ruleVersion}, verified ${context.lastVerifiedDate}).`,
    );
    explanationParts.push(
      'Final sanction remains subject to official document verification and portal enrollment.',
    );
  } else if (outcome === 'Not eligible') {
    explanationParts.push(
      `Based on the structured eligibility rules for ${context.schemeName} (Rule v${context.ruleVersion}), the applicant is currently not eligible because ${failedCriteria.length === 1 ? 'a mandatory criterion or exclusion rule was not satisfied' : `${failedCriteria.length} criteria or exclusion rules were not satisfied`}.`,
    );
  } else {
    explanationParts.push(
      `Cannot determine final eligibility for ${context.schemeName} yet because ${missingFieldKeys.length} required detail${missingFieldKeys.length === 1 ? ' is' : 's are'} missing. Provide the remaining information to complete the deterministic rule evaluation.`,
    );
  }

  if (requiresVerification) {
    explanationParts.push(
      `Note: State scheme operational rules and payout schedules can vary by fiscal year; confirm current Government Orders (GOs) on ${context.officialUrl} or at your local Rythu Seva Kendra (RSK).`,
    );
  }

  return {
    assessment: {
      scheme_id: context.schemeId,
      scheme_slug: context.schemeSlug,
      scheme_name: context.schemeName,
      outcome,
      explanation: explanationParts.join(' '),
      matched_criteria: matchedCriteria,
      failed_criteria: failedCriteria,
      missing_fields: missingFieldLabels,
      rule_version: context.ruleVersion,
      last_verified_date: context.lastVerifiedDate,
      official_source_url: context.officialUrl,
      requires_verification: requiresVerification,
    },
    sanitizedProfile,
    missingFieldKeys,
  };
}

/**
 * Extracts deterministic scheme slug and partial farmer profile attributes from
 * natural-language queries + independent NLP entities (used by Phase 8 chat orchestration).
 */
export function inferSchemeAndProfileFromText(
  query: string,
  entities: ExtractedEntities = {},
): { schemeSlug: string | null; partialProfile: Record<string, string | number | boolean> } {
  const lower = query.toLowerCase();
  const schemeNames = (entities.scheme_name ?? []).map((s) => s.toLowerCase());

  let schemeSlug: string | null = null;
  if (schemeNames.some((s) => s.includes('pm-kisan') || s.includes('pm kisan')) || /pm[-\s]?kisan|పిఎం\s*కిసాన్|పీఎం\s*కిసాన్/i.test(lower)) {
    schemeSlug = 'pm-kisan';
  } else if (schemeNames.some((s) => s.includes('pmfby') || s.includes('fasal bima')) || /pmfby|fasal bima|పంట బీమా/i.test(lower)) {
    schemeSlug = 'pmfby';
  } else if (schemeNames.some((s) => s.includes('aif') || s.includes('infrastructure fund')) || /\baif\b|agriculture infrastructure fund/i.test(lower)) {
    schemeSlug = 'aif';
  } else if (
    schemeNames.some((s) => s.includes('annadata') || s.includes('rythu')) ||
    /annadata|sukhibhava|అన్నదాత|సుఖీభవ/i.test(lower)
  ) {
    schemeSlug = 'ap-annadata-sukhibhava';
  }

  const partialProfile: Record<string, string | number | boolean> = {};

  if (/andhra pradesh|\bap\b|ఆంధ్రప్రదేశ్|guntur|krishna|prakasam|nellore|kurnool|anantapur|chittoor|east godavari|west godavari|visakhapatnam/i.test(lower)) {
    partialProfile['state'] = 'Andhra Pradesh';
  } else if (/telangana|తెలంగాణ/i.test(lower)) {
    partialProfile['state'] = 'Telangana';
  }

  if (/\b(\d+(\.\d+)?)\s*(acres?|hectares?|ఎకరాలు|ఎకరా)\b/i.test(lower) || /own land|landholding|cultivable land|pattadar/i.test(lower)) {
    partialProfile['owns_cultivable_land'] = true;
  } else if (/landless|no land|do not own land|tenant farmer only/i.test(lower)) {
    partialProfile['owns_cultivable_land'] = false;
  }

  if (
    /not an? income[\s-]?tax|do not pay income[\s-]?tax|don'?t pay income[\s-]?tax|no income[\s-]?tax|non[\s-]?taxpayer/i.test(
      lower,
    )
  ) {
    partialProfile['is_income_tax_payer'] = false;
  } else if (/income[\s-]?tax\s*(payer|assessee)|pay income tax|paying income tax/i.test(lower)) {
    partialProfile['is_income_tax_payer'] = true;
  }

  return { schemeSlug, partialProfile };
}
