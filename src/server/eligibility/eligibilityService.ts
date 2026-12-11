import { and, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { eligibilityAssessments, schemeEligibilityRules, schemes } from '../../db/schema.ts';
import { ensureSchemesSeeded } from '../../db/seedSchemes.ts';
import type { EligibilityAssessmentResult } from '../../types/api.ts';
import {
  evaluateSchemeEligibility,
  type EligibilityFieldDefinition,
  type ExclusionRuleDefinition,
  type InclusionRuleDefinition,
} from './eligibilityEngine.ts';

export interface PersistedEligibilityCheckResult extends EligibilityAssessmentResult {
  assessment_id: number | null;
}

/**
 * Loads active versioned eligibility rules for a scheme from PostgreSQL,
 * runs the deterministic rule evaluator, and persists an anonymized audit record
 * (zero sensitive PII stored) to `eligibility_assessments`.
 */
export async function checkSchemeEligibilityInDb(params: {
  schemeSlug?: string;
  schemeId?: number;
  profile: Record<string, unknown>;
  userId?: number | null;
  persistAudit?: boolean;
}): Promise<PersistedEligibilityCheckResult | null> {
  await ensureSchemesSeeded();

  const schemeRows =
    typeof params.schemeId === 'number'
      ? await db.select().from(schemes).where(eq(schemes.id, params.schemeId)).limit(1)
      : params.schemeSlug
        ? await db.select().from(schemes).where(eq(schemes.slug, params.schemeSlug)).limit(1)
        : [];

  const scheme = schemeRows[0];
  if (!scheme) return null;

  const activeRules = await db
    .select()
    .from(schemeEligibilityRules)
    .where(
      and(
        eq(schemeEligibilityRules.schemeId, scheme.id),
        eq(schemeEligibilityRules.isActive, true),
      ),
    )
    .limit(1);

  const rule = activeRules[0];
  if (!rule) {
    throw new Error(`No active eligibility rule definition found for scheme "${scheme.slug}".`);
  }

  const requiredFields = (Array.isArray(rule.requiredFields)
    ? rule.requiredFields
    : []) as EligibilityFieldDefinition[];
  const inclusionRules = (Array.isArray(rule.inclusionRules)
    ? rule.inclusionRules
    : []) as InclusionRuleDefinition[];
  const exclusionRules = (Array.isArray(rule.exclusionRules)
    ? rule.exclusionRules
    : []) as ExclusionRuleDefinition[];

  const evaluation = evaluateSchemeEligibility(
    {
      schemeId: scheme.id,
      schemeSlug: scheme.slug,
      schemeName: scheme.name,
      officialUrl: scheme.officialUrl,
      ruleVersion: rule.ruleVersion,
      lastVerifiedDate: rule.verifiedAt || scheme.lastVerifiedDate,
      verificationStatus: scheme.verificationStatus,
      requiredFields,
      inclusionRules,
      exclusionRules,
    },
    params.profile,
  );

  let assessmentId: number | null = null;
  if (params.persistAudit !== false) {
    const inserted = await db
      .insert(eligibilityAssessments)
      .values({
        schemeId: scheme.id,
        userId: params.userId ?? null,
        submittedProfile: evaluation.sanitizedProfile,
        outcome: evaluation.assessment.outcome,
        matchedRules: evaluation.assessment.matched_criteria,
        failedRules: evaluation.assessment.failed_criteria,
        missingFields: evaluation.assessment.missing_fields,
        explanation: evaluation.assessment.explanation,
        ruleVersion: evaluation.assessment.rule_version,
      })
      .returning({ id: eligibilityAssessments.id });
    assessmentId = inserted[0]?.id ?? null;
  }

  return {
    ...evaluation.assessment,
    assessment_id: assessmentId,
  };
}
