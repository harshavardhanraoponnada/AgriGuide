import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  MessageSquarePlus,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Send,
  Square,
  ThumbsDown,
  ThumbsUp,
  Volume2,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { formatDurationSeconds, useVoiceRecorder } from '../hooks/useVoiceRecorder';
import {
  ApiError,
  createConversation,
  fetchConversationMessages,
  fetchConversations,
  sendChatQuery,
  submitMessageFeedback,
  synthesizeVoiceSpeech,
  transcribeVoiceAudio,
} from '../services/apiClient';
import type {
  AdvisoryDomain,
  EligibilityAssessmentResult,
  RetrievedChunk,
  SupportedLanguage,
} from '../types/api';

interface ChatMessageItem {
  id: string;
  serverMessageId?: number;
  role: 'user' | 'assistant';
  content: string;
  language: 'en' | 'te';
  inputMode?: 'text' | 'voice';
  domain?: AdvisoryDomain;
  pipelinesUsed?: string[];
  sources?: RetrievedChunk[];
  eligibility?: EligibilityAssessmentResult | null;
  insufficientEvidence?: boolean;
  followUpQuestions?: string[];
  feedbackSent?: 'up' | 'down' | null;
  statusNote?: string;
}

interface ConversationSummary {
  id: string;
  serverConversationId?: number;
  title: string;
  updatedAt: string;
  messages: ChatMessageItem[];
  messagesLoaded?: boolean;
}

const SESSION_TOKEN_KEY = 'agriguide_session_token';

function getOrCreateSessionToken(): string {
  try {
    const existing = window.localStorage.getItem(SESSION_TOKEN_KEY);
    if (existing && existing.length >= 8) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `ag_${crypto.randomUUID().replace(/-/g, '')}`
        : `ag_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
    window.localStorage.setItem(SESSION_TOKEN_KEY, generated);
    return generated;
  } catch {
    return `ag_${Date.now().toString(36)}_fallback`;
  }
}

const SAMPLE_QUERIES = [
  {
    label: 'Paddy Fertilizer (English)',
    text: 'Which fertilizer is suitable for Kharif paddy in Andhra Pradesh?',
  },
  {
    label: 'PM-KISAN Eligibility',
    text: 'Am I eligible for PM-KISAN if I own 3 acres of cultivable land?',
  },
  {
    label: 'Dairy Cow Feed',
    text: 'What balanced daily feed ration should I give my lactating dairy cow?',
  },
  {
    label: 'Mixed Domain Query',
    text: 'I grow paddy and own two dairy cows. Which government schemes can support me?',
  },
  {
    label: 'Telugu — Crops & Schemes',
    text: 'వరి పంటకు ఏ ఎరువులు వేయాలి మరియు పిఎం-కిసాన్ అర్హత ఏమిటి?',
  },
  {
    label: 'Telugu — Dairy Livestock',
    text: 'పాల ఆవుకు రోజువారీ సమతుల్య మేత మరియు వేసవి సంరక్షణ ఎలా ఉండాలి?',
  },
];

const LANGUAGE_TABS: { value: SupportedLanguage; label: string }[] = [
  { value: 'auto', label: 'Auto Detect' },
  { value: 'en', label: 'English' },
  { value: 'te', label: 'తెలుగు' },
];

export function AssistantPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { language, setLanguage } = useLanguage();
  const recorder = useVoiceRecorder();
  const [sessionToken] = useState<string>(() => getOrCreateSessionToken());

  const [conversations, setConversations] = useState<ConversationSummary[]>([
    {
      id: 'session-local-1',
      title: 'New Advisory Session',
      updatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      messages: [],
      messagesLoaded: true,
    },
  ]);
  const [activeConversationId, setActiveConversationId] = useState<string>('session-local-1');

  const [inputText, setInputText] = useState<string>('');
  const [lastInputMode, setLastInputMode] = useState<'text' | 'voice'>('text');
  const [transcriptionNote, setTranscriptionNote] = useState<string | null>(null);
  const [transcribing, setTranscribing] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [expandedSources, setExpandedSources] = useState<Record<string, boolean>>({});

  // Audio playback state (manual user trigger only — never auto-plays)
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlMapRef = useRef<Record<string, string>>({});
  const [audioLoadingId, setAudioLoadingId] = useState<string | null>(null);
  const [playingMessageId, setPlayingMessageId] = useState<string | null>(null);
  const [isAudioPaused, setIsAudioPaused] = useState<boolean>(false);
  const [audioErrorById, setAudioErrorById] = useState<Record<string, string>>({});

  const activeConversation =
    conversations.find((c) => c.id === activeConversationId) ?? conversations[0];

  useEffect(() => {
    const prefilled = searchParams.get('q');
    if (prefilled) {
      setInputText(prefilled);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  // Load persisted conversations from PostgreSQL for this browser session
  useEffect(() => {
    let active = true;
    fetchConversations(sessionToken)
      .then((rows) => {
        if (!active || rows.length === 0) return;
        const mapped: ConversationSummary[] = rows.map((row) => ({
          id: `conv-${row.id}`,
          serverConversationId: row.id,
          title: row.title,
          updatedAt: new Date(row.updatedAt).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          }),
          messages: [],
          messagesLoaded: false,
        }));
        setConversations(mapped);
        setActiveConversationId(mapped[0].id);
      })
      .catch(() => {
        // Keep local session ready if conversation history is not yet reachable
      });
    return () => {
      active = false;
    };
  }, [sessionToken]);

  // Load persisted messages when selecting a server-backed conversation
  useEffect(() => {
    const conv = conversations.find((c) => c.id === activeConversationId);
    if (!conv?.serverConversationId || conv.messagesLoaded) return;
    let active = true;
    fetchConversationMessages(conv.serverConversationId, sessionToken)
      .then(({ messages }) => {
        if (!active) return;
        const mappedMessages: ChatMessageItem[] = messages.map((m) => {
          const rawElig = m.eligibilityResult ?? m.eligibilitySnapshot;
          return {
            id: `srv-${m.id}`,
            serverMessageId: m.id,
            role: m.role,
            content: m.content,
            language: m.language,
            inputMode: m.inputMode,
            domain: ((m.detectedDomain ?? m.domain) as AdvisoryDomain | null) ?? undefined,
            pipelinesUsed: Array.isArray(m.nlpMetadata?.target_pipelines)
              ? m.nlpMetadata.target_pipelines
              : undefined,
            sources: Array.isArray(m.sources) ? (m.sources as RetrievedChunk[]) : undefined,
            eligibility:
              rawElig && typeof rawElig === 'object'
                ? (rawElig as EligibilityAssessmentResult)
                : null,
            insufficientEvidence: Boolean(m.insufficientEvidence),
          };
        });
        setConversations((prev) =>
          prev.map((c) =>
            c.id === conv.id ? { ...c, messages: mappedMessages, messagesLoaded: true } : c,
          ),
        );
      })
      .catch(() => {
        if (!active) return;
        setConversations((prev) =>
          prev.map((c) => (c.id === conv.id ? { ...c, messagesLoaded: true } : c)),
        );
      });
    return () => {
      active = false;
    };
  }, [activeConversationId, conversations, sessionToken]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      for (const url of Object.values(audioUrlMapRef.current)) {
        URL.revokeObjectURL(url);
      }
    };
  }, []);

  const updateActiveMessages = (
    updater: (prev: ChatMessageItem[]) => ChatMessageItem[],
    nextTitle?: string,
  ) => {
    setConversations((prev) =>
      prev.map((conv) => {
        if (conv.id !== activeConversation.id) return conv;
        return {
          ...conv,
          title: nextTitle ?? conv.title,
          updatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          messages: updater(conv.messages),
        };
      }),
    );
  };

  const handleNewConversation = async () => {
    setInputText('');
    setTranscriptionNote(null);
    setChatError(null);

    try {
      const created = await createConversation({
        session_token: sessionToken,
        title: 'New Advisory Session',
        language,
      });
      const newConv: ConversationSummary = {
        id: `conv-${created.id}`,
        serverConversationId: created.id,
        title: created.title,
        updatedAt: new Date(created.updatedAt).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        }),
        messages: [],
        messagesLoaded: true,
      };
      setConversations((prev) => [newConv, ...prev]);
      setActiveConversationId(newConv.id);
    } catch {
      const newId = `session-${Date.now()}`;
      setConversations((prev) => [
        {
          id: newId,
          title: 'New Advisory Session',
          updatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          messages: [],
          messagesLoaded: true,
        },
        ...prev,
      ]);
      setActiveConversationId(newId);
    }
  };

  const handleToggleRecording = async () => {
    setTranscriptionNote(null);
    setChatError(null);

    if (!recorder.isRecording) {
      await recorder.startRecording();
      return;
    }

    const audioBlob = await recorder.stopRecording();
    if (!audioBlob || audioBlob.size === 0) {
      setTranscriptionNote('No audio captured. Please try speaking again or type your question.');
      return;
    }

    setTranscribing(true);
    try {
      const result = await transcribeVoiceAudio(audioBlob, language);
      if (!result.text.trim()) {
        setTranscriptionNote(
          'Speech was unclear or empty. Please re-record or type your question below.',
        );
      } else {
        setInputText(result.text);
        setLastInputMode('voice');
        setTranscriptionNote(
          'Recognized transcription loaded below. Review or edit the text, then press Send.',
        );
      }
    } catch (err) {
      setTranscriptionNote(
        err instanceof ApiError
          ? `${err.message} Text input remains available below.`
          : 'Voice transcription is unavailable right now. Please type your question below.',
      );
    } finally {
      setTranscribing(false);
    }
  };

  const submitQuery = async (queryText: string) => {
    const trimmed = queryText.trim();
    if (!trimmed || submitting) return;

    setChatError(null);
    setTranscriptionNote(null);

    const userMsg: ChatMessageItem = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      language: language === 'te' ? 'te' : 'en',
      inputMode: lastInputMode,
    };

    const nextTitle =
      activeConversation.messages.length === 0
        ? trimmed.length > 44
          ? `${trimmed.slice(0, 44)}...`
          : trimmed
        : undefined;

    updateActiveMessages((prev) => [...prev, userMsg], nextTitle);
    setInputText('');
    setLastInputMode('text');
    setSubmitting(true);

    try {
      const response = await sendChatQuery({
        query: trimmed,
        language,
        conversation_id: activeConversation.serverConversationId,
        session_token: sessionToken,
        input_mode: userMsg.inputMode,
      });

      const assistantMsg: ChatMessageItem = {
        id: `a-${Date.now()}`,
        serverMessageId: response.message_id,
        role: 'assistant',
        content: response.answer,
        language: response.language,
        domain: response.nlp_analysis.domain,
        pipelinesUsed: response.pipelines_used,
        sources: response.retrieved_sources,
        eligibility: response.eligibility_result,
        insufficientEvidence: response.insufficient_evidence,
        followUpQuestions: response.follow_up_questions,
        feedbackSent: null,
      };

      const targetConvId = activeConversation.id;
      const syncedConvId = `conv-${response.conversation_id}`;
      setConversations((prev) =>
        prev.map((conv) => {
          if (conv.id !== targetConvId) return conv;
          return {
            ...conv,
            id: syncedConvId,
            serverConversationId: response.conversation_id,
            updatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            messages: [...conv.messages, assistantMsg],
            messagesLoaded: true,
          };
        }),
      );
      setActiveConversationId(syncedConvId);
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Unable to reach the advisory API. Please try again.';
      setChatError(msg);
      updateActiveMessages((prev) => [
        ...prev,
        {
          id: `a-err-${Date.now()}`,
          role: 'assistant',
          content: msg,
          language: language === 'te' ? 'te' : 'en',
          statusNote: err instanceof ApiError && err.phasePending ? 'Backend pipeline pending' : 'Service error',
        },
      ]);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitForm = async (e: FormEvent) => {
    e.preventDefault();
    await submitQuery(inputText);
  };

  const handlePlayAudio = async (msg: ChatMessageItem) => {
    setAudioErrorById((prev) => {
      const copy = { ...prev };
      delete copy[msg.id];
      return copy;
    });

    // Resume or pause currently loaded audio
    if (playingMessageId === msg.id && audioRef.current) {
      if (audioRef.current.paused) {
        await audioRef.current.play();
        setIsAudioPaused(false);
      } else {
        audioRef.current.pause();
        setIsAudioPaused(true);
      }
      return;
    }

    if (audioRef.current) {
      audioRef.current.pause();
    }

    const playFromUrl = async (url: string) => {
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onended = () => {
        setPlayingMessageId(null);
        setIsAudioPaused(false);
      };
      audio.onerror = () => {
        setAudioErrorById((prev) => ({
          ...prev,
          [msg.id]: 'MP3 audio playback failed in browser. Text response remains available above.',
        }));
        setPlayingMessageId(null);
        setIsAudioPaused(false);
      };
      setPlayingMessageId(msg.id);
      setIsAudioPaused(false);
      await audio.play();
    };

    const cachedUrl = audioUrlMapRef.current[msg.id];
    if (cachedUrl) {
      await playFromUrl(cachedUrl);
      return;
    }

    setAudioLoadingId(msg.id);
    try {
      const { audioBlob } = await synthesizeVoiceSpeech({
        text: msg.content,
        language: msg.language,
      });
      const objectUrl = URL.createObjectURL(audioBlob);
      audioUrlMapRef.current[msg.id] = objectUrl;
      await playFromUrl(objectUrl);
    } catch (err) {
      setAudioErrorById((prev) => ({
        ...prev,
        [msg.id]:
          err instanceof ApiError
            ? err.message
            : 'Audio synthesis is unavailable. Text answer remains readable.',
      }));
    } finally {
      setAudioLoadingId(null);
    }
  };

  const handleReplayAudio = async (msg: ChatMessageItem) => {
    if (playingMessageId === msg.id && audioRef.current) {
      audioRef.current.currentTime = 0;
      await audioRef.current.play();
      setIsAudioPaused(false);
      return;
    }
    await handlePlayAudio(msg);
  };

  const handleFeedback = async (msg: ChatMessageItem, helpful: boolean) => {
    updateActiveMessages((prev) =>
      prev.map((m) => (m.id === msg.id ? { ...m, feedbackSent: helpful ? 'up' : 'down' } : m)),
    );
    if (!msg.serverMessageId) return;
    try {
      await submitMessageFeedback({ message_id: msg.serverMessageId, helpful });
    } catch {
      // Keep UI responsive; feedback submission retries in Phase 3+
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 lg:py-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Sidebar: Conversation History */}
        <aside
          aria-label="Conversation history"
          className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-4 space-y-4"
        >
          <button
            type="button"
            onClick={handleNewConversation}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-agri-700 rounded-lg hover:bg-agri-800 transition-colors whitespace-nowrap"
          >
            <MessageSquarePlus className="w-4 h-4" aria-hidden="true" />
            New Conversation
          </button>

          <div>
            <p className="text-xs font-medium text-slate-500 px-1 mb-2">Recent Sessions</p>
            <ul className="space-y-1">
              {conversations.map((conv) => {
                const active = conv.id === activeConversation.id;
                return (
                  <li key={conv.id}>
                    <button
                      type="button"
                      onClick={() => setActiveConversationId(conv.id)}
                      className={`w-full text-left px-3 py-2.5 rounded-lg text-sm transition-colors ${
                        active
                          ? 'bg-agri-50 text-agri-900 font-medium'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <p className="truncate">{conv.title}</p>
                      <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                        {conv.messages.length} messages · {conv.updatedAt}
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </aside>

        {/* Main Chat Workspace */}
        <section
          aria-label="AgriGuide AI Assistant"
          className="lg:col-span-9 bg-white border border-slate-200 rounded-xl flex flex-col min-h-[680px]"
        >
          {/* Workspace Toolbar */}
          <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-lg font-bold text-slate-900">AgriGuide AI Assistant</h1>
              <p className="text-xs text-slate-500">
                Multilingual RAG Advisory · Agriculture, Government Schemes & Livestock
              </p>
            </div>

            <div
              role="group"
              aria-label="Assistant language selection"
              className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-auto"
            >
              {LANGUAGE_TABS.map((tab) => (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => setLanguage(tab.value)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    language === tab.value
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Messages Viewport */}
          <div className="flex-1 p-5 sm:p-6 space-y-6 overflow-y-auto max-h-[520px]">
            {activeConversation.messages.length === 0 ? (
              <div className="py-8 max-w-2xl mx-auto">
                <h2 className="text-xl font-semibold text-slate-900">
                  Ask about crops, government schemes, or dairy livestock
                </h2>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Type your question in English or Telugu, or press the microphone button to speak
                  and review your transcript before sending.
                </p>

                <div className="mt-6">
                  <p className="text-xs font-medium text-slate-500 mb-3">Try a sample question</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {SAMPLE_QUERIES.map((sample) => (
                      <button
                        key={sample.label}
                        type="button"
                        onClick={() => setInputText(sample.text)}
                        className="text-left p-3.5 rounded-lg border border-slate-200 hover:border-agri-700 hover:bg-agri-50/40 transition-colors"
                      >
                        <p className="text-xs font-semibold text-agri-700">{sample.label}</p>
                        <p className="mt-1 text-xs text-slate-700 leading-relaxed">{sample.text}</p>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              activeConversation.messages.map((msg) => {
                const isUser = msg.role === 'user';
                const sourcesOpen = Boolean(expandedSources[msg.id]);
                const isPlaying = playingMessageId === msg.id && !isAudioPaused;

                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-3xl rounded-xl px-4 py-3.5 text-sm leading-relaxed ${
                        isUser
                          ? 'bg-agri-700 text-white'
                          : 'bg-slate-50 border border-slate-200 text-slate-800 w-full'
                      }`}
                    >
                      {!isUser && (msg.domain || msg.statusNote) && (
                        <div className="mb-2 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                          {msg.domain && (
                            <span className="font-medium text-agri-700 capitalize">
                              Domain: {msg.domain.replace('_', ' ')}
                            </span>
                          )}
                          {msg.pipelinesUsed && msg.pipelinesUsed.length > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="capitalize">
                                Pipelines: {msg.pipelinesUsed.join(', ')}
                              </span>
                            </>
                          )}
                          {msg.statusNote && (
                            <span className="font-medium text-amber-700">{msg.statusNote}</span>
                          )}
                        </div>
                      )}

                      <p className="whitespace-pre-wrap">{msg.content}</p>

                      {!isUser && msg.eligibility && (
                        <div className="mt-3 p-3.5 rounded-lg bg-white border border-slate-200 text-xs space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900">
                              Deterministic Check · {msg.eligibility.scheme_name}
                            </span>
                            <span
                              className={`font-semibold ${
                                msg.eligibility.outcome === 'Eligible'
                                  ? 'text-agri-700'
                                  : msg.eligibility.outcome === 'Not eligible'
                                    ? 'text-red-700'
                                    : 'text-amber-700'
                              }`}
                            >
                              {msg.eligibility.outcome}
                            </span>
                          </div>
                          <p className="text-slate-600 leading-relaxed">
                            {msg.eligibility.explanation}
                          </p>
                          {msg.eligibility.missing_fields.length > 0 && (
                            <p className="text-amber-800">
                              Missing fields: {msg.eligibility.missing_fields.join(' · ')}
                            </p>
                          )}
                          <div className="pt-1 flex items-center justify-between gap-2 text-slate-500">
                            <span className="font-mono tabular-nums">
                              Rule v{msg.eligibility.rule_version} · Verified{' '}
                              {msg.eligibility.last_verified_date}
                            </span>
                            <Link
                              to="/schemes"
                              className="font-semibold text-agri-700 hover:underline whitespace-nowrap"
                            >
                              Open full eligibility form
                            </Link>
                          </div>
                        </div>
                      )}

                      {!isUser && msg.insufficientEvidence && (
                        <p className="mt-3 pt-2 border-t border-slate-200 text-xs text-amber-800">
                          Limited verified evidence was retrieved for this question. Consult your
                          local Krishi Vigyan Kendra (KVK) or agricultural officer for confirmation.
                        </p>
                      )}

                      {/* Audio Playback & Feedback Controls (Manual Trigger Only) */}
                      {!isUser && !msg.statusNote && (
                        <div className="mt-4 pt-3 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handlePlayAudio(msg)}
                              disabled={audioLoadingId === msg.id}
                              aria-label={isPlaying ? 'Pause audio response' : 'Play audio response'}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap"
                            >
                              {audioLoadingId === msg.id ? (
                                <Volume2 className="w-3.5 h-3.5 animate-pulse" aria-hidden="true" />
                              ) : isPlaying ? (
                                <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                              ) : (
                                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                              {audioLoadingId === msg.id
                                ? 'Generating MP3...'
                                : isPlaying
                                  ? 'Pause'
                                  : 'Listen (MP3)'}
                            </button>

                            {playingMessageId === msg.id && (
                              <button
                                type="button"
                                onClick={() => handleReplayAudio(msg)}
                                aria-label="Replay audio response"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-300 rounded-md hover:bg-slate-100 whitespace-nowrap"
                              >
                                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                                Replay
                              </button>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleFeedback(msg, true)}
                              aria-label="Mark answer helpful"
                              aria-pressed={msg.feedbackSent === 'up'}
                              className={`p-1.5 rounded-md border transition-colors ${
                                msg.feedbackSent === 'up'
                                  ? 'bg-agri-50 border-agri-700 text-agri-700'
                                  : 'bg-white border-slate-200 text-slate-500 hover:text-slate-900'
                              }`}
                            >
                              <ThumbsUp className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleFeedback(msg, false)}
                              aria-label="Mark answer not helpful"
                              aria-pressed={msg.feedbackSent === 'down'}
                              className={`p-1.5 rounded-md border transition-colors ${
                                msg.feedbackSent === 'down'
                                  ? 'bg-red-50 border-red-300 text-red-700'
                                  : 'bg-white border-slate-200 text-slate-500 hover:text-slate-900'
                              }`}
                            >
                              <ThumbsDown className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      )}

                      {audioErrorById[msg.id] && (
                        <p role="alert" className="mt-2 text-xs text-amber-800">
                          {audioErrorById[msg.id]}
                        </p>
                      )}

                      {/* Source References Disclosure */}
                      {!isUser && msg.sources && msg.sources.length > 0 && (
                        <div className="mt-3 pt-3 border-t border-slate-200/80">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedSources((prev) => ({ ...prev, [msg.id]: !sourcesOpen }))
                            }
                            aria-expanded={sourcesOpen}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-agri-700 hover:text-agri-800"
                          >
                            {sourcesOpen ? (
                              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                            Source references ({msg.sources.length})
                          </button>

                          {sourcesOpen && (
                            <ul className="mt-2 space-y-2">
                              {msg.sources.map((src) => (
                                <li
                                  key={src.chunk_id}
                                  className="p-3 rounded-lg bg-white border border-slate-200 text-xs"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-semibold text-slate-900">{src.title}</span>
                                    <span className="font-mono text-slate-500 tabular-nums">
                                      RRF {src.fusion_score.toFixed(3)}
                                    </span>
                                  </div>
                                  <p className="mt-0.5 text-slate-500">
                                    {src.organization} · Verified {src.last_verified_date}
                                  </p>
                                  <p className="mt-1.5 text-slate-700">{src.content}</p>
                                  {src.source_url && (
                                    <a
                                      href={src.source_url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="mt-1.5 inline-flex items-center gap-1 text-agri-700 hover:underline"
                                    >
                                      View official document
                                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                                    </a>
                                  )}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )}

                      {/* Follow-up Questions */}
                      {!isUser && msg.followUpQuestions && msg.followUpQuestions.length > 0 && (
                        <div className="mt-3 pt-3 border-t border-slate-200/80 flex flex-wrap gap-2">
                          {msg.followUpQuestions.map((q) => (
                            <button
                              key={q}
                              type="button"
                              onClick={() => void submitQuery(q)}
                              className="text-left px-3 py-1.5 text-xs font-medium text-agri-800 bg-white border border-slate-200 rounded-md hover:border-agri-700 transition-colors"
                            >
                              {q}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}

            {submitting && (
              <div className="text-xs text-slate-500">
                Running NLP routing, hybrid RAG retrieval, and grounded answer generation...
              </div>
            )}
          </div>

          {/* Input & Voice Recording Bar */}
          <div className="p-4 sm:p-5 border-t border-slate-200 bg-slate-50/50 rounded-b-xl space-y-3">
            {recorder.isRecording && (
              <div
                role="status"
                aria-live="polite"
                className="flex items-center justify-between px-3.5 py-2 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800"
              >
                <span className="font-medium">Recording voice input...</span>
                <span className="font-mono font-semibold tabular-nums">
                  {formatDurationSeconds(recorder.durationSeconds)}
                </span>
              </div>
            )}

            {transcribing && (
              <p role="status" className="text-xs text-agri-700 font-medium">
                Transcribing audio with Vachana AI STT...
              </p>
            )}

            {(recorder.error || transcriptionNote || chatError) && (
              <p role="status" className="text-xs text-amber-800">
                {recorder.error ?? transcriptionNote ?? chatError}
              </p>
            )}

            <form onSubmit={handleSubmitForm} className="flex items-end gap-2.5">
              <button
                type="button"
                onClick={handleToggleRecording}
                disabled={transcribing || submitting}
                aria-label={recorder.isRecording ? 'Stop voice recording' : 'Start voice recording'}
                className={`inline-flex items-center justify-center w-11 h-11 rounded-lg border transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-agri-700 ${
                  recorder.isRecording
                    ? 'bg-red-600 border-red-600 text-white hover:bg-red-700'
                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {recorder.isRecording ? (
                  <Square className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Mic className="w-4 h-4" aria-hidden="true" />
                )}
              </button>

              <div className="flex-1">
                <label htmlFor="assistant-query-input" className="sr-only">
                  Ask an agricultural, government scheme, or livestock question
                </label>
                <textarea
                  id="assistant-query-input"
                  rows={2}
                  value={inputText}
                  onChange={(e) => {
                    setInputText(e.target.value);
                    if (lastInputMode === 'voice' && e.target.value === '') {
                      setLastInputMode('text');
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void submitQuery(inputText);
                    }
                  }}
                  placeholder={
                    language === 'te'
                      ? 'వ్యవసాయం, ప్రభుత్వ పథకాలు లేదా పశుపోషణ గురించి అడగండి...'
                      : 'Ask in English or Telugu about crops, schemes, or livestock...'
                  }
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 resize-none focus:outline-none focus:border-agri-700 focus:ring-2 focus:ring-agri-700/15"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || !inputText.trim()}
                aria-label="Submit query"
                className="inline-flex items-center justify-center gap-1.5 h-11 px-4 text-sm font-semibold text-white bg-agri-700 rounded-lg hover:bg-agri-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                Send
              </button>
            </form>
          </div>
        </section>
      </div>
    </div>
  );
}
