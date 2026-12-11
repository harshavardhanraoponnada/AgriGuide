import type { ExtractedEntities } from '../../types/api.ts';

export type QueryIntent =
  | 'crop_advisory'
  | 'fertilizer_soil_management'
  | 'pest_disease_management'
  | 'irrigation_weather'
  | 'scheme_information'
  | 'scheme_eligibility'
  | 'livestock_nutrition_management'
  | 'livestock_health_vaccination'
  | 'mixed_advisory'
  | 'out_of_domain';

export interface IntentClassificationOutput {
  intent: QueryIntent;
  intent_confidence: number;
  top_scores: { intent: QueryIntent; probability: number }[];
}

// Curated supervised training corpus for the independent Multinomial Naive Bayes Intent Classifier
const INTENT_TRAINING_CORPUS: Record<Exclude<QueryIntent, 'mixed_advisory'>, string[]> = {
  crop_advisory: [
    'best paddy variety for kharif season in andhra pradesh',
    'groundnut seed rate spacing and sowing method in red soil',
    'how to cultivate cotton in black cotton soil',
    'maize hybrid varieties sowing time and harvesting stage',
    'crop rotation calendar for paddy and blackgram',
    'transplanting age for rice seedlings nursery management',
    'paddy rice cultivation guide yield improvement',
    'groundnut pegging pod development harvest maturity',
  ],
  fertilizer_soil_management: [
    'which fertilizer is suitable for kharif paddy in andhra pradesh',
    'urea dap potash npk dosage per acre for rice',
    'zinc sulphate deficiency correction in paddy crop',
    'gypsum application timing for groundnut pod filling',
    'fertilizer schedule basal dose and top dressing for maize',
    'soil health test organic manure fym vermicompost',
    'recommended nitrogen phosphorus potassium dose for cotton',
    'how much urea and dap to apply per hectare',
  ],
  pest_disease_management: [
    'how to control brown planthopper bph in paddy',
    'yellow stem borer dead heart white ear control ipm',
    'fall armyworm management in maize whorl',
    'pink bollworm pheromone trap control in bt cotton',
    'rice blast bacterial leaf blight sheath blight fungicide',
    'tikka leaf spot management in groundnut crop',
    'yellowing leaves spots curling pest attack on crop',
    'integrated pest management spray threshold for whitefly aphids',
  ],
  irrigation_weather: [
    'alternate wetting and drying awd irrigation schedule for paddy',
    'critical irrigation stages for groundnut and maize',
    'drip irrigation water management in cotton during drought',
    'drainage management after heavy monsoon rain in rice field',
    'how often to irrigate crop during flowering stage',
    'moisture stress weather advisory for kharif crops',
  ],
  scheme_information: [
    'tell me about pm-kisan benefits installments and documents required',
    'how to apply for pmfby crop insurance portal cutoff date',
    'agriculture infrastructure fund aif interest subvention loan details',
    'what is annadata sukhibhava scheme in andhra pradesh',
    'government schemes and subsidies available for farmers',
    'kisan credit card kcc official portal documents process',
    'national livestock mission dairy subsidy scheme details',
    'which government schemes support cold storage warehouse post harvest',
  ],
  scheme_eligibility: [
    'am i eligible for pm-kisan if i own 3 acres of cultivable land',
    'check my eligibility for pmfby crop insurance as tenant farmer',
    'can income tax payer get pm-kisan benefit',
    'who is excluded from pm-kisan scheme institutional landholder',
    'eligibility criteria for agriculture infrastructure fund 2 crore loan',
    'am i qualified for annadata sukhibhava with ccrc tenant card',
    'eligibility check farmer family land records income tax',
  ],
  livestock_nutrition_management: [
    'what balanced daily feed ration should i give my lactating dairy cow',
    'green fodder dry fodder concentrate mineral mixture for buffalo',
    'summer heat stress shelter cooling management for dairy cattle',
    'newborn calf colostrum feeding weaning care schedule',
    'how to increase milk yield in murrah buffalo with balanced ration',
    'dairy shed hygiene clean water feeding frequency',
    'poultry and goat housing nutrition care management',
  ],
  livestock_health_vaccination: [
    'vaccination schedule for dairy cattle fmd hs bq brucellosis',
    'my cow has swollen udder clots in milk fever mastitis symptoms',
    'deworming schedule for calves and adult buffaloes',
    'foot and mouth disease mouth blisters salivation treatment veterinary',
    'cow not eating drop in milk yield bloat emergency care',
    'lumpy skin disease hemorrhagic septicemia prevention vaccine',
    'milk fever postpartum cow care consult veterinarian',
  ],
  out_of_domain: [
    'who won the cricket match yesterday ipl score',
    'write a python sorting algorithm javascript react code',
    'best action movies netflix songs bollywood cinema',
    'stock market bitcoin crypto share price today',
    'politics election news football world cup score',
    'recipe for biryani pizza restaurant near me',
    'smartphone laptop specification gaming graphics card',
  ],
};

interface NaiveBayesModel {
  classes: Exclude<QueryIntent, 'mixed_advisory'>[];
  vocabSize: number;
  classDocCounts: Record<string, number>;
  classTokenTotals: Record<string, number>;
  tokenCounts: Record<string, Map<string, number>>;
  totalDocs: number;
}

function tokenizeSimple(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1);
}

function buildIntentModel(): NaiveBayesModel {
  const classes = Object.keys(INTENT_TRAINING_CORPUS) as Exclude<QueryIntent, 'mixed_advisory'>[];
  const vocab = new Set<string>();
  const classDocCounts: Record<string, number> = {};
  const classTokenTotals: Record<string, number> = {};
  const tokenCounts: Record<string, Map<string, number>> = {};
  let totalDocs = 0;

  for (const cls of classes) {
    const docs = INTENT_TRAINING_CORPUS[cls];
    classDocCounts[cls] = docs.length;
    totalDocs += docs.length;
    const map = new Map<string, number>();
    let tokenTotal = 0;

    for (const doc of docs) {
      const words = tokenizeSimple(doc);
      for (const word of words) {
        vocab.add(word);
        map.set(word, (map.get(word) ?? 0) + 1);
        tokenTotal += 1;
      }
    }
    tokenCounts[cls] = map;
    classTokenTotals[cls] = tokenTotal;
  }

  return {
    classes,
    vocabSize: vocab.size,
    classDocCounts,
    classTokenTotals,
    tokenCounts,
    totalDocs,
  };
}

const INTENT_NB_MODEL = buildIntentModel();

export function classifyIntent(
  filteredTokens: string[],
  canonicalFeatureText: string,
  entities: ExtractedEntities,
): IntentClassificationOutput {
  const asciiTokens = filteredTokens.filter((t) => /^[a-z0-9-]+$/i.test(t));

  if (asciiTokens.length === 0) {
    return {
      intent: 'out_of_domain',
      intent_confidence: 0.55,
      top_scores: [{ intent: 'out_of_domain', probability: 0.55 }],
    };
  }

  const alpha = 1.0; // Laplace smoothing
  const logScores: { intent: Exclude<QueryIntent, 'mixed_advisory'>; score: number }[] = [];

  for (const cls of INTENT_NB_MODEL.classes) {
    let logProb = Math.log(INTENT_NB_MODEL.classDocCounts[cls] / INTENT_NB_MODEL.totalDocs);
    const denom = INTENT_NB_MODEL.classTokenTotals[cls] + alpha * INTENT_NB_MODEL.vocabSize;
    const counts = INTENT_NB_MODEL.tokenCounts[cls];

    for (const token of asciiTokens) {
      const count = counts.get(token) ?? 0;
      logProb += Math.log((count + alpha) / denom);
    }

    // Entity-informed priors (kept independent of any LLM)
    if (cls === 'scheme_eligibility' && /\b(eligib|qualif|am i|can i get|income tax|excluded)\b/i.test(canonicalFeatureText)) {
      logProb += 2.2;
    }
    if (cls === 'scheme_information' && entities.scheme_name?.length) {
      logProb += 1.4;
    }
    if (cls === 'fertilizer_soil_management' && entities.fertilizer?.length) {
      logProb += 1.8;
    }
    if (cls === 'pest_disease_management' && (entities.pest?.length || (entities.disease?.length && !entities.animal_type?.length))) {
      logProb += 1.8;
    }
    if (cls === 'livestock_health_vaccination' && entities.animal_type?.length && (entities.disease?.length || entities.symptoms?.length || /vaccin|deworm|teeka/i.test(canonicalFeatureText))) {
      logProb += 2.0;
    }
    if (cls === 'livestock_nutrition_management' && entities.animal_type?.length && /feed|fodder|ration|milk|heat|summer|calf|shelter|housing/i.test(canonicalFeatureText)) {
      logProb += 1.8;
    }

    logScores.push({ intent: cls, score: logProb });
  }

  // Softmax normalization
  const maxLog = Math.max(...logScores.map((s) => s.score));
  const expScores = logScores.map((s) => ({
    intent: s.intent,
    exp: Math.exp(s.score - maxLog),
  }));
  const sumExp = expScores.reduce((acc, item) => acc + item.exp, 0);

  const probabilities = expScores
    .map((item) => ({
      intent: item.intent as QueryIntent,
      probability: Number((item.exp / sumExp).toFixed(4)),
    }))
    .sort((a, b) => b.probability - a.probability);

  const best = probabilities[0];

  return {
    intent: best.intent,
    intent_confidence: best.probability,
    top_scores: probabilities.slice(0, 3),
  };
}
