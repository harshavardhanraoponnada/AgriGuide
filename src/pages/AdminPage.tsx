import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Activity,
  Database,
  LogIn,
  LogOut,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  ApiError,
  deleteAdminDocument,
  fetchAdminAnalytics,
  fetchAdminDocuments,
  fetchHealth,
  fetchKnowledgeStatus,
  runAdminRetrievalTest,
  triggerAdminIngest,
  uploadAdminDocument,
  type AnalyticsSummaryResponse,
  type DocumentSummary,
  type KnowledgeStatusResponse,
} from '../services/apiClient';
import type { HealthCheckResponse, RagPipelineDomain, RetrievalResponse } from '../types/api';

type AdminTab = 'documents' | 'status' | 'retrieval' | 'analytics';

export function AdminPage() {
  const { firebaseUser, profile, isAdmin, loading, error, signIn, signOut } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>('documents');

  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [domainFilter, setDomainFilter] = useState<string>('all');
  const [knowledgeStatus, setKnowledgeStatus] = useState<KnowledgeStatusResponse | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsSummaryResponse | null>(null);
  const [health, setHealth] = useState<HealthCheckResponse | null>(null);
  const [sectionMessage, setSectionMessage] = useState<string | null>(null);
  const [loadingData, setLoadingData] = useState(false);

  // Upload form state
  const [uploadDomain, setUploadDomain] = useState<RagPipelineDomain>('agriculture');
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadOrg, setUploadOrg] = useState('');
  const [uploadCropTopic, setUploadCropTopic] = useState('');
  const [uploadRegion, setUploadRegion] = useState('Andhra Pradesh');
  const [uploadLanguage, setUploadLanguage] = useState<'en' | 'te'>('en');
  const [uploadVerifiedDate, setUploadVerifiedDate] = useState('2026-01-15');
  const [uploadSourceUrl, setUploadSourceUrl] = useState('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  // Retrieval tester state
  const [testDomain, setTestDomain] = useState<RagPipelineDomain>('agriculture');
  const [testQuery, setTestQuery] = useState('');
  const [testingRetrieval, setTestingRetrieval] = useState(false);
  const [retrievalResult, setRetrievalResult] = useState<RetrievalResponse | null>(null);

  const loadAdminData = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingData(true);
    setSectionMessage(null);
    try {
      const [healthRes, docsRes, statusRes, analyticsRes] = await Promise.allSettled([
        fetchHealth(),
        fetchAdminDocuments(domainFilter),
        fetchKnowledgeStatus(),
        fetchAdminAnalytics(),
      ]);

      if (healthRes.status === 'fulfilled') setHealth(healthRes.value);
      if (docsRes.status === 'fulfilled') {
        setDocuments(docsRes.value);
      } else if (docsRes.reason instanceof ApiError) {
        setSectionMessage(docsRes.reason.message);
      }
      if (statusRes.status === 'fulfilled') setKnowledgeStatus(statusRes.value);
      if (analyticsRes.status === 'fulfilled') setAnalytics(analyticsRes.value);
    } finally {
      setLoadingData(false);
    }
  }, [domainFilter, isAdmin]);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  const handleUpload = async (e: FormEvent) => {
    e.preventDefault();
    if (!uploadFile || !uploadTitle.trim() || !uploadOrg.trim() || !uploadCropTopic.trim()) {
      setSectionMessage('Please complete all required metadata fields and select a PDF or TXT file.');
      return;
    }

    setUploading(true);
    setSectionMessage(null);
    const form = new FormData();
    form.append('file', uploadFile);
    form.append('domain', uploadDomain);
    form.append('title', uploadTitle.trim());
    form.append('source_organization', uploadOrg.trim());
    form.append('topic_or_crop', uploadCropTopic.trim());
    form.append('region', uploadRegion.trim());
    form.append('language', uploadLanguage);
    form.append('last_verified_date', uploadVerifiedDate);
    if (uploadSourceUrl.trim()) form.append('source_url', uploadSourceUrl.trim());

    try {
      const res = await uploadAdminDocument(form);
      setSectionMessage(
        res.duplicate
          ? 'Duplicate document detected by SHA-256 checksum.'
          : `Document #${res.document_id} uploaded (status: ${res.status}).`,
      );
      setUploadTitle('');
      setUploadOrg('');
      setUploadCropTopic('');
      setUploadSourceUrl('');
      setUploadFile(null);
      await loadAdminData();
    } catch (err) {
      setSectionMessage(err instanceof Error ? err.message : 'Document upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleIngestDocument = async (documentId: number) => {
    setSectionMessage(null);
    try {
      const res = await triggerAdminIngest({ document_id: documentId });
      setSectionMessage(`Ingestion ${res.status}: ${res.chunks_indexed} chunks indexed.`);
      await loadAdminData();
    } catch (err) {
      setSectionMessage(err instanceof Error ? err.message : 'Ingestion could not be started.');
    }
  };

  const handleDeleteDocument = async (documentId: number) => {
    setSectionMessage(null);
    try {
      await deleteAdminDocument(documentId);
      setSectionMessage(`Document #${documentId} deleted from registry and indexes.`);
      await loadAdminData();
    } catch (err) {
      setSectionMessage(err instanceof Error ? err.message : 'Unable to delete document.');
    }
  };

  const handleRetrievalTest = async (e: FormEvent) => {
    e.preventDefault();
    if (!testQuery.trim()) return;
    setTestingRetrieval(true);
    setSectionMessage(null);
    setRetrievalResult(null);
    try {
      const res = await runAdminRetrievalTest({
        query: testQuery.trim(),
        domain: testDomain,
        top_k: 5,
      });
      setRetrievalResult(res);
    } catch (err) {
      setSectionMessage(err instanceof Error ? err.message : 'Retrieval test failed.');
    } finally {
      setTestingRetrieval(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-sm text-slate-600">
        Verifying administrator session...
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <div className="max-w-xl mx-auto px-4 sm:px-6 py-16">
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
          <ShieldCheck className="w-8 h-8 text-agri-700 mx-auto" aria-hidden="true" />
          <h1 className="mt-4 text-2xl font-bold text-slate-900">
            Admin Knowledge Base Console
          </h1>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            Sign in with an authorized administrator Google account to upload official agricultural
            documents, trigger hybrid RAG ingestion, inspect retrieval scores, and review query
            analytics.
          </p>
          {error && (
            <p role="alert" className="mt-4 text-xs text-red-700">
              {error}
            </p>
          )}
          <button
            type="button"
            onClick={signIn}
            className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-agri-700 rounded-lg hover:bg-agri-800 transition-colors whitespace-nowrap"
          >
            <LogIn className="w-4 h-4" aria-hidden="true" />
            Sign In with Google
          </button>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="max-w-xl mx-auto px-4 sm:px-6 py-16">
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
          <h1 className="text-xl font-bold text-slate-900">Administrator access required</h1>
          <p className="mt-2 text-sm text-slate-600">
            Signed in as <span className="font-medium text-slate-900">{profile?.email}</span>{' '}
            (role: {profile?.role ?? 'farmer'}). Only authorized administrators may modify the
            knowledge base.
          </p>
          <button
            type="button"
            onClick={signOut}
            className="mt-6 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 lg:py-10 space-y-6">
      {/* Admin Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <p className="text-xs font-medium text-agri-700">
            Admin Console · {profile?.email}
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Knowledge Base & System Administration
          </h1>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => void loadAdminData()}
            disabled={loadingData}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} aria-hidden="true" />
            Refresh
          </button>
          <button
            type="button"
            onClick={signOut}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            Sign Out
          </button>
        </div>
      </div>

      {/* Section Tabs */}
      <div
        role="tablist"
        aria-label="Admin sections"
        className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg"
      >
        {(
          [
            { id: 'documents', label: 'Documents & Upload', icon: Upload },
            { id: 'status', label: 'Knowledge Base Status', icon: Database },
            { id: 'retrieval', label: 'Retrieval Tester', icon: Search },
            { id: 'analytics', label: 'Analytics & Health', icon: Activity },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                active ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {sectionMessage && (
        <div
          role="status"
          className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-sm text-slate-700"
        >
          {sectionMessage}
        </div>
      )}

      {/* TAB 1: Documents & Upload */}
      {activeTab === 'documents' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleUpload}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
          >
            <h2 className="text-base font-semibold text-slate-900">Upload Verified Document</h2>
            <p className="text-xs text-slate-500">
              Accepted formats: PDF or plain text (max 15 MB). Documents are marked indexed only
              after vector and BM25 indexing succeed.
            </p>

            <div>
              <label htmlFor="doc-domain" className="block text-xs font-medium text-slate-700 mb-1">
                RAG Domain
              </label>
              <select
                id="doc-domain"
                value={uploadDomain}
                onChange={(e) => setUploadDomain(e.target.value as RagPipelineDomain)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              >
                <option value="agriculture">Agriculture RAG</option>
                <option value="schemes">Government Schemes RAG</option>
                <option value="livestock">Livestock RAG</option>
              </select>
            </div>

            <div>
              <label htmlFor="doc-title" className="block text-xs font-medium text-slate-700 mb-1">
                Document Title
              </label>
              <input
                id="doc-title"
                type="text"
                required
                value={uploadTitle}
                onChange={(e) => setUploadTitle(e.target.value)}
                placeholder="e.g. ANGRAU Kharif Paddy Cultivation Advisory"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="doc-org" className="block text-xs font-medium text-slate-700 mb-1">
                  Source Organization
                </label>
                <input
                  id="doc-org"
                  type="text"
                  required
                  value={uploadOrg}
                  onChange={(e) => setUploadOrg(e.target.value)}
                  placeholder="ICAR / ANGRAU / NDDB"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="doc-topic" className="block text-xs font-medium text-slate-700 mb-1">
                  Crop or Topic
                </label>
                <input
                  id="doc-topic"
                  type="text"
                  required
                  value={uploadCropTopic}
                  onChange={(e) => setUploadCropTopic(e.target.value)}
                  placeholder="Paddy / PM-KISAN / Dairy"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="doc-region" className="block text-xs font-medium text-slate-700 mb-1">
                  State / Region
                </label>
                <input
                  id="doc-region"
                  type="text"
                  value={uploadRegion}
                  onChange={(e) => setUploadRegion(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="doc-lang" className="block text-xs font-medium text-slate-700 mb-1">
                  Language
                </label>
                <select
                  id="doc-lang"
                  value={uploadLanguage}
                  onChange={(e) => setUploadLanguage(e.target.value as 'en' | 'te')}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                >
                  <option value="en">English</option>
                  <option value="te">Telugu</option>
                </select>
              </div>
              <div>
                <label htmlFor="doc-verified" className="block text-xs font-medium text-slate-700 mb-1">
                  Verified Date
                </label>
                <input
                  id="doc-verified"
                  type="date"
                  required
                  value={uploadVerifiedDate}
                  onChange={(e) => setUploadVerifiedDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
            </div>

            <div>
              <label htmlFor="doc-url" className="block text-xs font-medium text-slate-700 mb-1">
                Official Source URL (optional)
              </label>
              <input
                id="doc-url"
                type="url"
                value={uploadSourceUrl}
                onChange={(e) => setUploadSourceUrl(e.target.value)}
                placeholder="https://angrau.ac.in/..."
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="doc-file" className="block text-xs font-medium text-slate-700 mb-1">
                Document File (PDF / TXT)
              </label>
              <input
                id="doc-file"
                type="file"
                accept=".pdf,.txt,.md"
                onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
                className="w-full text-xs text-slate-600 file:mr-3 file:px-3 file:py-2 file:rounded-md file:border file:border-slate-300 file:bg-slate-50 file:text-xs file:font-medium"
              />
            </div>

            <button
              type="submit"
              disabled={uploading}
              className="w-full px-4 py-2.5 text-sm font-semibold text-white bg-agri-700 rounded-lg hover:bg-agri-800 disabled:opacity-50 transition-colors"
            >
              {uploading ? 'Uploading document...' : 'Upload to Knowledge Registry'}
            </button>
          </form>

          {/* Document Registry Table */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <h2 className="text-base font-semibold text-slate-900">Knowledge Documents</h2>
              <select
                aria-label="Filter documents by domain"
                value={domainFilter}
                onChange={(e) => setDomainFilter(e.target.value)}
                className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
              >
                <option value="all">All domains</option>
                <option value="agriculture">Agriculture</option>
                <option value="schemes">Schemes</option>
                <option value="livestock">Livestock</option>
              </select>
            </div>

            {documents.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No documents indexed yet. Upload an official PDF or text advisory to populate a
                domain knowledge base.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Document</th>
                      <th className="px-4 py-3 font-semibold">Domain</th>
                      <th className="px-4 py-3 font-semibold text-right">Chunks</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {documents.map((doc) => (
                      <tr key={doc.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900">{doc.title}</p>
                          <p className="text-slate-500">
                            {doc.sourceOrganization} · {doc.topicOrCrop}
                          </p>
                        </td>
                        <td className="px-4 py-3 capitalize text-slate-700">{doc.domain}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                          {doc.chunkCount}
                        </td>
                        <td className="px-4 py-3 capitalize font-medium text-slate-700">
                          {doc.status}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void handleIngestDocument(doc.id)}
                              className="text-agri-700 hover:underline font-medium"
                            >
                              Ingest
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete ${doc.title}`}
                              onClick={() => void handleDeleteDocument(doc.id)}
                              className="text-red-700 hover:text-red-900 p-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Knowledge Base Status */}
      {activeTab === 'status' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {(
              knowledgeStatus?.domains ?? [
                { domain: 'agriculture', documents_indexed: 0, documents_failed: 0, chunks_indexed: 0 },
                { domain: 'schemes', documents_indexed: 0, documents_failed: 0, chunks_indexed: 0 },
                { domain: 'livestock', documents_indexed: 0, documents_failed: 0, chunks_indexed: 0 },
              ]
            ).map((d) => (
              <div key={d.domain} className="bg-white border border-slate-200 rounded-xl p-6">
                <p className="text-xs font-medium text-agri-700 capitalize">{d.domain} RAG</p>
                <div className="mt-4 grid grid-cols-3 gap-4">
                  <div>
                    <p className="text-xs text-slate-500">Indexed Docs</p>
                    <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
                      {d.documents_indexed}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Chunks</p>
                    <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
                      {d.chunks_indexed}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Failed</p>
                    <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
                      {d.documents_failed}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <h2 className="text-base font-semibold text-slate-900">Recent Ingestion Jobs</h2>
            {!knowledgeStatus || knowledgeStatus.recent_jobs.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">No ingestion jobs recorded yet.</p>
            ) : (
              <ul className="mt-4 divide-y divide-slate-100 text-xs">
                {knowledgeStatus.recent_jobs.map((job) => (
                  <li key={job.id} className="py-3 flex items-center justify-between gap-4">
                    <div>
                      <span className="font-medium text-slate-900">
                        Job #{job.id} · Document #{job.document_id}
                      </span>
                      <span className="text-slate-500"> · {job.domain}</span>
                      {job.error_message && (
                        <p className="text-red-700 mt-0.5">{job.error_message}</p>
                      )}
                    </div>
                    <span className="font-mono tabular-nums text-slate-700">
                      {job.status} ({job.chunks_processed} chunks)
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Retrieval Tester */}
      {activeTab === 'retrieval' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Hybrid Retrieval Inspector</h2>
            <p className="mt-1 text-xs text-slate-500">
              Test dense semantic scores, BM25 sparse scores, and Reciprocal Rank Fusion directly
              against any isolated domain index.
            </p>
          </div>

          <form onSubmit={handleRetrievalTest} className="flex flex-col sm:flex-row gap-3">
            <select
              aria-label="Select domain for retrieval test"
              value={testDomain}
              onChange={(e) => setTestDomain(e.target.value as RagPipelineDomain)}
              className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
            >
              <option value="agriculture">Agriculture RAG</option>
              <option value="schemes">Government Schemes RAG</option>
              <option value="livestock">Livestock RAG</option>
            </select>
            <input
              type="text"
              value={testQuery}
              onChange={(e) => setTestQuery(e.target.value)}
              placeholder="Enter test query (e.g. brown planthopper management in paddy)"
              className="flex-1 px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
            />
            <button
              type="submit"
              disabled={testingRetrieval || !testQuery.trim()}
              className="px-4 py-2 text-sm font-semibold text-white bg-agri-700 rounded-lg hover:bg-agri-800 disabled:opacity-50 whitespace-nowrap"
            >
              {testingRetrieval ? 'Testing...' : 'Run Retrieval'}
            </button>
          </form>

          {retrievalResult && (
            <div className="space-y-3 pt-4 border-t border-slate-200">
              <p className="text-xs text-slate-600">
                Retrieved {retrievalResult.retrieved_chunks.length} chunks · Insufficient evidence:{' '}
                <strong className="font-mono">
                  {String(retrievalResult.insufficient_evidence)}
                </strong>
              </p>
              {retrievalResult.retrieved_chunks.map((chunk) => (
                <div key={chunk.chunk_id} className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">
                      {chunk.title} ({chunk.organization})
                    </span>
                    <span className="font-mono tabular-nums text-slate-600">
                      Dense {chunk.dense_score.toFixed(3)} · BM25 {chunk.bm25_score.toFixed(2)} · RRF{' '}
                      {chunk.fusion_score.toFixed(3)}
                    </span>
                  </div>
                  <p className="mt-2 text-slate-700">{chunk.content}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: Analytics & System Health */}
      {activeTab === 'analytics' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <h2 className="text-base font-semibold text-slate-900">Query & Feedback Analytics</h2>
            {!analytics ? (
              <p className="mt-3 text-sm text-slate-500">
                Real query analytics will populate automatically once advisory queries are logged in
                PostgreSQL.
              </p>
            ) : (
              <div className="mt-4 grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-slate-500">Total Queries</p>
                  <p className="mt-1 text-2xl font-bold font-mono tabular-nums">
                    {analytics.total_queries}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Avg Latency</p>
                  <p className="mt-1 text-2xl font-bold font-mono tabular-nums">
                    {analytics.avg_latency_ms} ms
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Insufficient Evidence</p>
                  <p className="mt-1 text-2xl font-bold font-mono tabular-nums">
                    {analytics.insufficient_evidence_count}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Helpful Rate</p>
                  <p className="mt-1 text-2xl font-bold font-mono tabular-nums">
                    {analytics.helpful_feedback_rate !== null
                      ? `${Math.round(analytics.helpful_feedback_rate * 100)}%`
                      : 'N/A'}
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <h2 className="text-base font-semibold text-slate-900">Service Readiness</h2>
            {health ? (
              <dl className="mt-4 space-y-2.5 text-sm">
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <dt className="text-slate-500">API Status</dt>
                  <dd className="font-medium text-agri-700">{health.status}</dd>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <dt className="text-slate-500">Gemini LLM Service</dt>
                  <dd className="font-medium text-slate-900">
                    {health.capabilities.gemini_configured ? 'Configured' : 'Not configured'}
                  </dd>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <dt className="text-slate-500">Vachana AI Speech</dt>
                  <dd className="font-medium text-slate-900">
                    {health.capabilities.vachana_configured ? 'Configured' : 'Awaiting API key'}
                  </dd>
                </div>
                <div className="flex justify-between py-1">
                  <dt className="text-slate-500">FFmpeg MP3 Converter</dt>
                  <dd className="font-medium text-slate-900">
                    {health.capabilities.ffmpeg_available ? 'Available' : 'Unavailable'}
                  </dd>
                </div>
              </dl>
            ) : (
              <p className="mt-3 text-sm text-slate-500">Health status unavailable.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
