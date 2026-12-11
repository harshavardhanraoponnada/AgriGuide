import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ExternalLink, Search } from 'lucide-react';
import { MediaFrame } from '../components/MediaFrame';
import { AGRICULTURE_TOPICS, filterAgricultureTopics } from '../data/referenceCatalog';

const CROP_FILTERS = ['All', 'Paddy', 'Groundnut', 'Cotton', 'Maize', 'General Soil & Water'] as const;

const VERIFIED_SOURCES = [
  {
    name: 'Indian Council of Agricultural Research (ICAR)',
    scope: 'National crop research institutes (IIRR, CICR, IIMR)',
    url: 'https://icar.org.in',
  },
  {
    name: 'Acharya N.G. Ranga Agricultural University (ANGRAU)',
    scope: 'Andhra Pradesh crop packages, Vyavasaya Panchangam & regional advisories',
    url: 'https://angrau.ac.in',
  },
  {
    name: 'Krishi Vigyan Kendras (KVKs)',
    scope: 'District-level farm testing, soil health & IPM bulletins',
    url: 'https://kvk.icar.gov.in',
  },
  {
    name: 'Andhra Pradesh Department of Agriculture',
    scope: 'State seasonal advisories, seed distribution & Rythu Seva Kendras',
    url: 'https://apagrisnet.gov.in',
  },
];

export function AgriculturePage() {
  const [selectedCrop, setSelectedCrop] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const filteredTopics = useMemo(
    () => filterAgricultureTopics(AGRICULTURE_TOPICS, selectedCrop, searchQuery),
    [selectedCrop, searchQuery],
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 lg:py-14">
      {/* Header Banner */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch pb-10 border-b border-slate-200/80">
        <div className="lg:col-span-7 flex flex-col justify-center">
          <p className="text-sm font-medium text-agri-700">
            Agriculture RAG Domain · Andhra Pradesh Priority Crops
          </p>
          <h1 className="mt-2 text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
            Crop cultivation, soil health & pest advisory
          </h1>
          <p className="mt-3 text-base text-slate-600 leading-relaxed max-w-2xl">
            Browse verified agricultural topics for Paddy, Groundnut, Cotton, and Maize sourced from
            ICAR, ANGRAU, KVKs, and State Agriculture Departments. Every topic connects directly to
            the AgriGuide AI Assistant for tailored follow-up questions.
          </p>
        </div>
        <div className="lg:col-span-5">
          <MediaFrame
            src="/src/assets/images/domain_agriculture_crop_1796972713849.jpg"
            alt="Healthy ripening paddy stalks in Andhra Pradesh farmland"
            aspectClass="aspect-[4/3] lg:h-56 w-full"
            className="rounded-xl border border-slate-200/80"
            fallbackTitle="Agriculture Knowledge Base"
          />
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="py-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200/80">
        <div
          role="group"
          aria-label="Filter by crop"
          className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg"
        >
          {CROP_FILTERS.map((crop) => (
            <button
              key={crop}
              type="button"
              onClick={() => setSelectedCrop(crop)}
              className={`px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                selectedCrop === crop
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {crop}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-80">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <label htmlFor="agriculture-search" className="sr-only">
            Search agricultural topics
          </label>
          <input
            id="agriculture-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search crops, fertilizers, pests..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-agri-700 focus:ring-2 focus:ring-agri-700/15"
          />
        </div>
      </div>

      {/* Topic Grid */}
      <section aria-label="Agricultural advisory topics" className="py-8">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold text-slate-900">
            Reference advisory topics{' '}
            <span className="font-mono text-sm font-normal text-slate-500 tabular-nums">
              ({filteredTopics.length})
            </span>
          </h2>
          {(selectedCrop !== 'All' || searchQuery) && (
            <button
              type="button"
              onClick={() => {
                setSelectedCrop('All');
                setSearchQuery('');
              }}
              className="text-xs font-medium text-agri-700 hover:text-agri-800 whitespace-nowrap"
            >
              Clear filters
            </button>
          )}
        </div>

        {filteredTopics.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
            <p className="text-sm font-medium text-slate-900">
              No reference topics match &ldquo;{searchQuery}&rdquo;
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Try clearing filters or ask the AgriGuide AI Assistant directly.
            </p>
            <Link
              to={`/assistant?q=${encodeURIComponent(searchQuery)}`}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-agri-700 rounded-lg hover:bg-agri-800"
            >
              Ask AI Assistant
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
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
                    <span className="font-medium text-agri-700">{topic.crop}</span>
                    <span aria-hidden="true">·</span>
                    <span>{topic.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{topic.season}</span>
                  </div>
                  <h3 className="mt-2 text-lg font-semibold text-slate-900">{topic.title}</h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">{topic.summary}</p>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-100 space-y-3">
                  <div className="text-xs text-slate-500">
                    <span className="font-medium text-slate-700">{topic.sourceOrganization}</span>
                    <span aria-hidden="true"> · </span>
                    <span>{topic.region}</span>
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono tabular-nums">Verified {topic.lastVerifiedDate}</span>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <Link
                      to={`/assistant?q=${encodeURIComponent(topic.sampleQuestion)}`}
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-agri-700 hover:text-agri-800 whitespace-nowrap"
                    >
                      Ask Assistant about this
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

      {/* Official Sources Table */}
      <section className="pt-8 border-t border-slate-200/80">
        <h2 className="text-lg font-semibold text-slate-900 mb-4">
          Verified agricultural advisory institutions
        </h2>
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
          {VERIFIED_SOURCES.map((src) => (
            <div
              key={src.name}
              className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div>
                <p className="text-sm font-semibold text-slate-900">{src.name}</p>
                <p className="text-xs text-slate-500">{src.scope}</p>
              </div>
              <a
                href={src.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-agri-700 hover:text-agri-800 whitespace-nowrap shrink-0"
              >
                Visit portal
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
