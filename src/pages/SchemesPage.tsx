import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, ExternalLink, HelpCircle, Search, XCircle } from 'lucide-react';
import { MediaFrame } from '../components/MediaFrame';
import { SCHEME_CATALOG, filterSchemes, type SchemeReferenceItem } from '../data/referenceCatalog';
import { ApiError, checkSchemeEligibility, fetchSchemes } from '../services/apiClient';
import type { EligibilityAssessmentResult } from '../types/api';

const LEVEL_FILTERS = ['All', 'Central', 'Andhra Pradesh'] as const;

export function SchemesPage() {
  const [schemes, setSchemes] = useState<SchemeReferenceItem[]>(SCHEME_CATALOG);
  const [loadingSchemes, setLoadingSchemes] = useState<boolean>(true);
  const [schemesSource, setSchemesSource] = useState<'database' | 'fallback'>('database');
  const [levelFilter, setLevelFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedSlug, setSelectedSlug] = useState<string>(SCHEME_CATALOG[0].slug);

  const [formValues, setFormValues] = useState<Record<string, string>>({});
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<EligibilityAssessmentResult | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingSchemes(true);
    fetchSchemes()
      .then((data) => {
        if (!active) return;
        if (data.schemes.length > 0) {
          setSchemes(data.schemes);
          setSchemesSource('database');
          setSelectedSlug((prev) =>
            data.schemes.some((s) => s.slug === prev) ? prev : data.schemes[0].slug,
          );
        }
      })
      .catch(() => {
        if (!active) return;
        setSchemesSource('fallback');
      })
      .finally(() => {
        if (active) setLoadingSchemes(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredSchemes = useMemo(
    () => filterSchemes(schemes, levelFilter, searchQuery),
    [schemes, levelFilter, searchQuery],
  );

  const selectedScheme: SchemeReferenceItem =
    schemes.find((s) => s.slug === selectedSlug) ?? schemes[0] ?? SCHEME_CATALOG[0];

  const handleSelectScheme = (slug: string) => {
    setSelectedSlug(slug);
    setFormValues({});
    setResult(null);
    setCheckError(null);
  };

  const handleFieldChange = (key: string, value: string) => {
    setFormValues((prev) => ({ ...prev, [key]: value }));
  };

  const handleCheckEligibility = async (e: FormEvent) => {
    e.preventDefault();
    setChecking(true);
    setCheckError(null);
    setResult(null);

    const profile: Record<string, string | number | boolean> = {};
    for (const field of selectedScheme.requiredEligibilityFields) {
      const raw = formValues[field.key];
      if (raw === undefined || raw === '') continue;
      if (field.type === 'boolean') {
        profile[field.key] = raw === 'yes';
      } else if (field.type === 'number') {
        const parsed = Number(raw);
        if (!Number.isNaN(parsed)) profile[field.key] = parsed;
      } else {
        profile[field.key] = raw;
      }
    }

    try {
      const assessment = await checkSchemeEligibility({
        scheme_slug: selectedScheme.slug,
        profile,
      });
      setResult(assessment);
    } catch (err) {
      if (err instanceof ApiError) {
        setCheckError(err.message);
      } else {
        setCheckError('Unable to reach the scheme eligibility service right now.');
      }
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 lg:py-14">
      {/* Header */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch pb-10 border-b border-slate-200/80">
        <div className="lg:col-span-7 flex flex-col justify-center">
          <p className="text-sm font-medium text-agri-700">
            Government Schemes RAG · Deterministic Eligibility Engine
          </p>
          <h1 className="mt-2 text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
            Farmer welfare schemes & structured eligibility check
          </h1>
          <p className="mt-3 text-base text-slate-600 leading-relaxed max-w-2xl">
            Inspect verified Central and Andhra Pradesh schemes with official portal references and
            verification dates. Eligibility decisions are evaluated by structured rule definitions
            outside the LLM—never guessed.
          </p>
        </div>
        <div className="lg:col-span-5">
          <MediaFrame
            src="/src/assets/images/domain_schemes_farmer_1796972711742.jpg"
            alt="Farmer holding agricultural land records and official advisory documents"
            aspectClass="aspect-[4/3] lg:h-56 w-full"
            className="rounded-xl border border-slate-200/80"
            imgClassName="object-[center_18%]"
            fallbackTitle="Government Schemes & Eligibility"
          />
        </div>
      </div>

      {/* Filter Controls */}
      <div className="py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200/80">
        <div
          role="group"
          aria-label="Filter schemes by level"
          className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start"
        >
          {LEVEL_FILTERS.map((level) => (
            <button
              key={level}
              type="button"
              onClick={() => setLevelFilter(level)}
              className={`px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                levelFilter === level
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {level}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-80">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <label htmlFor="scheme-search" className="sr-only">
            Search government schemes
          </label>
          <input
            id="scheme-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search PM-KISAN, PMFBY, AIF..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-agri-700 focus:ring-2 focus:ring-agri-700/15"
          />
        </div>
      </div>

      {/* Main Split: Scheme Directory + Selected Detail & Eligibility Checker */}
      <div className="py-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Scheme List */}
        <div className="lg:col-span-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-700">
              Available schemes{' '}
              <span className="font-mono text-xs text-slate-500 tabular-nums">
                ({filteredSchemes.length})
              </span>
            </h2>
            {loadingSchemes && (
              <span className="text-xs text-slate-500">Syncing catalog...</span>
            )}
            {!loadingSchemes && schemesSource === 'fallback' && (
              <span className="text-xs text-amber-700">Offline reference catalog</span>
            )}
          </div>

          {filteredSchemes.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-600">
              No schemes match your search.
            </div>
          ) : (
            filteredSchemes.map((scheme) => {
              const active = scheme.slug === selectedScheme.slug;
              return (
                <button
                  key={scheme.slug}
                  type="button"
                  onClick={() => handleSelectScheme(scheme.slug)}
                  aria-pressed={active}
                  className={`w-full text-left rounded-xl p-5 border transition-colors ${
                    active
                      ? 'bg-agri-50/60 border-agri-700'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span>
                      {scheme.level} <span aria-hidden="true">·</span> {scheme.state}
                    </span>
                    <span
                      className={
                        scheme.verificationStatus === 'verified'
                          ? 'text-agri-700 font-medium'
                          : 'text-amber-700 font-medium'
                      }
                    >
                      {scheme.verificationStatus === 'verified'
                        ? 'Verified rules'
                        : 'Requires verification'}
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-base font-semibold text-slate-900">{scheme.name}</h3>
                  <p className="mt-1.5 text-xs text-slate-600 line-clamp-2">{scheme.summary}</p>
                </button>
              );
            })
          )}
        </div>

        {/* Right: Scheme Details + Structured Eligibility Checker */}
        <div className="lg:col-span-7 space-y-6">
          <article className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>{selectedScheme.ministryOrDept}</span>
              <span className="font-mono tabular-nums">
                Rule v{selectedScheme.ruleVersion} · Verified {selectedScheme.lastVerifiedDate}
              </span>
            </div>

            <h2 className="mt-2 text-2xl font-bold text-slate-900">{selectedScheme.name}</h2>

            {selectedScheme.verificationStatus === 'requires_verification' && (
              <div className="mt-4 p-4 rounded-lg bg-amber-50 border border-amber-200 flex gap-3 text-xs text-amber-900">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
                <p>
                  <strong>Requires official verification:</strong> State scheme guidelines and
                  installment schedules can change across fiscal years. Verify latest notifications
                  on the official portal before applying.
                </p>
              </div>
            )}

            <div className="mt-6 space-y-4 text-sm text-slate-600">
              <div>
                <h3 className="text-xs font-semibold text-slate-900">Benefits</h3>
                <p className="mt-1 leading-relaxed">{selectedScheme.benefits}</p>
              </div>
              <div>
                <h3 className="text-xs font-semibold text-slate-900">Application Process</h3>
                <p className="mt-1 leading-relaxed">{selectedScheme.applicationProcess}</p>
              </div>
              <div>
                <h3 className="text-xs font-semibold text-slate-900">Required Information & Documents</h3>
                <ul className="mt-1.5 list-disc list-inside space-y-1">
                  {selectedScheme.requiredDocuments.map((doc) => (
                    <li key={doc}>{doc}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
              <a
                href={selectedScheme.officialUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-agri-700 hover:text-agri-800 whitespace-nowrap"
              >
                Official Government Portal
                <ExternalLink className="w-4 h-4" aria-hidden="true" />
              </a>
              <Link
                to={`/assistant?q=${encodeURIComponent(`Tell me about ${selectedScheme.shortName} eligibility and documents required.`)}`}
                className="text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
              >
                Ask AI Assistant about {selectedScheme.shortName}
              </Link>
            </div>
          </article>

          {/* Structured Eligibility Checker Form */}
          <section
            aria-label={`Check eligibility for ${selectedScheme.shortName}`}
            className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8"
          >
            <h3 className="text-lg font-semibold text-slate-900">
              Structured Eligibility Checker — {selectedScheme.shortName}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Only fields required by {selectedScheme.shortName} are requested. Missing fields will
              return &ldquo;Needs more information&rdquo; rather than assuming eligibility.
            </p>

            <form onSubmit={handleCheckEligibility} className="mt-6 space-y-5">
              {selectedScheme.requiredEligibilityFields.map((field) => (
                <div key={field.key}>
                  <label
                    htmlFor={`elig-${field.key}`}
                    className="block text-sm font-medium text-slate-800 mb-1.5"
                  >
                    {field.label}
                  </label>

                  {field.type === 'boolean' && (
                    <select
                      id={`elig-${field.key}`}
                      value={formValues[field.key] ?? ''}
                      onChange={(e) => handleFieldChange(field.key, e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-agri-700 focus:ring-2 focus:ring-agri-700/15"
                    >
                      <option value="">Not specified (leave blank)</option>
                      <option value="yes">Yes</option>
                      <option value="no">No</option>
                    </select>
                  )}

                  {field.type === 'select' && (
                    <select
                      id={`elig-${field.key}`}
                      value={formValues[field.key] ?? ''}
                      onChange={(e) => handleFieldChange(field.key, e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-agri-700 focus:ring-2 focus:ring-agri-700/15"
                    >
                      <option value="">Select an option...</option>
                      {field.options?.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  )}

                  {field.type === 'number' && (
                    <input
                      id={`elig-${field.key}`}
                      type="number"
                      step="0.01"
                      min="0"
                      value={formValues[field.key] ?? ''}
                      onChange={(e) => handleFieldChange(field.key, e.target.value)}
                      placeholder="Enter numeric value"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-agri-700 focus:ring-2 focus:ring-agri-700/15 tabular-nums"
                    />
                  )}

                  {field.helper && <p className="mt-1 text-xs text-slate-500">{field.helper}</p>}
                </div>
              ))}

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="submit"
                  disabled={checking}
                  className="px-5 py-2.5 text-sm font-semibold text-white bg-agri-700 rounded-lg hover:bg-agri-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                >
                  {checking ? 'Evaluating rules...' : 'Evaluate Eligibility'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFormValues({});
                    setResult(null);
                    setCheckError(null);
                  }}
                  className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  Reset Form
                </button>
              </div>
            </form>

            {checkError && (
              <div
                role="status"
                className="mt-5 p-4 rounded-lg bg-slate-50 border border-slate-200 text-sm text-slate-700"
              >
                {checkError}
              </div>
            )}

            {result && (
              <div
                data-testid="eligibility-result"
                className={`mt-6 p-5 sm:p-6 rounded-xl border space-y-4 ${
                  result.outcome === 'Eligible'
                    ? 'border-agri-200 bg-agri-50/50'
                    : result.outcome === 'Not eligible'
                      ? 'border-red-200 bg-red-50/40'
                      : 'border-amber-200 bg-amber-50/50'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    {result.outcome === 'Eligible' && (
                      <CheckCircle2 className="w-5 h-5 text-agri-700" aria-hidden="true" />
                    )}
                    {result.outcome === 'Not eligible' && (
                      <XCircle className="w-5 h-5 text-red-700" aria-hidden="true" />
                    )}
                    {result.outcome === 'Needs more information' && (
                      <HelpCircle className="w-5 h-5 text-amber-700" aria-hidden="true" />
                    )}
                    <span className="text-base font-bold text-slate-900">{result.outcome}</span>
                  </div>
                  <span className="font-mono text-xs text-slate-500 tabular-nums">
                    Rule v{result.rule_version} · Verified {result.last_verified_date}
                  </span>
                </div>

                <p className="text-sm text-slate-700 leading-relaxed">{result.explanation}</p>

                {result.matched_criteria.length > 0 && (
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-agri-800">
                      Matched Criteria ({result.matched_criteria.length})
                    </h4>
                    <ul className="mt-1.5 space-y-1 text-xs text-slate-700">
                      {result.matched_criteria.map((item) => (
                        <li key={item} className="flex items-start gap-2">
                          <CheckCircle2
                            className="w-3.5 h-3.5 text-agri-700 shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {result.failed_criteria.length > 0 && (
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-red-800">
                      Failed / Exclusion Criteria ({result.failed_criteria.length})
                    </h4>
                    <ul className="mt-1.5 space-y-1 text-xs text-red-900">
                      {result.failed_criteria.map((item) => (
                        <li key={item} className="flex items-start gap-2">
                          <XCircle
                            className="w-3.5 h-3.5 text-red-700 shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {result.missing_fields.length > 0 && (
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-amber-900">
                      Missing Required Information ({result.missing_fields.length})
                    </h4>
                    <ul className="mt-1.5 space-y-1 text-xs text-amber-900">
                      {result.missing_fields.map((fieldLabel) => (
                        <li key={fieldLabel} className="flex items-start gap-2">
                          <HelpCircle
                            className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <span>{fieldLabel}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="pt-3 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                  <span>
                    {result.requires_verification
                      ? 'Confirm latest state Government Order (GO) before submitting.'
                      : 'Deterministic rule check — final sanction via official portal.'}
                  </span>
                  <a
                    href={result.official_source_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-agri-700 hover:text-agri-800 whitespace-nowrap"
                  >
                    Official Portal
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
