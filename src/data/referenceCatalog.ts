export interface AgricultureTopicItem {
  id: string;
  crop: 'Paddy' | 'Groundnut' | 'Cotton' | 'Maize' | 'General Soil & Water';
  category:
    | 'Soil Management'
    | 'Fertilizers'
    | 'Irrigation'
    | 'Pest Management'
    | 'Crop Diseases'
    | 'Seeds & Varieties';
  title: string;
  summary: string;
  season: string;
  region: string;
  sourceOrganization: string;
  sourceUrl: string;
  lastVerifiedDate: string;
  sampleQuestion: string;
}

export interface SchemeReferenceItem {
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
  requiredEligibilityFields: {
    key: string;
    label: string;
    type: 'select' | 'number' | 'boolean';
    options?: string[];
    helper?: string;
  }[];
  officialUrl: string;
  ruleVersion: string;
  lastVerifiedDate: string;
  verificationStatus: 'verified' | 'requires_verification';
}

export interface LivestockTopicItem {
  id: string;
  animalGroup: 'Dairy Cattle' | 'Buffalo' | 'Calves & Heifers' | 'General Herd';
  category: 'Dairy Management' | 'Feed & Nutrition' | 'Housing & Hygiene' | 'Health & Vaccination';
  title: string;
  summary: string;
  sourceOrganization: string;
  sourceUrl: string;
  lastVerifiedDate: string;
  requiresVetCaution: boolean;
  sampleQuestion: string;
}

export const AGRICULTURE_TOPICS: AgricultureTopicItem[] = [
  {
    id: 'agri-paddy-fertilizer',
    crop: 'Paddy',
    category: 'Fertilizers',
    title: 'Split Nitrogen & Basal NPK Scheduling for Kharif Paddy',
    summary:
      'Soil-test-guided basal application of phosphorus and potash with split nitrogen top-dressing at active tillering and panicle initiation stages to reduce leaching losses.',
    season: 'Kharif & Rabi',
    region: 'Andhra Pradesh (Coastal & Rayalaseema)',
    sourceOrganization: 'Acharya N.G. Ranga Agricultural University (ANGRAU)',
    sourceUrl: 'https://angrau.ac.in',
    lastVerifiedDate: '2026-01-15',
    sampleQuestion: 'Which fertilizer schedule is recommended for Kharif paddy in Andhra Pradesh?',
  },
  {
    id: 'agri-paddy-bph',
    crop: 'Paddy',
    category: 'Pest Management',
    title: 'Integrated Management of Brown Planthopper (BPH) in Rice',
    summary:
      'Forming alleyways during transplanting, avoiding excess nitrogen, draining standing water intermittently, and monitoring economic threshold levels before intervention.',
    season: 'Kharif',
    region: 'Krishna-Godavari & Delta Districts',
    sourceOrganization: 'ICAR — Indian Institute of Rice Research (IIRR)',
    sourceUrl: 'https://www.icar-iirr.org',
    lastVerifiedDate: '2026-01-15',
    sampleQuestion: 'How do I identify and manage brown planthopper in paddy safely?',
  },
  {
    id: 'agri-groundnut-soil',
    crop: 'Groundnut',
    category: 'Soil Management',
    title: 'Gypsum Application & Seed Treatment for Rainfed Groundnut',
    summary:
      'Selecting well-drained red sandy loam soils, seed dressing before sowing, and applying gypsum at peak flowering for improved pod filling in rainfed tracts.',
    season: 'Kharif',
    region: 'Anantapur & Rayalaseema',
    sourceOrganization: 'ANGRAU Regional Agricultural Research Station, Tirupati',
    sourceUrl: 'https://angrau.ac.in',
    lastVerifiedDate: '2026-01-15',
    sampleQuestion: 'When and how should gypsum be applied to rainfed groundnut?',
  },
  {
    id: 'agri-cotton-ipm',
    crop: 'Cotton',
    category: 'Pest Management',
    title: 'Pink Bollworm Monitoring & Pheromone Trap Advisory in Cotton',
    summary:
      'Installing pheromone traps for early detection, timely crop termination without ratooning, and following KVK-verified integrated pest management thresholds.',
    season: 'Kharif',
    region: 'Guntur, Prakasam & Kurnool',
    sourceOrganization: 'ICAR — Central Institute for Cotton Research (CICR)',
    sourceUrl: 'https://cicr.org.in',
    lastVerifiedDate: '2026-01-15',
    sampleQuestion: 'What integrated pest management steps help control pink bollworm in cotton?',
  },
  {
    id: 'agri-maize-irrigation',
    crop: 'Maize',
    category: 'Irrigation',
    title: 'Critical Moisture Stages & Fall Armyworm Scouting in Maize',
    summary:
      'Prioritizing irrigation during knee-high, tasseling, and silking stages alongside early whorl scouting for fall armyworm larvae.',
    season: 'Kharif & Rabi',
    region: 'Andhra Pradesh',
    sourceOrganization: 'ICAR — Indian Institute of Maize Research (IIMR)',
    sourceUrl: 'https://iimr.icar.gov.in',
    lastVerifiedDate: '2026-01-15',
    sampleQuestion: 'Which growth stages in maize are most critical for irrigation?',
  },
  {
    id: 'agri-soil-testing',
    crop: 'General Soil & Water',
    category: 'Soil Management',
    title: 'Representative Soil Sampling & Soil Health Card Interpretation',
    summary:
      'Collecting zig-zag composite samples at 15 cm root-zone depth before basal fertilizer application to balance pH, organic carbon, and micronutrients.',
    season: 'Pre-Sowing',
    region: 'All India / Andhra Pradesh',
    sourceOrganization: 'Department of Agriculture & Farmers Welfare (Soil Health Card)',
    sourceUrl: 'https://soilhealth.dac.gov.in',
    lastVerifiedDate: '2026-01-15',
    sampleQuestion: 'How do I collect a soil sample for a Soil Health Card test?',
  },
];

export const SCHEME_CATALOG: SchemeReferenceItem[] = [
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
    requiredEligibilityFields: [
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
    officialUrl: 'https://pmkisan.gov.in',
    ruleVersion: '2026.1',
    lastVerifiedDate: '2026-01-15',
    verificationStatus: 'verified',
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
    requiredEligibilityFields: [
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
    officialUrl: 'https://pmfby.gov.in',
    ruleVersion: '2026.1',
    lastVerifiedDate: '2026-01-15',
    verificationStatus: 'verified',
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
    requiredEligibilityFields: [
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
    officialUrl: 'https://agriinfra.dac.gov.in',
    ruleVersion: '2026.1',
    lastVerifiedDate: '2026-01-15',
    verificationStatus: 'verified',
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
    requiredEligibilityFields: [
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
    officialUrl: 'https://apagrisnet.gov.in',
    ruleVersion: '2026.1-draft-verify',
    lastVerifiedDate: '2026-01-15',
    verificationStatus: 'requires_verification',
  },
];

export const LIVESTOCK_TOPICS: LivestockTopicItem[] = [
  {
    id: 'live-dairy-ration',
    animalGroup: 'Dairy Cattle',
    category: 'Feed & Nutrition',
    title: 'Balanced Ration Formulation for Lactating Dairy Cows',
    summary:
      'Combining dry fodder, green legume/non-legume fodder, concentrate mixture aligned to milk yield, clean drinking water, and area-specific mineral mixture.',
    sourceOrganization: 'National Dairy Development Board (NDDB)',
    sourceUrl: 'https://www.nddb.coop',
    lastVerifiedDate: '2026-01-15',
    requiresVetCaution: false,
    sampleQuestion: 'What balanced daily feed ration is recommended for a lactating dairy cow?',
  },
  {
    id: 'live-buffalo-heat',
    animalGroup: 'Buffalo',
    category: 'Housing & Hygiene',
    title: 'Summer Heat Stress Management for Murrah Buffaloes',
    summary:
      'Providing well-ventilated shaded sheds, cool drinking water, evening/early morning feeding, and wallowing or misting to prevent drops in milk yield and conception.',
    sourceOrganization: 'ICAR — Central Institute for Research on Buffaloes (CIRB)',
    sourceUrl: 'https://cirb.icar.gov.in',
    lastVerifiedDate: '2026-01-15',
    requiresVetCaution: false,
    sampleQuestion: 'How can I protect Murrah buffaloes from summer heat stress?',
  },
  {
    id: 'live-mastitis-hygiene',
    animalGroup: 'Dairy Cattle',
    category: 'Dairy Management',
    title: 'Clean Milk Production & Udder Hygiene to Reduce Mastitis Risk',
    summary:
      'Full-hand milking, pre- and post-milking udder sanitization, dry clean bedding, and immediate veterinary consultation if abnormal milk flakes or udder swelling occur.',
    sourceOrganization: 'Department of Animal Husbandry & Dairying (DAHD)',
    sourceUrl: 'https://dahd.nic.in',
    lastVerifiedDate: '2026-01-15',
    requiresVetCaution: true,
    sampleQuestion: 'What udder hygiene practices help prevent mastitis in dairy cattle?',
  },
  {
    id: 'live-vaccination-calendar',
    animalGroup: 'General Herd',
    category: 'Health & Vaccination',
    title: 'Preventive Vaccination Overview (FMD, HS, BQ, Brucellosis)',
    summary:
      'Following state veterinary department vaccination drives under NADCP for Foot-and-Mouth Disease and other preventable infections; consult a local veterinary officer for herd schedules.',
    sourceOrganization: 'Department of Animal Husbandry & Dairying (NADCP)',
    sourceUrl: 'https://dahd.nic.in',
    lastVerifiedDate: '2026-01-15',
    requiresVetCaution: true,
    sampleQuestion: 'Which preventive vaccinations are scheduled for cattle and buffaloes in India?',
  },
  {
    id: 'live-calf-colostrum',
    animalGroup: 'Calves & Heifers',
    category: 'Dairy Management',
    title: 'Newborn Calf Colostrum Feeding & Navel Care',
    summary:
      'Feeding colostrum promptly after birth for passive immunity, keeping calf pens dry and draft-free, and consulting a veterinarian for any calf diarrhea or fever.',
    sourceOrganization: 'NDDB / MANAGE Dairy Extension',
    sourceUrl: 'https://www.manage.gov.in',
    lastVerifiedDate: '2026-01-15',
    requiresVetCaution: true,
    sampleQuestion: 'How should a newborn dairy calf be fed colostrum during the first 24 hours?',
  },
];

export function filterAgricultureTopics(
  items: AgricultureTopicItem[],
  crop: string,
  search: string,
): AgricultureTopicItem[] {
  const query = search.trim().toLowerCase();
  return items.filter((item) => {
    const matchesCrop = crop === 'All' || item.crop === crop;
    const matchesSearch =
      !query ||
      item.title.toLowerCase().includes(query) ||
      item.summary.toLowerCase().includes(query) ||
      item.category.toLowerCase().includes(query) ||
      item.crop.toLowerCase().includes(query) ||
      item.sourceOrganization.toLowerCase().includes(query);
    return matchesCrop && matchesSearch;
  });
}

export function filterSchemes(
  items: SchemeReferenceItem[],
  level: string,
  search: string,
): SchemeReferenceItem[] {
  const query = search.trim().toLowerCase();
  return items.filter((item) => {
    const matchesLevel = level === 'All' || item.level === level;
    const matchesSearch =
      !query ||
      item.name.toLowerCase().includes(query) ||
      item.shortName.toLowerCase().includes(query) ||
      item.summary.toLowerCase().includes(query) ||
      item.ministryOrDept.toLowerCase().includes(query);
    return matchesLevel && matchesSearch;
  });
}

export function filterLivestockTopics(
  items: LivestockTopicItem[],
  category: string,
  search: string,
): LivestockTopicItem[] {
  const query = search.trim().toLowerCase();
  return items.filter((item) => {
    const matchesCategory = category === 'All' || item.category === category;
    const matchesSearch =
      !query ||
      item.title.toLowerCase().includes(query) ||
      item.summary.toLowerCase().includes(query) ||
      item.animalGroup.toLowerCase().includes(query) ||
      item.sourceOrganization.toLowerCase().includes(query);
    return matchesCategory && matchesSearch;
  });
}
