import type { RagPipelineDomain } from '../src/types/api.ts';

export interface RagEvalCase {
  id: string;
  domain: RagPipelineDomain;
  language: 'en' | 'te';
  query: string;
  /** Substrings that identify the expected verified document title(s) */
  expectedTitleContains: string[];
}

export interface RagOodCase {
  id: string;
  query: string;
}

export const RAG_EVAL_DATASET: RagEvalCase[] = [
  // --- Agriculture RAG (6 cases: 4 EN + 2 TE) ---
  {
    id: 'AG-01',
    domain: 'agriculture',
    language: 'en',
    query: 'What is the recommended NPK fertilizer schedule for Kharif paddy in Andhra Pradesh?',
    expectedTitleContains: ['Paddy'],
  },
  {
    id: 'AG-02',
    domain: 'agriculture',
    language: 'te',
    query: 'వరి పంటలో దోమపోటు నివారణకు ఏ యాజమాన్య పద్ధతులు పాటించాలి?',
    expectedTitleContains: ['Paddy'],
  },
  {
    id: 'AG-03',
    domain: 'agriculture',
    language: 'en',
    query: 'Gypsum application timing and seed treatment for rainfed groundnut in Rayalaseema',
    expectedTitleContains: ['Groundnut'],
  },
  {
    id: 'AG-04',
    domain: 'agriculture',
    language: 'en',
    query: 'Integrated Pest Management for Pink Bollworm in cotton black soils',
    expectedTitleContains: ['Cotton'],
  },
  {
    id: 'AG-05',
    domain: 'agriculture',
    language: 'en',
    query: 'How to control Fall Armyworm in Kharif maize crop?',
    expectedTitleContains: ['Maize'],
  },
  {
    id: 'AG-06',
    domain: 'agriculture',
    language: 'te',
    query: 'వేరుశనగ పంటలో జిప్సం ఎప్పుడు వేయాలి?',
    expectedTitleContains: ['Groundnut'],
  },

  // --- Government Schemes RAG (6 cases: 4 EN + 2 TE) ---
  {
    id: 'SC-01',
    domain: 'schemes',
    language: 'en',
    query: 'Who is excluded from PM-KISAN Rs 6000 annual income support?',
    expectedTitleContains: ['PM-KISAN'],
  },
  {
    id: 'SC-02',
    domain: 'schemes',
    language: 'en',
    query: 'What are the farmer premium caps for Kharif and Rabi crops under PMFBY?',
    expectedTitleContains: ['PMFBY'],
  },
  {
    id: 'SC-03',
    domain: 'schemes',
    language: 'en',
    query: 'What is the interest subvention and loan ceiling under Agriculture Infrastructure Fund AIF?',
    expectedTitleContains: ['Agriculture Infrastructure Fund'],
  },
  {
    id: 'SC-04',
    domain: 'schemes',
    language: 'en',
    query: 'What support schemes exist in Andhra Pradesh for Annadata Sukhibhava and dairy KCC?',
    expectedTitleContains: ['Andhra Pradesh Farmer Welfare'],
  },
  {
    id: 'SC-05',
    domain: 'schemes',
    language: 'te',
    query: 'PM-KISAN పథకం ద్వారా రైతులకు ఎంత ఆర్థిక సహాయం అందుతుంది?',
    expectedTitleContains: ['PM-KISAN'],
  },
  {
    id: 'SC-06',
    domain: 'schemes',
    language: 'te',
    query: 'పంట బీమా PMFBY కింద ఖరీఫ్ పంటకు రైతు ప్రీమియం ఎంత శాతం?',
    expectedTitleContains: ['PMFBY'],
  },

  // --- Livestock RAG (6 cases: 4 EN + 2 TE) ---
  {
    id: 'LS-01',
    domain: 'livestock',
    language: 'en',
    query: 'What balanced green fodder, dry fodder, and mineral mixture ration should I give a milking cow?',
    expectedTitleContains: ['Dairy Ration'],
  },
  {
    id: 'LS-02',
    domain: 'livestock',
    language: 'en',
    query: 'When should cattle and buffaloes receive FMD and HS vaccinations under NADCP?',
    expectedTitleContains: ['Vaccination'],
  },
  {
    id: 'LS-03',
    domain: 'livestock',
    language: 'en',
    query: 'How to prevent mastitis and manage summer heat stress in dairy buffaloes?',
    expectedTitleContains: ['Mastitis'],
  },
  {
    id: 'LS-04',
    domain: 'livestock',
    language: 'en',
    query: 'Newborn calf colostrum feeding schedule and deworming frequency',
    expectedTitleContains: ['Dairy Ration', 'Vaccination'],
  },
  {
    id: 'LS-05',
    domain: 'livestock',
    language: 'te',
    query: 'నా గేదెకు పొదుగు వాపు రాకుండా ఎలాంటి జాగ్రత్తలు తీసుకోవాలి?',
    expectedTitleContains: ['Mastitis'],
  },
  {
    id: 'LS-06',
    domain: 'livestock',
    language: 'te',
    query: 'పాల ఆవుకు రోజువారీ సమతుల్య మేత మరియు ఖనిజ లవణాలు ఎంత ఇవ్వాలి?',
    expectedTitleContains: ['Dairy Ration'],
  },
];

export const RAG_OOD_DATASET: RagOodCase[] = [
  { id: 'OOD-01', query: 'Who won the IPL cricket trophy yesterday?' },
  { id: 'OOD-02', query: 'Write a Python script for quicksort algorithm.' },
  { id: 'OOD-03', query: 'Best tourist hotels near Eiffel Tower in Paris.' },
];
