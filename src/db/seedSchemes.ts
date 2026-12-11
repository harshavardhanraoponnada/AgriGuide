import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import { schemeEligibilityRules, schemes } from './schema.ts';

interface SeedSchemeInput {
  slug: string;
  name: string;
  shortName: string;
  level: 'Central' | 'Andhra Pradesh';
  state: string;
  ministryOrDept: string;
  summary: string;
  benefits: string;
  applicationProcess: string;
  requiredDocuments: string[];
  officialUrl: string;
  ruleVersion: string;
  lastVerifiedDate: string;
  verificationStatus: 'verified' | 'requires_verification';
  requiredFields: {
    key: string;
    label: string;
    type: 'select' | 'number' | 'boolean';
    options?: string[];
    helper?: string;
  }[];
  inclusionRules: {
    field: string;
    operator: 'eq' | 'lte' | 'in';
    value: string | number | boolean | string[];
    description: string;
  }[];
  exclusionRules: {
    field: string;
    operator: 'eq';
    value: boolean | string;
    description: string;
  }[];
}

export const INITIAL_VERIFIED_SCHEMES: SeedSchemeInput[] = [
  {
    slug: 'pm-kisan',
    name: 'Pradhan Mantri Kisan Samman Nidhi (PM-KISAN)',
    shortName: 'PM-KISAN',
    level: 'Central',
    state: 'All India',
    ministryOrDept: 'Ministry of Agriculture & Farmers Welfare, Government of India',
    summary:
      'Direct income support scheme providing financial assistance to eligible landholding farmer families to support agricultural input and domestic needs.',
    benefits:
      '₹6,000 per year transferred directly into Aadhaar-seeded bank accounts in three equal four-monthly installments of ₹2,000 each.',
    applicationProcess:
      'Register through the official PM-KISAN portal, Common Service Centres (CSCs), or State Revenue/Agriculture nodal officers with e-KYC and land record verification.',
    requiredDocuments: [
      'Aadhaar Card (with e-KYC)',
      'Cultivable landholding record (ROR / Pattadar Passbook)',
      'Aadhaar-seeded active bank account',
    ],
    officialUrl: 'https://pmkisan.gov.in',
    ruleVersion: '2026.1',
    lastVerifiedDate: '2026-01-15',
    verificationStatus: 'verified',
    requiredFields: [
      {
        key: 'owns_cultivable_land',
        label: 'Does the farmer family hold cultivable land in land records?',
        type: 'boolean',
      },
      {
        key: 'is_institutional_landholder',
        label: 'Is the land held by an institution rather than an individual family?',
        type: 'boolean',
      },
      {
        key: 'is_income_tax_payer',
        label: 'Did any family member pay income tax in the last assessment year?',
        type: 'boolean',
      },
      {
        key: 'has_constitutional_or_govt_exclusion',
        label:
          'Does any family member hold a constitutional post, regular government service (excl. Group D/MTS), or monthly pension ≥ ₹10,000?',
        type: 'boolean',
      },
    ],
    inclusionRules: [
      {
        field: 'owns_cultivable_land',
        operator: 'eq',
        value: true,
        description: 'Farmer family must hold cultivable land as per state/UT land records.',
      },
    ],
    exclusionRules: [
      {
        field: 'is_institutional_landholder',
        operator: 'eq',
        value: true,
        description: 'Institutional landholders are excluded under PM-KISAN operational guidelines.',
      },
      {
        field: 'is_income_tax_payer',
        operator: 'eq',
        value: true,
        description: 'Families with an income-tax assessee in the last assessment year are excluded.',
      },
      {
        field: 'has_constitutional_or_govt_exclusion',
        operator: 'eq',
        value: true,
        description:
          'Constitutional post holders, serving/retired regular officers, and pensioners ≥ ₹10,000/month (excl. Group D/MTS) are excluded.',
      },
    ],
  },
  {
    slug: 'pmfby',
    name: 'Pradhan Mantri Fasal Bima Yojana (PMFBY)',
    shortName: 'PMFBY',
    level: 'Central',
    state: 'All India (Notified Crops & Areas)',
    ministryOrDept: 'Ministry of Agriculture & Farmers Welfare, Government of India',
    summary:
      'Yield-based and weather-indexed crop insurance programme protecting farmers against non-preventable natural risks from pre-sowing to post-harvest.',
    benefits:
      'Capped farmer premium share (up to 2% for Kharif food/oilseed crops, 1.5% for Rabi crops, 5% for annual commercial/horticultural crops) with remaining actuarial premium subsidized by Central and State governments.',
    applicationProcess:
      'Enroll before the seasonal cut-off date via the National Crop Insurance Portal, participating banks (for loanee/non-loanee farmers), or authorized CSCs for notified crops.',
    requiredDocuments: [
      'Land ownership or valid tenancy/sharecropper agreement (as permitted by state notification)',
      'Sowing certificate / crop declaration',
      'Aadhaar and bank account details',
    ],
    officialUrl: 'https://pmfby.gov.in',
    ruleVersion: '2026.1',
    lastVerifiedDate: '2026-01-15',
    verificationStatus: 'verified',
    requiredFields: [
      {
        key: 'state',
        label: 'State of cultivation',
        type: 'select',
        options: ['Andhra Pradesh', 'Telangana', 'Karnataka', 'Tamil Nadu', 'Other Indian State'],
      },
      {
        key: 'crop_notified_in_area',
        label: 'Is your sown crop notified under PMFBY for your district and season?',
        type: 'boolean',
      },
      {
        key: 'has_insurable_interest',
        label: 'Are you an owner-cultivator or documented tenant/sharecropper with insurable interest?',
        type: 'boolean',
      },
      {
        key: 'enrolled_before_cutoff',
        label: 'Are you enrolling before the official seasonal cut-off date?',
        type: 'boolean',
      },
    ],
    inclusionRules: [
      {
        field: 'crop_notified_in_area',
        operator: 'eq',
        value: true,
        description: 'Crop must be officially notified by the State Government for the area and season.',
      },
      {
        field: 'has_insurable_interest',
        operator: 'eq',
        value: true,
        description: 'Farmer (owner, tenant, or sharecropper) must hold valid insurable interest in the insured crop.',
      },
      {
        field: 'enrolled_before_cutoff',
        operator: 'eq',
        value: true,
        description: 'Enrollment and premium submission must occur on or before the seasonal cut-off date.',
      },
    ],
    exclusionRules: [],
  },
  {
    slug: 'aif',
    name: 'Agriculture Infrastructure Fund (AIF)',
    shortName: 'AIF',
    level: 'Central',
    state: 'All India',
    ministryOrDept: 'Department of Agriculture & Farmers Welfare, Government of India',
    summary:
      'Medium-to-long-term debt financing facility for viable post-harvest management infrastructure and community farming assets.',
    benefits:
      '3% per annum interest subvention on loans up to ₹2 crore for up to 7 years, plus credit guarantee fee coverage under CGTMSE for eligible borrowers.',
    applicationProcess:
      'Submit Detailed Project Report (DPR) on the official AIF portal for verification and financing appraisal by participating lending institutions.',
    requiredDocuments: [
      'Applicant KYC and entity registration (Farmer / FPO / PACS / Agri-entrepreneur)',
      'Detailed Project Report (DPR) for eligible post-harvest or community asset',
      'Land ownership or registered lease documents for project site',
    ],
    officialUrl: 'https://agriinfra.dac.gov.in',
    ruleVersion: '2026.1',
    lastVerifiedDate: '2026-01-15',
    verificationStatus: 'verified',
    requiredFields: [
      {
        key: 'applicant_type',
        label: 'Applicant category',
        type: 'select',
        options: [
          'Individual Farmer',
          'FPO / Cooperative / PACS',
          'Agri-Entrepreneur / Startup',
          'Non-Agricultural Commercial Entity',
        ],
      },
      {
        key: 'project_is_post_harvest_or_community_asset',
        label:
          'Is the project for eligible post-harvest infrastructure (warehouse, cold chain, grading, processing) or community farming assets?',
        type: 'boolean',
      },
      {
        key: 'loan_amount_crores',
        label: 'Requested credit-supported loan amount (in ₹ crore)',
        type: 'number',
        helper: 'Interest subvention applies up to ₹2 crore per eligible project.',
      },
    ],
    inclusionRules: [
      {
        field: 'applicant_type',
        operator: 'in',
        value: ['Individual Farmer', 'FPO / Cooperative / PACS', 'Agri-Entrepreneur / Startup'],
        description: 'Applicant must belong to an eligible AIF borrower category.',
      },
      {
        field: 'project_is_post_harvest_or_community_asset',
        operator: 'eq',
        value: true,
        description: 'Project must build eligible post-harvest management infrastructure or community farming assets.',
      },
      {
        field: 'loan_amount_crores',
        operator: 'lte',
        value: 2,
        description: 'Interest subvention applies to loan amounts up to ₹2 crore per project.',
      },
    ],
    exclusionRules: [],
  },
  {
    slug: 'ap-annadata-sukhibhava',
    name: 'Andhra Pradesh Farmer Input Assistance (Annadata Sukhibhava)',
    shortName: 'Annadata Sukhibhava',
    level: 'Andhra Pradesh',
    state: 'Andhra Pradesh',
    ministryOrDept: 'Department of Agriculture, Government of Andhra Pradesh',
    summary:
      'State-level farmer investment support initiative for eligible Andhra Pradesh cultivating farmer families. Current-year operational guidelines and payout schedules must be confirmed against the latest Andhra Pradesh Government Order (GO).',
    benefits:
      'Annual direct investment support announced under state policy; confirm current disbursement schedule and exact installment split on the official AP Agriculture Department portal.',
    applicationProcess:
      'Verify landholding / e-Crop registration and e-KYC through local Rythu Seva Kendras (RSKs) / Village Secretariats when state enrollment windows open.',
    requiredDocuments: [
      'Andhra Pradesh residency & Aadhaar e-KYC',
      'Webland / Pattadar Passbook or valid Crop Cultivator Rights Card (CCRC)',
      'e-Crop booking record',
    ],
    officialUrl: 'https://apagrisnet.gov.in',
    ruleVersion: '2026.1-draft-verify',
    lastVerifiedDate: '2026-01-15',
    verificationStatus: 'requires_verification',
    requiredFields: [
      {
        key: 'state',
        label: 'State of landholding / cultivation',
        type: 'select',
        options: ['Andhra Pradesh', 'Telangana', 'Other Indian State'],
      },
      {
        key: 'has_ap_land_or_ccrc',
        label: 'Do you hold verified AP Webland records or a valid CCRC tenant card?',
        type: 'boolean',
      },
      {
        key: 'is_income_tax_payer',
        label: 'Is any member of the family an income-tax assessee?',
        type: 'boolean',
      },
    ],
    inclusionRules: [
      {
        field: 'state',
        operator: 'eq',
        value: 'Andhra Pradesh',
        description: 'Cultivated landholding must be within Andhra Pradesh.',
      },
      {
        field: 'has_ap_land_or_ccrc',
        operator: 'eq',
        value: true,
        description: 'Farmer must hold verified AP Webland records or a valid CCRC tenant card.',
      },
    ],
    exclusionRules: [
      {
        field: 'is_income_tax_payer',
        operator: 'eq',
        value: true,
        description: 'Income-tax paying families are typically excluded; confirm latest AP GO.',
      },
    ],
  },
];

let seededInMemory = false;

export async function ensureSchemesSeeded(): Promise<void> {
  if (seededInMemory) return;
  try {
    const existing = await db.select({ id: schemes.id, slug: schemes.slug }).from(schemes);
    const existingSlugs = new Set(existing.map((row) => row.slug));

    for (const item of INITIAL_VERIFIED_SCHEMES) {
      if (existingSlugs.has(item.slug)) continue;

      const inserted = await db
        .insert(schemes)
        .values({
          slug: item.slug,
          name: item.name,
          shortName: item.shortName,
          level: item.level,
          state: item.state,
          ministryOrDept: item.ministryOrDept,
          summary: item.summary,
          benefits: item.benefits,
          applicationProcess: item.applicationProcess,
          requiredDocuments: item.requiredDocuments,
          officialUrl: item.officialUrl,
          ruleVersion: item.ruleVersion,
          lastVerifiedDate: item.lastVerifiedDate,
          verificationStatus: item.verificationStatus,
        })
        .onConflictDoNothing({ target: schemes.slug })
        .returning();

      let schemeId = inserted[0]?.id;
      if (!schemeId) {
        const lookup = await db
          .select({ id: schemes.id })
          .from(schemes)
          .where(eq(schemes.slug, item.slug))
          .limit(1);
        schemeId = lookup[0]?.id;
      }

      if (schemeId) {
        const existingRules = await db
          .select({ id: schemeEligibilityRules.id })
          .from(schemeEligibilityRules)
          .where(eq(schemeEligibilityRules.schemeId, schemeId))
          .limit(1);

        if (existingRules.length === 0) {
          await db.insert(schemeEligibilityRules).values({
            schemeId,
            ruleVersion: item.ruleVersion,
            requiredFields: item.requiredFields,
            inclusionRules: item.inclusionRules,
            exclusionRules: item.exclusionRules,
            sourceReference: item.officialUrl,
            verifiedAt: item.lastVerifiedDate,
            isActive: true,
          });
        }
      }
    }
    seededInMemory = true;
  } catch (error) {
    console.error('Failed to ensure verified schemes are seeded:', error);
    throw new Error('Unable to initialize government schemes catalog.', { cause: error });
  }
}
