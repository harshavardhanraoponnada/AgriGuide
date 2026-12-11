import { Link } from 'react-router-dom';
import { ArrowRight, Mic, Search, ShieldCheck, Layers } from 'lucide-react';
import { MediaFrame } from '../components/MediaFrame';
import { useLanguage } from '../context/LanguageContext';

const HERO_IMG = '/src/assets/images/hero_andhra_paddy_1796972710169.jpg';
const AGRI_IMG = '/src/assets/images/domain_agriculture_crop_1796972713849.jpg';
const SCHEMES_IMG = '/src/assets/images/domain_schemes_farmer_1796972711742.jpg';
const LIVESTOCK_IMG = '/src/assets/images/domain_livestock_dairy_1796972711772.jpg';

const KEY_CAPABILITIES = [
  {
    num: '01',
    title: 'Independent Multilingual NLP Pipeline',
    description:
      'Detects English and Telugu queries, normalizes agricultural terminology, extracts crops, soil types, districts, and animal symptoms, and routes questions without relying on the LLM for classification.',
    span: 'lg:col-span-2',
    icon: Layers,
  },
  {
    num: '02',
    title: 'Hybrid Dense + BM25 Retrieval',
    description:
      'Combines multilingual vector similarity and BM25 keyword matching via Reciprocal Rank Fusion across three logically isolated domain indexes.',
    span: 'lg:col-span-1',
    icon: Search,
  },
  {
    num: '03',
    title: 'Rule-Based Scheme Eligibility Engine',
    description:
      'Evaluates structured government criteria outside the LLM to report Eligible, Not eligible, or Needs more information with official rule versions.',
    span: 'lg:col-span-1',
    icon: ShieldCheck,
  },
  {
    num: '04',
    title: 'Vachana AI Voice Interaction (MP3)',
    description:
      'Speak naturally in English or Telugu, review or edit the recognized transcript before submitting, and listen to validated MP3 audio responses on demand.',
    span: 'lg:col-span-2',
    icon: Mic,
  },
] as const;

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Ask by Text or Voice',
    detail: 'Type in English or Telugu, or record your question for Vachana AI speech transcription.',
  },
  {
    step: '02',
    title: 'NLP Understanding & Routing',
    detail: 'Language detection, intent classification, entity extraction, and single or mixed-domain routing.',
  },
  {
    step: '03',
    title: 'Isolated Domain RAG & Eligibility',
    detail: 'Hybrid retrieval pulls verified documents from Agriculture, Schemes, or Livestock pipelines.',
  },
  {
    step: '04',
    title: 'Grounded Answer & Source Citations',
    detail: 'Gemini synthesizes an evidence-backed response with citations and optional MP3 playback.',
  },
] as const;

export function LandingPage() {
  const { isTeluguUI } = useLanguage();

  return (
    <div>
      {/* Hero Split Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-12 pb-16 lg:pt-16 lg:pb-20 border-b border-slate-200/80">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-sm font-medium text-agri-700">
              {isTeluguUI
                ? 'అగ్రిగైడ్ · తెలుగు & ఇంగ్లీష్ వ్యవసాయ సలహా వేదిక'
                : 'AgriGuide · English & Telugu Agricultural Advisory Platform'}
            </p>
            <h1 className="mt-3 text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 leading-[1.1]">
              {isTeluguUI
                ? 'రైతుల కోసం ఆధారాలతో కూడిన వ్యవసాయ, పథకాలు మరియు పశుపోషణ సమాచారం'
                : 'Reliable, source-grounded guidance for Indian farmers'}
            </h1>
            <p className="mt-5 text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
              Ask questions by text or voice in English or Telugu. AgriGuide routes every query
              through dedicated RAG pipelines for crop cultivation, government scheme eligibility,
              and livestock management—always citing verified agricultural sources.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                to="/assistant"
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-agri-700 rounded-lg hover:bg-agri-800 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-agri-700"
              >
                Ask AI Assistant
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <Link
                to="/schemes"
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-agri-700"
              >
                Check Scheme Eligibility
              </Link>
            </div>

            <div className="mt-8 pt-6 border-t border-slate-200/80 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500">
              <span>ICAR & ANGRAU Crop Guides</span>
              <span aria-hidden="true">·</span>
              <span>Central & AP Scheme Rules</span>
              <span aria-hidden="true">·</span>
              <span>NDDB & DAHD Livestock Care</span>
            </div>
          </div>

          <div className="lg:col-span-6 flex">
            <MediaFrame
              src={HERO_IMG}
              alt="Terraced green paddy fields and irrigation canal in Andhra Pradesh at morning light"
              aspectClass="aspect-[16/9] lg:aspect-auto lg:h-full w-full"
              className="rounded-xl border border-slate-200/80"
              fallbackTitle="Andhra Pradesh Paddy Cultivation"
            />
          </div>
        </div>
      </section>

      {/* Three Domain Sections */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16 lg:py-20 border-b border-slate-200/80">
        <div className="max-w-2xl mb-12">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Three specialized knowledge domains
          </h2>
          <p className="mt-2 text-base text-slate-600">
            Separate document ingestion, vector indexes, and verification workflows keep crop
            agronomy, scheme rules, and veterinary guidance accurate and easy to audit.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Agriculture */}
          <article className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
            <MediaFrame
              src={AGRI_IMG}
              alt="Ripening paddy rice panicle and fertile soil in morning light"
              aspectClass="aspect-[4/3]"
              fallbackTitle="Agriculture RAG"
            />
            <div className="p-6 flex-1 flex flex-col justify-between">
              <div>
                <p className="text-xs text-slate-500">
                  Agriculture RAG <span aria-hidden="true">·</span> ICAR, ANGRAU & KVKs
                </p>
                <h3 className="mt-2 text-xl font-semibold text-slate-900">
                  Crop & Soil Advisory
                </h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Evidence-backed cultivation guides for Paddy, Groundnut, Cotton, and Maize
                  covering soil testing, fertilizer timing, irrigation stages, and pest management.
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
                <Link
                  to="/agriculture"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-agri-700 hover:text-agri-800 whitespace-nowrap"
                >
                  Explore Agriculture
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
                <Link
                  to="/assistant?q=Which%20fertilizer%20is%20suitable%20for%20Kharif%20paddy%3F"
                  className="text-xs font-medium text-slate-500 hover:text-slate-900 whitespace-nowrap"
                >
                  Ask sample query
                </Link>
              </div>
            </div>
          </article>

          {/* Government Schemes */}
          <article className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
            <MediaFrame
              src={SCHEMES_IMG}
              alt="South Indian farmer reviewing agricultural land records beside cultivated fields"
              aspectClass="aspect-[4/3]"
              fallbackTitle="Government Schemes RAG"
            />
            <div className="p-6 flex-1 flex flex-col justify-between">
              <div>
                <p className="text-xs text-slate-500">
                  Government Schemes RAG <span aria-hidden="true">·</span> Central & AP State
                </p>
                <h3 className="mt-2 text-xl font-semibold text-slate-900">
                  Schemes & Eligibility
                </h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Verified information on PM-KISAN, PMFBY crop insurance, Agriculture Infrastructure
                  Fund, and Andhra Pradesh welfare schemes backed by deterministic rule checks.
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
                <Link
                  to="/schemes"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-agri-700 hover:text-agri-800 whitespace-nowrap"
                >
                  Check Eligibility
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
                <Link
                  to="/assistant?q=Am%20I%20eligible%20for%20PM-KISAN%3F"
                  className="text-xs font-medium text-slate-500 hover:text-slate-900 whitespace-nowrap"
                >
                  Ask sample query
                </Link>
              </div>
            </div>
          </article>

          {/* Livestock */}
          <article className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
            <MediaFrame
              src={LIVESTOCK_IMG}
              alt="Murrah buffaloes and dairy cow resting with fresh green fodder in a shaded dairy shed"
              aspectClass="aspect-[4/3]"
              fallbackTitle="Livestock RAG"
            />
            <div className="p-6 flex-1 flex flex-col justify-between">
              <div>
                <p className="text-xs text-slate-500">
                  Livestock RAG <span aria-hidden="true">·</span> NDDB, DAHD & MANAGE
                </p>
                <h3 className="mt-2 text-xl font-semibold text-slate-900">
                  Dairy & Livestock Care
                </h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Balanced feed rations, summer heat management, clean milk hygiene, and preventive
                  vaccination schedules—with clear veterinary referral safety boundaries.
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
                <Link
                  to="/livestock"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-agri-700 hover:text-agri-800 whitespace-nowrap"
                >
                  Explore Livestock
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
                <Link
                  to="/assistant?q=What%20should%20I%20feed%20my%20lactating%20dairy%20cow%3F"
                  className="text-xs font-medium text-slate-500 hover:text-slate-900 whitespace-nowrap"
                >
                  Ask sample query
                </Link>
              </div>
            </div>
          </article>
        </div>
      </section>

      {/* Key Capabilities Asymmetric Bento */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16 lg:py-20 border-b border-slate-200/80">
        <div className="max-w-2xl mb-10">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Built for verifiable agricultural AI
          </h2>
          <p className="mt-2 text-base text-slate-600">
            Every recommendation separates query understanding, retrieval evidence, deterministic
            scheme rules, and language synthesis so answers stay transparent.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {KEY_CAPABILITIES.map((cap) => {
            const Icon = cap.icon;
            return (
              <div
                key={cap.num}
                className={`${cap.span} bg-white border border-slate-200 rounded-xl p-6 sm:p-8 flex flex-col justify-between`}
              >
                <div className="flex items-center justify-between mb-6">
                  <span className="font-mono text-xs font-medium text-slate-500 tabular-nums">
                    {cap.num}
                  </span>
                  <Icon className="w-5 h-5 text-agri-700" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-slate-900">{cap.title}</h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed max-w-xl">
                    {cap.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* How It Works */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16 lg:py-20 border-b border-slate-200/80">
        <div className="max-w-2xl mb-10">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            How AgriGuide answers a farmer&apos;s question
          </h2>
          <p className="mt-2 text-base text-slate-600">
            Single-domain and mixed-domain queries (such as paddy cultivation paired with dairy
            support schemes) flow through four clear stages.
          </p>
        </div>

        <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {WORKFLOW_STEPS.map((item) => (
            <li
              key={item.step}
              className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col"
            >
              <span className="font-mono text-xs font-semibold text-agri-700 tabular-nums">
                Step {item.step}
              </span>
              <h3 className="mt-3 text-base font-semibold text-slate-900">{item.title}</h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">{item.detail}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Closing CTA */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
        <div className="bg-agri-900 text-white rounded-2xl p-8 sm:p-12 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="max-w-2xl">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Start a multilingual advisory session
            </h2>
            <p className="mt-3 text-sm sm:text-base text-emerald-100/90 leading-relaxed">
              Ask about crop fertilizers, Andhra Pradesh and central farmer schemes, or dairy
              cattle management in English or Telugu—with source references on every answer.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 shrink-0">
            <Link
              to="/assistant"
              className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-agri-900 bg-white rounded-lg hover:bg-emerald-50 transition-colors whitespace-nowrap shrink-0"
            >
              Open AI Assistant
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
            <Link
              to="/about"
              className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white border border-emerald-300/40 rounded-lg hover:bg-agri-800 transition-colors whitespace-nowrap shrink-0"
            >
              Project Architecture
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
