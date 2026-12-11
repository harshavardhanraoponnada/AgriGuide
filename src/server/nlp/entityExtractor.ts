import type { ExtractedEntities } from '../../types/api.ts';

interface DictionaryEntry {
  canonical: string;
  patterns: string[];
}

const CROP_DICTIONARY: DictionaryEntry[] = [
  { canonical: 'Paddy', patterns: ['paddy', 'rice', 'vari', 'వరి'] },
  { canonical: 'Groundnut', patterns: ['groundnut', 'peanut', 'verusenaga', 'వేరుశనగ'] },
  { canonical: 'Cotton', patterns: ['cotton', 'bt cotton', 'patti', 'పత్తి'] },
  { canonical: 'Maize', patterns: ['maize', 'corn', 'mokkajonna', 'మొక్కజొన్న'] },
  { canonical: 'Chilli', patterns: ['chilli', 'chili', 'mirchi', 'mirapa', 'మిరప'] },
  { canonical: 'Sugarcane', patterns: ['sugarcane', 'cheruku', 'చెరకు'] },
  { canonical: 'Redgram', patterns: ['redgram', 'red gram', 'pigeonpea', 'tur', 'kandi', 'కంది'] },
  { canonical: 'Blackgram', patterns: ['blackgram', 'black gram', 'urd', 'minumu', 'మినుము'] },
  { canonical: 'Bengalgram', patterns: ['bengalgram', 'chickpea', 'gram', 'sanaga', 'శనగ'] },
  { canonical: 'Turmeric', patterns: ['turmeric', 'pasupu', 'పసుపు'] },
  { canonical: 'Mango', patterns: ['mango', 'mamidi', 'మామిడి'] },
  { canonical: 'Banana', patterns: ['banana', 'arati', 'అరటి'] },
];

const SOIL_DICTIONARY: DictionaryEntry[] = [
  { canonical: 'Black cotton soil', patterns: ['black cotton soil', 'black soil', 'vertisol', 'నల్లరేగడి'] },
  { canonical: 'Red soil', patterns: ['red soil', 'red sandy', 'alfisol', 'ఎర్ర నేల'] },
  { canonical: 'Sandy loam', patterns: ['sandy loam', 'sandy soil', 'ఇసుక నేల'] },
  { canonical: 'Alluvial soil', patterns: ['alluvial', 'delta soil', 'ఒండ్రు నేల'] },
  { canonical: 'Clay soil', patterns: ['clay soil', 'clayey', 'బంకమట్టి'] },
  { canonical: 'Saline / alkaline soil', patterns: ['saline soil', 'alkaline soil', 'sodic', 'చౌడు నేల'] },
];

const LOCATION_DICTIONARY: DictionaryEntry[] = [
  { canonical: 'Andhra Pradesh', patterns: ['andhra pradesh', 'ap state', 'ఆంధ్రప్రదేశ్'] },
  { canonical: 'Telangana', patterns: ['telangana', 'తెలంగాణ'] },
  { canonical: 'Rayalaseema', patterns: ['rayalaseema', 'రాయలసీమ'] },
  { canonical: 'Coastal Andhra', patterns: ['coastal andhra', 'godavari delta', 'krishna delta', 'కోస్తా ఆంధ్ర'] },
  { canonical: 'India', patterns: ['all india', 'india', 'భారతదేశం'] },
];

const DISTRICT_DICTIONARY: DictionaryEntry[] = [
  { canonical: 'Guntur', patterns: ['guntur', 'గుంటూరు'] },
  { canonical: 'Krishna', patterns: ['krishna district', 'vijayawada', 'కృష్ణా'] },
  { canonical: 'West Godavari', patterns: ['west godavari', 'bhimavaram', 'పశ్చిమ గోదావరి'] },
  { canonical: 'East Godavari', patterns: ['east godavari', 'rajahmundry', 'తూర్పు గోదావరి'] },
  { canonical: 'Anantapur', patterns: ['anantapur', 'anantapuramu', 'అనంతపురం'] },
  { canonical: 'Kurnool', patterns: ['kurnool', 'కర్నూలు'] },
  { canonical: 'Nellore', patterns: ['nellore', 'నెల్లూరు'] },
  { canonical: 'Prakasam', patterns: ['prakasam', 'ongole', 'ప్రకాశం'] },
  { canonical: 'Chittoor', patterns: ['chittoor', 'tirupati', 'చిత్తూరు', 'తిరుపతి'] },
  { canonical: 'Visakhapatnam', patterns: ['visakhapatnam', 'vizag', 'విశాఖపట్నం'] },
  { canonical: 'Srikakulam', patterns: ['srikakulam', 'శ్రీకాకుళం'] },
  { canonical: 'Vizianagaram', patterns: ['vizianagaram', 'విజయనగరం'] },
  { canonical: 'Kadapa', patterns: ['kadapa', 'ysr kadapa', 'కడప'] },
  { canonical: 'Bapatla', patterns: ['bapatla', 'బాపట్ల'] },
  { canonical: 'Eluru', patterns: ['eluru', 'ఏలూరు'] },
  { canonical: 'Palnadu', patterns: ['palnadu', 'పల్నాడు'] },
];

const SEASON_DICTIONARY: DictionaryEntry[] = [
  { canonical: 'Kharif', patterns: ['kharif', 'monsoon season', 'ఖరీఫ్'] },
  { canonical: 'Rabi', patterns: ['rabi', 'winter season', 'రబీ'] },
  { canonical: 'Summer / Zaid', patterns: ['zaid', 'summer', 'వేసవి'] },
];

const FERTILIZER_DICTIONARY: DictionaryEntry[] = [
  { canonical: 'Urea', patterns: ['urea', 'యూరియా'] },
  { canonical: 'DAP', patterns: ['dap', 'di-ammonium phosphate', 'డిఎపి'] },
  { canonical: 'MOP (Potash)', patterns: ['mop', 'potash', 'muriate of potash', 'పొటాష్'] },
  { canonical: 'NPK Complex', patterns: ['npk', '19-19-19', '20-20-0', 'complex fertilizer'] },
  { canonical: 'Zinc Sulphate', patterns: ['zinc sulphate', 'zinc sulfate', 'znso4', 'జింక్'] },
  { canonical: 'Gypsum', patterns: ['gypsum', 'జిప్సం'] },
  { canonical: 'SSP', patterns: ['ssp', 'single super phosphate'] },
  { canonical: 'FYM / Vermicompost', patterns: ['fym', 'farmyard manure', 'vermicompost', 'compost', 'పశువుల ఎరువు'] },
  { canonical: 'Biofertilizer', patterns: ['azospirillum', 'rhizobium', 'psb', 'biofertilizer'] },
];

const PEST_DICTIONARY: DictionaryEntry[] = [
  { canonical: 'Yellow Stem Borer', patterns: ['stem borer', 'yellow stem borer', 'కాండం తొలుచు'] },
  { canonical: 'Brown Planthopper (BPH)', patterns: ['brown planthopper', 'bph', 'hopperburn', 'దోమపోటు'] },
  { canonical: 'Pink Bollworm', patterns: ['pink bollworm', 'bollworm', 'pbw', 'గులాబీ రంగు పురుగు'] },
  { canonical: 'Fall Armyworm', patterns: ['fall armyworm', 'faw', 'armyworm', 'కత్తెర పురుగు'] },
  { canonical: 'Whitefly', patterns: ['whitefly', 'white fly', 'తెల్లదోమ'] },
  { canonical: 'Aphids', patterns: ['aphid', 'aphids', 'పేనుబంక'] },
  { canonical: 'Thrips', patterns: ['thrips', 'తామర పురుగు'] },
  { canonical: 'Leaf Folder', patterns: ['leaf folder', 'leaffolder', 'ఆకుముడత'] },
  { canonical: 'Spodoptera / Leaf Caterpillar', patterns: ['spodoptera', 'tobacco caterpillar', 'caterpillar'] },
  { canonical: 'Pod Borer', patterns: ['pod borer', 'helicoverpa'] },
];

const DISEASE_DICTIONARY: DictionaryEntry[] = [
  { canonical: 'Rice Blast', patterns: ['blast', 'neck blast', 'leaf blast', 'అగ్గితెగులు'] },
  { canonical: 'Bacterial Leaf Blight (BLB)', patterns: ['bacterial leaf blight', 'blb', 'leaf blight', 'ఎండు తెగులు'] },
  { canonical: 'Sheath Blight', patterns: ['sheath blight', 'పొడ తెగులు'] },
  { canonical: 'Tikka Leaf Spot', patterns: ['tikka', 'leaf spot', 'టిక్కా', 'ఆకుమచ్చ'] },
  { canonical: 'Fusarium Wilt', patterns: ['wilt', 'fusarium', 'వడలు తెగులు'] },
  { canonical: 'Root Rot', patterns: ['root rot', 'collar rot', 'stem rot', 'వేరుకుళ్ళు'] },
  { canonical: 'Mastitis', patterns: ['mastitis', 'udder infection', 'పొదుగు వాపు'] },
  { canonical: 'Foot and Mouth Disease (FMD)', patterns: ['fmd', 'foot and mouth', 'గాలికుంటు'] },
  { canonical: 'Hemorrhagic Septicemia (HS)', patterns: ['hemorrhagic septicemia', 'haemorrhagic septicaemia', 'గొంతువాపు'] },
  { canonical: 'Black Quarter (BQ)', patterns: ['black quarter', 'bq vaccine'] },
  { canonical: 'Brucellosis', patterns: ['brucellosis', 'brucella'] },
  { canonical: 'Lumpy Skin Disease (LSD)', patterns: ['lumpy skin', 'lsd'] },
  { canonical: 'Bloat / Tympany', patterns: ['bloat', 'tympany', 'కడుపు ఉబ్బరం'] },
  { canonical: 'Milk Fever', patterns: ['milk fever', 'hypocalcemia'] },
];

const SCHEME_DICTIONARY: DictionaryEntry[] = [
  { canonical: 'PM-KISAN', patterns: ['pm-kisan', 'pm kisan', 'pmkisan', 'kisan samman nidhi', 'పిఎం-కిసాన్', 'పీఎం కిసాన్'] },
  { canonical: 'PMFBY', patterns: ['pmfby', 'fasal bima', 'crop insurance', 'ఫసల్ బీమా', 'పంట బీమా'] },
  { canonical: 'Agriculture Infrastructure Fund (AIF)', patterns: ['agriculture infrastructure fund', 'agri infra fund', 'aif'] },
  { canonical: 'Annadata Sukhibhava', patterns: ['annadata sukhibhava', 'అన్నదాత సుఖీభవ'] },
  { canonical: 'Rythu Bharosa', patterns: ['rythu bharosa', 'రైతు భరోసా'] },
  { canonical: 'Kisan Credit Card (KCC)', patterns: ['kisan credit card', 'kcc', 'కిసాన్ క్రెడిట్ కార్డ్'] },
  { canonical: 'National Livestock Mission (NLM)', patterns: ['national livestock mission', 'nlm', 'dairy subsidy'] },
  { canonical: 'PM-KUSUM', patterns: ['pm-kusum', 'pm kusum', 'solar pump scheme'] },
  { canonical: 'Soil Health Card', patterns: ['soil health card'] },
];

const ANIMAL_DICTIONARY: DictionaryEntry[] = [
  { canonical: 'Dairy Cow', patterns: ['dairy cow', 'lactating cow', 'milch cow', 'cow', 'cows', 'cattle', 'aavu', 'పాల ఆవు', 'ఆవు', 'ఆవులు'] },
  { canonical: 'Buffalo', patterns: ['buffalo', 'buffaloes', 'murrah', 'gedhe', 'గేదె', 'గేదెలు'] },
  { canonical: 'Calf', patterns: ['calf', 'calves', 'heifer', 'దూడ'] },
  { canonical: 'Goat', patterns: ['goat', 'goats', 'మేక', 'మేకలు'] },
  { canonical: 'Sheep', patterns: ['sheep', 'గొర్రె', 'గొర్రెలు'] },
  { canonical: 'Poultry', patterns: ['poultry', 'broiler', 'layer', 'chicken', 'కోళ్ళు'] },
  { canonical: 'Livestock (General)', patterns: ['livestock', 'pashuvulu', 'pashuvu', 'పశువులు', 'పశుపోషణ'] },
];

const SYMPTOM_DICTIONARY: DictionaryEntry[] = [
  { canonical: 'Fever', patterns: ['fever', 'high temperature', 'జ్వరం'] },
  { canonical: 'Swollen udder', patterns: ['swollen udder', 'udder swelling', 'hard udder', 'పొదుగు వాపు'] },
  { canonical: 'Clots or blood in milk', patterns: ['clots in milk', 'flakes in milk', 'blood in milk', 'పాలలో గడ్డలు'] },
  { canonical: 'Loss of appetite', patterns: ['not eating', 'loss of appetite', 'off feed', 'మేత తినకపోవడం'] },
  { canonical: 'Drop in milk yield', patterns: ['drop in milk', 'low milk', 'reduced milk', 'పాల దిగుబడి తగ్గడం'] },
  { canonical: 'Mouth or hoof blisters', patterns: ['mouth blisters', 'salivation', 'foaming mouth', 'hoof lesions', 'నోటి పుండ్లు'] },
  { canonical: 'Diarrhea / Scours', patterns: ['diarrhea', 'diarrhoea', 'scours', 'loose motion', 'విరేచనాలు'] },
  { canonical: 'Yellowing leaves', patterns: ['yellowing', 'yellow leaves', 'chlorosis', 'ఆకులు పసుపు'] },
  { canonical: 'Wilting / Drying', patterns: ['wilting', 'drying up', 'dead heart', 'white ear', 'వడలిపోవడం'] },
  { canonical: 'Leaf spots / Lesions', patterns: ['brown spots', 'leaf lesions', 'spotted leaves', 'ఆకులపై మచ్చలు'] },
  { canonical: 'Heat stress / Panting', patterns: ['heat stress', 'panting', 'వేసవి తాపం'] },
];

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchDictionary(text: string, dictionary: DictionaryEntry[]): string[] {
  const lower = text.toLowerCase();
  const matches: string[] = [];

  for (const entry of dictionary) {
    const matched = entry.patterns.some((pattern) => {
      const isLatinOnly = /^[a-z0-9\s\-/]+$/i.test(pattern);
      if (isLatinOnly) {
        const regex = new RegExp(`(?<![a-z0-9])${escapeRegex(pattern.toLowerCase())}(?![a-z0-9])`, 'i');
        return regex.test(lower);
      }
      return text.includes(pattern);
    });
    if (matched) {
      matches.push(entry.canonical);
    }
  }
  return matches;
}

function extractRegexMatches(text: string, regex: RegExp): string[] {
  const results = new Set<string>();
  let match: RegExpExecArray | null;
  const clone = new RegExp(regex.source, regex.flags.includes('g') ? regex.flags : `${regex.flags}g`);
  while ((match = clone.exec(text)) !== null) {
    const value = match[0].trim();
    if (value) results.add(value);
  }
  return Array.from(results);
}

export function extractEntities(normalizedText: string): ExtractedEntities {
  const entities: ExtractedEntities = {};

  const assignIfNonEmpty = (key: keyof ExtractedEntities, values: string[]) => {
    if (values.length > 0) {
      entities[key] = values;
    }
  };

  assignIfNonEmpty('crop', matchDictionary(normalizedText, CROP_DICTIONARY));
  assignIfNonEmpty('soil_type', matchDictionary(normalizedText, SOIL_DICTIONARY));
  assignIfNonEmpty('location', matchDictionary(normalizedText, LOCATION_DICTIONARY));
  assignIfNonEmpty('district', matchDictionary(normalizedText, DISTRICT_DICTIONARY));
  assignIfNonEmpty('season', matchDictionary(normalizedText, SEASON_DICTIONARY));
  assignIfNonEmpty('fertilizer', matchDictionary(normalizedText, FERTILIZER_DICTIONARY));
  assignIfNonEmpty('pest', matchDictionary(normalizedText, PEST_DICTIONARY));
  assignIfNonEmpty('disease', matchDictionary(normalizedText, DISEASE_DICTIONARY));
  assignIfNonEmpty('scheme_name', matchDictionary(normalizedText, SCHEME_DICTIONARY));
  assignIfNonEmpty('animal_type', matchDictionary(normalizedText, ANIMAL_DICTIONARY));
  assignIfNonEmpty('symptoms', matchDictionary(normalizedText, SYMPTOM_DICTIONARY));

  // Land area extraction (English + Telugu)
  const landAreas = extractRegexMatches(
    normalizedText,
    /\b\d+(?:\.\d+)?\s*(?:acres?|acre|hectares?|hectare|ha|cents?|guntas?|ఎకరాలు|ఎకరం|హెక్టార్లు|హెక్టారు)\b/giu,
  );
  // Telugu numeric land area without ASCII word boundary before Telugu script
  const teluguLandAreas = extractRegexMatches(
    normalizedText,
    /\d+(?:\.\d+)?\s*(?:ఎకరాలు|ఎకరం|హెక్టార్లు|హెక్టారు|సెంట్లు)/gu,
  );
  assignIfNonEmpty('land_area', Array.from(new Set([...landAreas, ...teluguLandAreas])));

  // Animal age extraction (only when livestock/age context is present or explicit age units appear)
  const animalAges = extractRegexMatches(
    normalizedText,
    /\b\d+(?:\.\d+)?\s*(?:months?\s*old|years?\s*old|days?\s*old|months?|years?)\b|\d+(?:\.\d+)?\s*(?:నెలలు|నెలల|సంవత్సరాలు|సంవత్సరాల)/giu,
  );
  if (entities.animal_type || /calf|cow|buffalo|goat|sheep|heifer|vaccine|deworm|దూడ|ఆవు|గేదె/i.test(normalizedText)) {
    assignIfNonEmpty('animal_age', animalAges);
  }

  // Quantities (weights, volumes, currency, animal counts)
  const quantities = extractRegexMatches(
    normalizedText,
    /(?:₹|rs\.?\s*)\d[\d,]*(?:\.\d+)?(?:\s*(?:crores?|crore|lakhs?|lakh))?|\b\d+(?:\.\d+)?\s*(?:kg|g|grams?|litres?|liters?|ml|tonnes?|quintals?|bags?|cows?|buffaloes?|goats?|crores?|lakhs?)\b/gi,
  );
  assignIfNonEmpty('quantities', quantities);

  return entities;
}
