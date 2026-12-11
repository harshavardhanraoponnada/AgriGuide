import type { AdvisoryDomain, ExtractedEntities, RagPipelineDomain } from '../../types/api.ts';

export interface DomainClassificationOutput {
  domain: AdvisoryDomain;
  domain_confidence: number;
  target_pipelines: RagPipelineDomain[];
  domain_scores: Record<RagPipelineDomain, number>;
}

const DOMAIN_TERM_WEIGHTS: Record<RagPipelineDomain, Record<string, number>> = {
  agriculture: {
    crop: 2.2,
    crops: 2.2,
    paddy: 3.0,
    rice: 2.8,
    groundnut: 3.0,
    peanut: 2.8,
    cotton: 2.8,
    maize: 2.8,
    corn: 2.4,
    chilli: 2.6,
    sugarcane: 2.6,
    redgram: 2.6,
    blackgram: 2.6,
    bengalgram: 2.6,
    fertilizer: 3.0,
    fertilizers: 3.0,
    urea: 3.0,
    dap: 3.0,
    potash: 2.8,
    mop: 2.6,
    npk: 2.8,
    zinc: 2.4,
    gypsum: 2.6,
    manure: 2.2,
    soil: 2.5,
    kharif: 2.6,
    rabi: 2.6,
    sowing: 2.6,
    seed: 2.2,
    seeds: 2.2,
    transplanting: 2.6,
    nursery: 2.4,
    harvest: 2.2,
    yield: 1.6,
    irrigation: 2.8,
    awd: 2.6,
    drip: 2.4,
    pest: 3.0,
    pests: 3.0,
    insect: 2.6,
    borer: 3.0,
    planthopper: 3.0,
    bph: 3.0,
    bollworm: 3.0,
    armyworm: 3.0,
    whitefly: 2.8,
    aphids: 2.8,
    thrips: 2.8,
    blast: 2.8,
    blight: 2.8,
    tikka: 3.0,
    wilt: 2.6,
    fungicide: 2.8,
    pesticide: 2.8,
    ipm: 2.8,
    weed: 2.4,
    farming: 1.8,
    cultivation: 2.4,
    grow: 1.4,
    agriculture: 2.4,
    angrau: 2.6,
    icar: 2.0,
  },
  schemes: {
    scheme: 3.2,
    schemes: 3.2,
    government: 2.4,
    subsidy: 3.0,
    subsidies: 3.0,
    eligibility: 3.4,
    eligible: 3.4,
    pmkisan: 3.8,
    'pm-kisan': 3.8,
    kisan: 2.8,
    pmfby: 3.8,
    fasal: 3.2,
    bima: 3.2,
    insurance: 2.8,
    aif: 3.4,
    infrastructure: 2.4,
    subvention: 3.0,
    annadata: 3.6,
    sukhibhava: 3.6,
    rythu: 2.6,
    bharosa: 3.2,
    kcc: 3.2,
    credit: 2.2,
    loan: 2.4,
    installment: 2.8,
    installments: 2.8,
    documents: 2.2,
    application: 2.4,
    apply: 2.2,
    portal: 2.2,
    ekyc: 3.0,
    'e-kyc': 3.0,
    aadhaar: 2.6,
    ccrc: 3.2,
    pattadar: 3.0,
    webland: 3.0,
    tax: 2.2,
    excluded: 2.4,
    exclusion: 2.6,
    welfare: 2.4,
    benefit: 2.0,
    benefits: 2.2,
    support: 1.4,
    assistance: 2.2,
    nlm: 3.2,
  },
  livestock: {
    livestock: 3.2,
    cow: 3.2,
    cows: 3.2,
    cattle: 3.2,
    dairy: 3.2,
    buffalo: 3.4,
    buffaloes: 3.4,
    murrah: 3.2,
    calf: 3.2,
    calves: 3.2,
    heifer: 3.0,
    goat: 3.0,
    goats: 3.0,
    sheep: 3.0,
    poultry: 3.0,
    chicken: 2.6,
    milk: 2.8,
    lactating: 3.2,
    milch: 3.0,
    udder: 3.4,
    mastitis: 3.6,
    fmd: 3.6,
    brucellosis: 3.6,
    septicemia: 3.4,
    vaccination: 3.2,
    vaccinations: 3.2,
    vaccine: 3.2,
    deworming: 3.4,
    fodder: 3.2,
    ration: 3.0,
    concentrate: 2.8,
    mineral: 2.4,
    mixture: 1.8,
    colostrum: 3.4,
    veterinary: 3.2,
    veterinarian: 3.2,
    vet: 2.8,
    animal: 2.6,
    husbandry: 3.0,
    bloat: 3.2,
    lumpy: 3.0,
    shed: 2.2,
    heat: 1.6,
    nddb: 3.2,
    dahd: 3.0,
    feed: 2.6,
  },
};

const LIVESTOCK_SPECIFIC_DISEASES = new Set([
  'Mastitis',
  'Foot and Mouth Disease (FMD)',
  'Hemorrhagic Septicemia (HS)',
  'Black Quarter (BQ)',
  'Brucellosis',
  'Lumpy Skin Disease (LSD)',
  'Bloat / Tympany',
  'Milk Fever',
]);

const CROP_SPECIFIC_DISEASES = new Set([
  'Rice Blast',
  'Bacterial Leaf Blight (BLB)',
  'Sheath Blight',
  'Tikka Leaf Spot',
  'Fusarium Wilt',
  'Root Rot',
]);

export function classifyDomain(
  filteredTokens: string[],
  entities: ExtractedEntities,
): DomainClassificationOutput {
  const scores: Record<RagPipelineDomain, number> = {
    agriculture: 0,
    schemes: 0,
    livestock: 0,
  };

  // Weighted TF-style lexical scoring (deduplicated per unique token with diminished repeat weight)
  const seenPerDomain: Record<RagPipelineDomain, Set<string>> = {
    agriculture: new Set(),
    schemes: new Set(),
    livestock: new Set(),
  };

  for (const token of filteredTokens) {
    for (const domain of ['agriculture', 'schemes', 'livestock'] as RagPipelineDomain[]) {
      const weight = DOMAIN_TERM_WEIGHTS[domain][token];
      if (weight) {
        const multiplier = seenPerDomain[domain].has(token) ? 0.35 : 1.0;
        scores[domain] += weight * multiplier;
        seenPerDomain[domain].add(token);
      }
    }
  }

  // Entity-backed domain signals (high precision)
  if (entities.crop?.length) scores.agriculture += 3.0;
  if (entities.fertilizer?.length) scores.agriculture += 3.0;
  if (entities.pest?.length) scores.agriculture += 3.2;
  if (entities.soil_type?.length) scores.agriculture += 2.2;
  if (entities.disease?.some((d) => CROP_SPECIFIC_DISEASES.has(d))) scores.agriculture += 3.2;

  if (entities.scheme_name?.length) scores.schemes += 4.2;

  if (entities.animal_type?.length) scores.livestock += 3.6;
  if (entities.disease?.some((d) => LIVESTOCK_SPECIFIC_DISEASES.has(d))) scores.livestock += 3.6;

  // Special disambiguation: "crop insurance" / "PMFBY" mentions "crop" only in scheme context
  // unless an actual crop/agronomy/pest/fertilizer signal is also present
  const hasAgronomyCore =
    Boolean(entities.crop?.length) ||
    Boolean(entities.fertilizer?.length) ||
    Boolean(entities.pest?.length) ||
    Boolean(entities.soil_type?.length) ||
    Boolean(entities.disease?.some((d) => CROP_SPECIFIC_DISEASES.has(d))) ||
    seenPerDomain.agriculture.has('sowing') ||
    seenPerDomain.agriculture.has('irrigation') ||
    seenPerDomain.agriculture.has('fertilizer') ||
    seenPerDomain.agriculture.has('cultivation');

  if (entities.scheme_name?.includes('PMFBY') && !hasAgronomyCore) {
    scores.agriculture = Math.max(0, scores.agriculture - 2.4);
  }

  // Same for "National Livestock Mission (NLM)" when user asks purely about the scheme
  const hasLivestockManagementCore =
    Boolean(entities.animal_type?.length) ||
    Boolean(entities.disease?.some((d) => LIVESTOCK_SPECIFIC_DISEASES.has(d))) ||
    seenPerDomain.livestock.has('feed') ||
    seenPerDomain.livestock.has('fodder') ||
    seenPerDomain.livestock.has('vaccination') ||
    seenPerDomain.livestock.has('milk');

  if (entities.scheme_name?.includes('National Livestock Mission (NLM)') && !hasLivestockManagementCore) {
    scores.livestock = Math.max(0, scores.livestock - 2.0);
  }

  const roundedScores: Record<RagPipelineDomain, number> = {
    agriculture: Number(scores.agriculture.toFixed(2)),
    schemes: Number(scores.schemes.toFixed(2)),
    livestock: Number(scores.livestock.toFixed(2)),
  };

  const ranked = (['agriculture', 'schemes', 'livestock'] as RagPipelineDomain[])
    .map((domain) => ({ domain, score: scores[domain] }))
    .sort((a, b) => b.score - a.score);

  const top = ranked[0];
  const MIN_ACTIVATION_THRESHOLD = 2.6;

  // Out-of-domain guard
  if (top.score < MIN_ACTIVATION_THRESHOLD) {
    return {
      domain: 'out_of_domain',
      domain_confidence: Number(Math.max(0.65, 1 - top.score / 5).toFixed(3)),
      target_pipelines: [],
      domain_scores: roundedScores,
    };
  }

  // Multi-domain ("mixed") detection: any secondary domain >= 3.2 AND >= 32% of top score
  const activePipelines: RagPipelineDomain[] = [top.domain];
  for (let i = 1; i < ranked.length; i += 1) {
    const candidate = ranked[i];
    if (candidate.score >= 3.2 && candidate.score >= top.score * 0.32) {
      activePipelines.push(candidate.domain);
    }
  }

  // Preserve canonical order: agriculture, schemes, livestock
  const orderedPipelines = (['agriculture', 'schemes', 'livestock'] as RagPipelineDomain[]).filter(
    (d) => activePipelines.includes(d),
  );

  const totalScore = scores.agriculture + scores.schemes + scores.livestock;

  if (orderedPipelines.length >= 2) {
    const combinedRatio =
      orderedPipelines.reduce((sum, d) => sum + scores[d], 0) / Math.max(1, totalScore);
    const strengthBoost = Math.min(0.18, (ranked[1].score / 12) * 0.18);
    return {
      domain: 'mixed',
      domain_confidence: Number(Math.min(0.97, 0.72 + combinedRatio * 0.12 + strengthBoost).toFixed(3)),
      target_pipelines: orderedPipelines,
      domain_scores: roundedScores,
    };
  }

  const marginRatio = top.score / Math.max(1, totalScore);
  const strengthBonus = Math.min(0.18, (top.score / 14) * 0.18);
  const confidence = Math.min(0.98, 0.62 + marginRatio * 0.2 + strengthBonus);

  return {
    domain: top.domain,
    domain_confidence: Number(confidence.toFixed(3)),
    target_pipelines: orderedPipelines,
    domain_scores: roundedScores,
  };
}
