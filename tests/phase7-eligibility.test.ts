import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { INITIAL_VERIFIED_SCHEMES } from '../src/db/seedSchemes.ts';
import {
  evaluateSchemeEligibility,
  inferSchemeAndProfileFromText,
  sanitizeEligibilityProfile,
  type SchemeRuleContext,
} from '../src/server/eligibility/eligibilityEngine.ts';
import { checkEligibilityRequestSchema } from '../src/server/routes/schemesRouter.ts';

function getContextBySlug(slug: string): SchemeRuleContext {
  const idx = INITIAL_VERIFIED_SCHEMES.findIndex((s) => s.slug === slug);
  assert.ok(idx >= 0, `Seed scheme ${slug} not found`);
  const item = INITIAL_VERIFIED_SCHEMES[idx];
  return {
    schemeId: idx + 1,
    schemeSlug: item.slug,
    schemeName: item.name,
    officialUrl: item.officialUrl,
    ruleVersion: item.ruleVersion,
    lastVerifiedDate: item.lastVerifiedDate,
    verificationStatus: item.verificationStatus,
    requiredFields: item.requiredFields,
    inclusionRules: item.inclusionRules,
    exclusionRules: item.exclusionRules,
  };
}

test('Deterministic Eligibility Engine has zero LLM or @google/genai dependency', async () => {
  const source = await fs.readFile(
    path.resolve(process.cwd(), 'src/server/eligibility/eligibilityEngine.ts'),
    'utf-8',
  );
  assert.equal(source.includes('@google/genai'), false);
  assert.equal(source.includes('geminiClient'), false);
});

test('PM-KISAN evaluates Eligible, Not eligible (exclusions & landless), and Needs more information accurately', () => {
  const ctx = getContextBySlug('pm-kisan');

  const eligible = evaluateSchemeEligibility(ctx, {
    owns_cultivable_land: true,
    is_institutional_landholder: false,
    is_income_tax_payer: false,
    has_constitutional_or_govt_exclusion: false,
  });
  assert.equal(eligible.assessment.outcome, 'Eligible');
  assert.equal(eligible.assessment.matched_criteria.length, 4);
  assert.equal(eligible.assessment.failed_criteria.length, 0);
  assert.equal(eligible.assessment.missing_fields.length, 0);
  assert.equal(eligible.assessment.requires_verification, false);

  // Even if other fields are missing, income tax payer triggers immediate exclusion
  const taxExcluded = evaluateSchemeEligibility(ctx, {
    owns_cultivable_land: true,
    is_income_tax_payer: true,
  });
  assert.equal(taxExcluded.assessment.outcome, 'Not eligible');
  assert.ok(
    taxExcluded.assessment.failed_criteria.some((c) => c.toLowerCase().includes('income-tax')),
  );

  // Missing required fields with no exclusions -> Needs more information
  const partial = evaluateSchemeEligibility(ctx, {
    owns_cultivable_land: true,
    is_income_tax_payer: false,
  });
  assert.equal(partial.assessment.outcome, 'Needs more information');
  assert.equal(partial.missingFieldKeys.length, 2);
  assert.equal(partial.assessment.missing_fields.length, 2);
});

test('PMFBY evaluates Eligible, missed cutoff Not eligible, and missing fields accurately', () => {
  const ctx = getContextBySlug('pmfby');

  const eligible = evaluateSchemeEligibility(ctx, {
    state: 'Andhra Pradesh',
    crop_notified_in_area: true,
    has_insurable_interest: true,
    enrolled_before_cutoff: true,
  });
  assert.equal(eligible.assessment.outcome, 'Eligible');

  const missedCutoff = evaluateSchemeEligibility(ctx, {
    state: 'Andhra Pradesh',
    crop_notified_in_area: true,
    has_insurable_interest: true,
    enrolled_before_cutoff: false,
  });
  assert.equal(missedCutoff.assessment.outcome, 'Not eligible');
  assert.ok(missedCutoff.assessment.failed_criteria[0].toLowerCase().includes('cut-off'));

  const empty = evaluateSchemeEligibility(ctx, {});
  assert.equal(empty.assessment.outcome, 'Needs more information');
  assert.equal(empty.assessment.missing_fields.length, 4);
});

test('AIF enforces borrower category and ₹2 crore numeric boundary deterministically', () => {
  const ctx = getContextBySlug('aif');

  const atLimit = evaluateSchemeEligibility(ctx, {
    applicant_type: 'FPO / Cooperative / PACS',
    project_is_post_harvest_or_community_asset: true,
    loan_amount_crores: 2,
  });
  assert.equal(atLimit.assessment.outcome, 'Eligible');

  const overLimit = evaluateSchemeEligibility(ctx, {
    applicant_type: 'Individual Farmer',
    project_is_post_harvest_or_community_asset: true,
    loan_amount_crores: 2.5,
  });
  assert.equal(overLimit.assessment.outcome, 'Not eligible');

  const ineligibleEntity = evaluateSchemeEligibility(ctx, {
    applicant_type: 'Non-Agricultural Commercial Entity',
    project_is_post_harvest_or_community_asset: true,
    loan_amount_crores: 1,
  });
  assert.equal(ineligibleEntity.assessment.outcome, 'Not eligible');
});

test('AP Annadata Sukhibhava enforces Andhra Pradesh residency and flags requires_verification honestly', () => {
  const ctx = getContextBySlug('ap-annadata-sukhibhava');

  const eligibleAp = evaluateSchemeEligibility(ctx, {
    state: 'Andhra Pradesh',
    has_ap_land_or_ccrc: true,
    is_income_tax_payer: false,
  });
  assert.equal(eligibleAp.assessment.outcome, 'Eligible');
  assert.equal(eligibleAp.assessment.requires_verification, true);
  assert.ok(eligibleAp.assessment.explanation.includes('Government Orders'));

  const outOfState = evaluateSchemeEligibility(ctx, {
    state: 'Telangana',
    has_ap_land_or_ccrc: true,
    is_income_tax_payer: false,
  });
  assert.equal(outOfState.assessment.outcome, 'Not eligible');
});

test('Profile sanitizer strips sensitive PII and extraneous attributes before evaluation or persistence', () => {
  const ctx = getContextBySlug('pm-kisan');
  const sanitized = sanitizeEligibilityProfile(
    {
      owns_cultivable_land: 'yes',
      is_income_tax_payer: 'no',
      aadhaar_number: '1234-5678-9012',
      bank_account: '998877665544',
      phone: '+919876543210',
    },
    ctx.requiredFields,
  );

  assert.deepEqual(sanitized, {
    owns_cultivable_land: true,
    is_income_tax_payer: false,
  });
  assert.equal('aadhaar_number' in sanitized, false);
  assert.equal('bank_account' in sanitized, false);
});

test('Natural-language scheme/profile inference and Zod request schema validate cleanly', () => {
  const hint = inferSchemeAndProfileFromText(
    'I own 3 acres in Guntur Andhra Pradesh and I do not pay income tax. Am I eligible for PM-KISAN?',
    { scheme_name: ['PM-KISAN'], location: ['Andhra Pradesh'] },
  );
  assert.equal(hint.schemeSlug, 'pm-kisan');
  assert.equal(hint.partialProfile['owns_cultivable_land'], true);
  assert.equal(hint.partialProfile['is_income_tax_payer'], false);
  assert.equal(hint.partialProfile['state'], 'Andhra Pradesh');

  assert.equal(
    checkEligibilityRequestSchema.safeParse({ scheme_slug: 'pm-kisan', profile: {} }).success,
    true,
  );
  assert.equal(checkEligibilityRequestSchema.safeParse({ profile: {} }).success, false);
});
