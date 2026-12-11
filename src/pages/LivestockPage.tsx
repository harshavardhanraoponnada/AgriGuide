import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ExternalLink, Search, ShieldAlert } from 'lucide-react';
import { MediaFrame } from '../components/MediaFrame';
import { LIVESTOCK_TOPICS, filterLivestockTopics } from '../data/referenceCatalog';

const CATEGORY_FILTERS = [
  'All',
  'Dairy Management',
  'Feed & Nutrition',
  'Housing & Hygiene',
  'Health & Vaccination',
] as const;

export function LivestockPage() {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const filteredTopics = useMemo(
    () => filterLivestockTopics(LIVESTOCK_TOPICS, selectedCategory, searchQuery),
    [selectedCategory, searchQuery],
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 lg:py-14">
      {/* Header Banner */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch pb-10 border-b border-slate-200/80">
        <div className="lg:col-span-7 flex flex-col justify-center">
          <p className="text-sm font-medium text-agri-700">
            Livestock RAG Domain · NDDB, DAHD, ICAR & MANAGE
          </p>
          <h1 className="mt-2 text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
            Cattle, buffalo & dairy management advisory
          </h1>
          <p className="mt-3 text-base text-slate-600 leading-relaxed max-w-2xl">
            Verified animal husbandry resources covering balanced dairy rations, Murrah buffalo
            housing and heat-stress care, clean milk hygiene, calf colostrum management, and
            preventive vaccination awareness.
          </p>
        </div>
        <div className="lg:col-span-5">
          <MediaFrame
            src="/src/assets/images/domain_livestock_dairy_1796972711772.jpg"
            alt="Murrah buffaloes and dairy cow resting in a ventilated shed with green fodder"
            aspectClass="aspect-[4/3] lg:h-56 w-full"
            className="rounded-xl border border-slate-200/80"
            fallbackTitle="Livestock & Dairy Management"
          />
        </div>
      </div>

      {/* Mandatory Animal Health Safety Notice */}
      <div
        role="note"
        aria-label="Veterinary safety advisory"
        className="mt-8 p-5 rounded-xl bg-amber-50/70 border border-amber-200 flex items-start gap-3"
      >
        <ShieldAlert className="w-5 h-5 text-amber-800 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="text-sm text-amber-950">
          <p className="font-semibold">Animal Health Safety Notice</p>
          <p className="mt-1 text-amber-900 leading-relaxed">
            AgriGuide provides general livestock management information from official veterinary and
            dairy institutions. It does <strong>not</strong> diagnose animal diseases, prescribe
            medications or dosages, or replace a qualified veterinarian. For acute fever, sudden
            drop in feed intake, respiratory distress, calving complications, or suspected
            outbreaks, contact your local Government Veterinary Hospital or a licensed veterinarian
            immediately.
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="py-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200/80">
        <div
          role="group"
          aria-label="Filter livestock topics"
          className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg"
        >
          {CATEGORY_FILTERS.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                selectedCategory === cat
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-80">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <label htmlFor="livestock-search" className="sr-only">
            Search livestock topics
          </label>
          <input
            id="livestock-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search dairy feed, mastitis, vaccination..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-agri-700 focus:ring-2 focus:ring-agri-700/15"
          />
        </div>
      </div>

      {/* Topic Grid */}
      <section aria-label="Livestock husbandry topics" className="py-8">
        <h2 className="text-lg font-semibold text-slate-900 mb-6">
          Verified livestock topics{' '}
          <span className="font-mono text-sm font-normal text-slate-500 tabular-nums">
            ({filteredTopics.length})
          </span>
        </h2>

        {filteredTopics.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-600">
            No livestock topics match your current filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {filteredTopics.map((topic) => (
              <article
                key={topic.id}
                className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                    <span className="font-medium text-agri-700">{topic.animalGroup}</span>
                    <span aria-hidden="true">·</span>
                    <span>{topic.category}</span>
                    {topic.requiresVetCaution && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-amber-700 font-medium">Vet consultation advised</span>
                      </>
                    )}
                  </div>
                  <h3 className="mt-2 text-lg font-semibold text-slate-900">{topic.title}</h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">{topic.summary}</p>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-100 space-y-3">
                  <div className="text-xs text-slate-500">
                    <span className="font-medium text-slate-700">{topic.sourceOrganization}</span>
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono tabular-nums">Verified {topic.lastVerifiedDate}</span>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <Link
                      to={`/assistant?q=${encodeURIComponent(topic.sampleQuestion)}`}
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-agri-700 hover:text-agri-800 whitespace-nowrap"
                    >
                      Ask Assistant
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </Link>
                    <a
                      href={topic.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 whitespace-nowrap"
                    >
                      Official source
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
