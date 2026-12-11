export interface PreprocessedQuery {
  original_text: string;
  normalized_text: string;
  canonical_feature_text: string;
  tokens: string[];
  filtered_tokens: string[];
}

const ENGLISH_STOPWORDS = new Set([
  'a',
  'an',
  'the',
  'is',
  'are',
  'am',
  'was',
  'were',
  'be',
  'been',
  'to',
  'of',
  'in',
  'on',
  'at',
  'for',
  'with',
  'by',
  'from',
  'as',
  'it',
  'this',
  'that',
  'these',
  'those',
  'my',
  'our',
  'your',
  'me',
  'i',
  'we',
  'you',
  'and',
  'or',
  'but',
  'if',
  'can',
  'should',
  'would',
  'could',
  'do',
  'does',
  'did',
  'what',
  'which',
  'how',
  'when',
  'where',
  'please',
  'tell',
  'about',
  'give',
]);

const TELUGU_STOPWORDS = new Set([
  'మరియు',
  'లేదా',
  'కోసం',
  'లో',
  'కు',
  'కి',
  'ని',
  'ను',
  'గా',
  'ఏ',
  'ఏమిటి',
  'ఎలా',
  'ఎప్పుడు',
  'ఎక్కడ',
  'నాకు',
  'మాకు',
  'చెప్పండి',
  'గురించి',
  'ఉండాలి',
  'ఉన్నాయి',
  'ఉంది',
]);

// Bilingual Telugu -> canonical English concept glossary for downstream ML features & hybrid search
const TELUGU_TO_CANONICAL_GLOSSARY: [string, string][] = [
  // Agriculture: crops, soil, fertilizers, pests, diseases, irrigation
  ['వరి', 'paddy rice'],
  ['వేరుశనగ', 'groundnut peanut'],
  ['పత్తి', 'cotton'],
  ['మొక్కజొన్న', 'maize corn'],
  ['మిరప', 'chilli'],
  ['చెరకు', 'sugarcane'],
  ['కంది', 'redgram pigeonpea'],
  ['మినుము', 'blackgram'],
  ['శనగ', 'bengalgram chickpea'],
  ['పంట', 'crop agriculture'],
  ['పంటలు', 'crops agriculture'],
  ['విత్తనాలు', 'seeds sowing'],
  ['విత్తనం', 'seed sowing'],
  ['నాట్లు', 'transplanting sowing'],
  ['ఎరువులు', 'fertilizer nutrients'],
  ['ఎరువు', 'fertilizer nutrients'],
  ['యూరియా', 'urea fertilizer'],
  ['డిఎపి', 'dap fertilizer'],
  ['పొటాష్', 'potash mop fertilizer'],
  ['జింక్', 'zinc sulphate fertilizer'],
  ['జిప్సం', 'gypsum fertilizer'],
  ['పురుగు', 'pest insect'],
  ['పురుగులు', 'pests insects'],
  ['కాండం తొలుచు', 'stem borer pest'],
  ['దోమపోటు', 'brown planthopper bph pest'],
  ['కత్తెర పురుగు', 'fall armyworm pest'],
  ['గులాబీ రంగు పురుగు', 'pink bollworm pest'],
  ['తెల్లదోమ', 'whitefly pest'],
  ['పేనుబంక', 'aphids pest'],
  ['తెగులు', 'disease blight'],
  ['అగ్గితెగులు', 'blast disease'],
  ['ఎండు తెగులు', 'blight wilt disease'],
  ['ఆకుమచ్చ', 'leaf spot tikka disease'],
  ['నల్లరేగడి', 'black cotton soil'],
  ['ఎర్ర నేల', 'red soil'],
  ['నేల', 'soil'],
  ['నీరు', 'irrigation water'],
  ['నీటిపారుదల', 'irrigation water'],
  ['ఖరీఫ్', 'kharif season'],
  ['రబీ', 'rabi season'],
  ['వేసవి', 'summer season'],
  ['దిగుబడి', 'yield harvest'],
  // Schemes & eligibility
  ['ప్రభుత్వ పథకం', 'government scheme'],
  ['ప్రభుత్వ పథకాలు', 'government schemes'],
  ['పథకం', 'scheme subsidy'],
  ['పథకాలు', 'schemes subsidies'],
  ['రాయితీ', 'subsidy scheme'],
  ['సబ్సిడీ', 'subsidy scheme'],
  ['పిఎం-కిసాన్', 'pm-kisan scheme'],
  ['పీఎం కిసాన్', 'pm-kisan scheme'],
  ['ఫసల్ బీమా', 'pmfby crop insurance scheme'],
  ['పంట బీమా', 'crop insurance pmfby scheme'],
  ['అన్నదాత సుఖీభవ', 'annadata sukhibhava scheme andhra pradesh'],
  ['రైతు భరోసా', 'rythu bharosa scheme'],
  ['కిసాన్ క్రెడిట్ కార్డ్', 'kisan credit card kcc scheme'],
  ['అర్హత', 'eligibility eligible'],
  ['దరఖాస్తు', 'application apply scheme'],
  ['పత్రాలు', 'documents required scheme'],
  ['భూమి', 'land cultivable'],
  ['ఎకరాలు', 'acres land'],
  ['ఎకరం', 'acre land'],
  ['ఆదాయపు పన్ను', 'income tax'],
  // Livestock & dairy
  ['పాల ఆవు', 'dairy cow milk'],
  ['ఆవు', 'cow dairy cattle'],
  ['ఆవులు', 'cows dairy cattle'],
  ['గేదె', 'buffalo dairy'],
  ['గేదెలు', 'buffaloes dairy'],
  ['దూడ', 'calf livestock'],
  ['మేక', 'goat livestock'],
  ['మేకలు', 'goats livestock'],
  ['గొర్రె', 'sheep livestock'],
  ['కోళ్ళు', 'poultry'],
  ['పశువులు', 'livestock cattle'],
  ['పశుపోషణ', 'livestock animal husbandry'],
  ['మేత', 'feed fodder ration'],
  ['పచ్చి మేత', 'green fodder feed'],
  ['దాణా', 'concentrate feed ration'],
  ['ఖనిజ మిశ్రమం', 'mineral mixture feed'],
  ['పాలు', 'milk dairy'],
  ['పాల దిగుబడి', 'milk yield dairy'],
  ['పొదుగు వాపు', 'mastitis udder swollen livestock disease'],
  ['గాలికుంటు', 'fmd foot and mouth disease vaccination livestock'],
  ['గొంతువాపు', 'hemorrhagic septicemia hs vaccination livestock'],
  ['టీకా', 'vaccination vaccine livestock'],
  ['టీకాలు', 'vaccinations vaccine livestock'],
  ['నట్టల మందు', 'deworming livestock'],
  ['జ్వరం', 'fever symptom'],
  ['సంరక్షణ', 'care management'],
  ['పశువైద్య', 'veterinary doctor livestock'],
  // Romanized Telugu aliases
  ['vari', 'paddy rice'],
  ['panta', 'crop agriculture'],
  ['eruvulu', 'fertilizer nutrients'],
  ['eruvu', 'fertilizer nutrients'],
  ['purugu', 'pest insect'],
  ['tegulu', 'disease blight'],
  ['pathakam', 'government scheme'],
  ['pathakalu', 'government schemes'],
  ['arhatha', 'eligibility eligible'],
  ['aavu', 'cow dairy'],
  ['gedhe', 'buffalo dairy'],
  ['pashuvulu', 'livestock cattle'],
  ['teeka', 'vaccination livestock'],
  ['podugu', 'udder mastitis livestock'],
  ['verusenaga', 'groundnut'],
  ['mokkajonna', 'maize'],
  ['patti', 'cotton'],
];

export function preprocessQuery(rawText: string): PreprocessedQuery {
  const original = rawText;

  // Unicode NFC normalization + strip zero-width chars + collapse spaces
  const normalized = rawText
    .normalize('NFC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

  // Build bilingual canonical feature text by appending mapped English concepts
  const lowerNormalized = normalized.toLowerCase();
  const appendedConcepts: string[] = [];
  for (const [sourceTerm, canonical] of TELUGU_TO_CANONICAL_GLOSSARY) {
    if (/^[a-z]+$/.test(sourceTerm)) {
      const wordRegex = new RegExp(`\\b${sourceTerm}\\b`, 'i');
      if (wordRegex.test(lowerNormalized)) {
        appendedConcepts.push(canonical);
      }
    } else if (normalized.includes(sourceTerm)) {
      appendedConcepts.push(canonical);
    }
  }

  const canonicalFeatureText =
    appendedConcepts.length > 0
      ? `${lowerNormalized} ${appendedConcepts.join(' ')}`
      : lowerNormalized;

  // Unicode-aware tokenization preserving English words, hyphenated scheme slugs, numbers, and Telugu words
  const tokens = canonicalFeatureText
    .replace(/[^\p{L}\p{M}\p{N}\s-]/gu, ' ')
    .split(/\s+/)
    .map((t) => t.replace(/^-+|-+$/g, ''))
    .filter((t) => t.length > 0);

  const filteredTokens = tokens.filter(
    (token) => !ENGLISH_STOPWORDS.has(token) && !TELUGU_STOPWORDS.has(token),
  );

  return {
    original_text: original,
    normalized_text: normalized,
    canonical_feature_text: canonicalFeatureText,
    tokens,
    filtered_tokens: filteredTokens,
  };
}
