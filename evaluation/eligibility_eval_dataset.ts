import type { EligibilityOutcome } from '../src/types/api.ts';

export interface EligibilityEvalCase {
  id: string;
  schemeSlug: string;
  profile: Record<string, unknown>;
  expectedOutcome: EligibilityOutcome;
  description: string;
}

export const ELIGIBILITY_EVAL_DATASET: EligibilityEvalCase[] = [
  // --- PM-KISAN (6 cases) ---
  {
    id: 'EL-01',
    schemeSlug: 'pm-kisan',
    profile: {
      owns_cultivable_land: true,
      is_institutional_landholder: false,
      is_income_tax_payer: false,
      has_constitutional_or_govt_exclusion: false,
    },
    expectedOutcome: 'Eligible',
    description: 'Smallholder farmer family meeting all PM-KISAN rules',
  },
  {
    id: 'EL-02',
    schemeSlug: 'pm-kisan',
    profile: {
      owns_cultivable_land: false,
      is_institutional_landholder: false,
      is_income_tax_payer: false,
      has_constitutional_or_govt_exclusion: false,
    },
    expectedOutcome: 'Not eligible',
    description: 'Landless cultivator without cultivable land record',
  },
  {
    id: 'EL-03',
    schemeSlug: 'pm-kisan',
    profile: {
      owns_cultivable_land: true,
      is_income_tax_payer: true,
    },
    expectedOutcome: 'Not eligible',
    description: 'Income-tax payer immediate exclusion even with partial profile',
  },
  {
    id: 'EL-04',
    schemeSlug: 'pm-kisan',
    profile: {
      owns_cultivable_land: true,
      is_institutional_landholder: true,
      is_income_tax_payer: false,
      has_constitutional_or_govt_exclusion: false,
    },
    expectedOutcome: 'Not eligible',
    description: 'Institutional landholder exclusion',
  },
  {
    id: 'EL-05',
    schemeSlug: 'pm-kisan',
    profile: {
      owns_cultivable_land: true,
      is_institutional_landholder: false,
      is_income_tax_payer: false,
      has_constitutional_or_govt_exclusion: true,
    },
    expectedOutcome: 'Not eligible',
    description: 'Constitutional post / regular govt officer exclusion',
  },
  {
    id: 'EL-06',
    schemeSlug: 'pm-kisan',
    profile: {
      owns_cultivable_land: true,
      is_income_tax_payer: false,
    },
    expectedOutcome: 'Needs more information',
    description: 'Partial PM-KISAN profile missing 2 exclusion fields',
  },

  // --- PMFBY (6 cases) ---
  {
    id: 'EL-07',
    schemeSlug: 'pmfby',
    profile: {
      state: 'Andhra Pradesh',
      crop_notified_in_area: true,
      has_insurable_interest: true,
      enrolled_before_cutoff: true,
    },
    expectedOutcome: 'Eligible',
    description: 'Notified crop enrolled before cutoff in Andhra Pradesh',
  },
  {
    id: 'EL-08',
    schemeSlug: 'pmfby',
    profile: {
      state: 'Telangana',
      crop_notified_in_area: true,
      has_insurable_interest: true,
      enrolled_before_cutoff: true,
    },
    expectedOutcome: 'Eligible',
    description: 'Eligible documented sharecropper in Telangana',
  },
  {
    id: 'EL-09',
    schemeSlug: 'pmfby',
    profile: {
      state: 'Andhra Pradesh',
      crop_notified_in_area: false,
      has_insurable_interest: true,
      enrolled_before_cutoff: true,
    },
    expectedOutcome: 'Not eligible',
    description: 'Unnotified crop in area',
  },
  {
    id: 'EL-10',
    schemeSlug: 'pmfby',
    profile: {
      state: 'Andhra Pradesh',
      crop_notified_in_area: true,
      has_insurable_interest: false,
      enrolled_before_cutoff: true,
    },
    expectedOutcome: 'Not eligible',
    description: 'Applicant lacks insurable interest',
  },
  {
    id: 'EL-11',
    schemeSlug: 'pmfby',
    profile: {
      state: 'Andhra Pradesh',
      crop_notified_in_area: true,
      has_insurable_interest: true,
      enrolled_before_cutoff: false,
    },
    expectedOutcome: 'Not eligible',
    description: 'Enrollment attempted after seasonal cutoff',
  },
  {
    id: 'EL-12',
    schemeSlug: 'pmfby',
    profile: {
      state: 'Andhra Pradesh',
      crop_notified_in_area: true,
    },
    expectedOutcome: 'Needs more information',
    description: 'Partial PMFBY profile missing insurable interest and cutoff confirmation',
  },

  // --- AIF (6 cases) ---
  {
    id: 'EL-13',
    schemeSlug: 'aif',
    profile: {
      applicant_type: 'FPO / Cooperative / PACS',
      project_is_post_harvest_or_community_asset: true,
      loan_amount_crores: 2.0,
    },
    expectedOutcome: 'Eligible',
    description: 'FPO post-harvest project exactly at ₹2 crore boundary',
  },
  {
    id: 'EL-14',
    schemeSlug: 'aif',
    profile: {
      applicant_type: 'Individual Farmer',
      project_is_post_harvest_or_community_asset: true,
      loan_amount_crores: 0.75,
    },
    expectedOutcome: 'Eligible',
    description: 'Individual farmer grading unit under ₹2 crore',
  },
  {
    id: 'EL-15',
    schemeSlug: 'aif',
    profile: {
      applicant_type: 'Agri-Entrepreneur / Startup',
      project_is_post_harvest_or_community_asset: true,
      loan_amount_crores: 2.01,
    },
    expectedOutcome: 'Not eligible',
    description: 'Loan request slightly above ₹2 crore cap (2.01 crore)',
  },
  {
    id: 'EL-16',
    schemeSlug: 'aif',
    profile: {
      applicant_type: 'Non-Agricultural Commercial Entity',
      project_is_post_harvest_or_community_asset: true,
      loan_amount_crores: 1.0,
    },
    expectedOutcome: 'Not eligible',
    description: 'Ineligible commercial entity category',
  },
  {
    id: 'EL-17',
    schemeSlug: 'aif',
    profile: {
      applicant_type: 'Individual Farmer',
      project_is_post_harvest_or_community_asset: false,
      loan_amount_crores: 0.5,
    },
    expectedOutcome: 'Not eligible',
    description: 'Project is not post-harvest or community asset',
  },
  {
    id: 'EL-18',
    schemeSlug: 'aif',
    profile: {
      applicant_type: 'FPO / Cooperative / PACS',
    },
    expectedOutcome: 'Needs more information',
    description: 'Partial AIF profile missing asset type and loan amount',
  },

  // --- AP Annadata Sukhibhava (6 cases) ---
  {
    id: 'EL-19',
    schemeSlug: 'ap-annadata-sukhibhava',
    profile: {
      state: 'Andhra Pradesh',
      has_ap_land_or_ccrc: true,
      is_income_tax_payer: false,
    },
    expectedOutcome: 'Eligible',
    description: 'Eligible Andhra Pradesh farmer with Webland/CCRC record',
  },
  {
    id: 'EL-20',
    schemeSlug: 'ap-annadata-sukhibhava',
    profile: {
      state: 'Telangana',
      has_ap_land_or_ccrc: true,
      is_income_tax_payer: false,
    },
    expectedOutcome: 'Not eligible',
    description: 'Out-of-state (Telangana) applicant',
  },
  {
    id: 'EL-21',
    schemeSlug: 'ap-annadata-sukhibhava',
    profile: {
      state: 'Andhra Pradesh',
      has_ap_land_or_ccrc: false,
      is_income_tax_payer: false,
    },
    expectedOutcome: 'Not eligible',
    description: 'No verified AP Webland record or CCRC tenant card',
  },
  {
    id: 'EL-22',
    schemeSlug: 'ap-annadata-sukhibhava',
    profile: {
      state: 'Andhra Pradesh',
      has_ap_land_or_ccrc: true,
      is_income_tax_payer: true,
    },
    expectedOutcome: 'Not eligible',
    description: 'Income-tax assessee exclusion',
  },
  {
    id: 'EL-23',
    schemeSlug: 'ap-annadata-sukhibhava',
    profile: {
      state: 'Andhra Pradesh',
    },
    expectedOutcome: 'Needs more information',
    description: 'Partial AP profile missing Webland/CCRC and tax status',
  },
  {
    id: 'EL-24',
    schemeSlug: 'ap-annadata-sukhibhava',
    profile: {
      state: 'Andhra Pradesh',
      has_ap_land_or_ccrc: true,
      is_income_tax_payer: false,
      aadhaar_number: '9999-8888-7777',
      phone: '+919999999999',
    },
    expectedOutcome: 'Eligible',
    description: 'Eligible AP farmer with extraneous PII fields stripped cleanly',
  },
];
