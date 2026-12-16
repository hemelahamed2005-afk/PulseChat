import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRightLeft,
  Check,
  ChevronLeft,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Globe,
  History,
  Image as ImageIcon,
  Mic,
  MicOff,
  MoreVertical,
  Paperclip,
  Pencil,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  CortexAttachment,
  CortexConversation,
  CortexMessage,
  CortexModelId,
  CortexQuotaDetails,
  ReasoningMode,
  ResolvedPlatform,
  WebSourceCitation,
} from '../../types/chat';
import {
  BubbleTailLeft,
  BubbleTailRight,
  CortexAiIcon,
  MarkdownMessage,
  WHATSAPP_DOODLE_SVG,
} from '../shared/WhatsAppAssets';
import {
  checkCortexModelAvailability,
  CortexApiError,
  type CortexStreamPhase,
  generateCortexImage,
  streamCortexChat,
} from '../../services/cortexApi';
import { resolveGeneratedImageUrl, storeGeneratedImageLocally } from '../../utils/imageCache';
import { formatWhatsAppTime, sanitizeExternalUrl } from '../../utils/platform';
import {
  CORTEX_FREE_MODELS,
  formatCountdownBreakdown,
  formatDhakaDateTime,
  getAlternativeFreeModel,
  getFreeModelLabel,
} from '../../utils/quota';

interface CortexAiWorkspaceProps {
  platform: ResolvedPlatform;
  firebaseUser: User | null;
  conversations: CortexConversation[];
  activeConversationId: string;
  messages: CortexMessage[];
  onSelectConversation: (convId: string) => void;
  onCreateConversation: (searchEnabled: boolean, reasoningMode: ReasoningMode) => Promise<string>;
  onRenameConversation: (convId: string, title: string) => Promise<void>;
  onDeleteConversation: (convId: string) => Promise<void>;
  onSaveMessage: (
    convId: string,
    msg: Omit<CortexMessage, 'ownerId' | 'conversationId' | 'createdAtMs'>,
    metaUpdate: { title?: string; lastMessage: string; messageCount: number }
  ) => Promise<void>;
  onBack?: () => void;
  onRequireSignIn?: () => void;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const STARTER_PROMPTS = [
  {
    label: 'বাংলায় কোয়ান্টাম কম্পিউটিং',
    prompt: 'বাংলায় সহজভাবে কোয়ান্টাম কম্পিউটিং ও কিউবিট কীভাবে কাজ করে ব্যাখ্যা করো।',
    search: false,
  },
  {
    label: 'Step-by-step Calculus & Code',
    prompt: 'Solve ∫ x·e^x dx step by step and write a TypeScript numerical integration verifier.',
    search: false,
  },
  {
    label: 'Live Web Research',
    prompt: 'What are the most notable breakthroughs in clean energy and fusion power recently? Include sources.',
    search: true,
  },
];

const CORTEX_QUOTA_STORAGE_KEY = 'pulsechat_cortex_quota_state_v1';

interface StoredCortexQuotaState {
  selectedModel?: CortexModelId;
  quotaByModel?: Partial<Record<CortexModelId, CortexQuotaDetails>>;
  autoRestoreFromModel?: CortexModelId | null;
}

function loadStoredQuotaState(): StoredCortexQuotaState {
  try {
    const raw = localStorage.getItem(CORTEX_QUOTA_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as StoredCortexQuotaState;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function CortexAiWorkspace({
  platform,
  firebaseUser,
  conversations,
  activeConversationId,
  messages,
  onSelectConversation,
  onCreateConversation,
  onRenameConversation,
  onDeleteConversation,
  onSaveMessage,
  onBack,
  onRequireSignIn,
}: CortexAiWorkspaceProps) {
  const activeConv = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) ?? conversations[0],
    [conversations, activeConversationId]
  );

  const initialQuotaState = useMemo(() => loadStoredQuotaState(), []);

  const [inputText, setInputText] = useState('');
  const [searchEnabled, setSearchEnabled] = useState(activeConv?.searchEnabled ?? false);
  const [reasoningMode, setReasoningMode] = useState<ReasoningMode>(
    activeConv?.reasoningMode ?? 'balanced'
  );
  const [selectedModel, setSelectedModel] = useState<CortexModelId>(
    initialQuotaState.selectedModel === 'gemini-3.5-flash-lite'
      ? 'gemini-3.5-flash-lite'
      : 'gemini-4-hydrogen'
  );
  const [quotaByModel, setQuotaByModel] = useState<
    Partial<Record<CortexModelId, CortexQuotaDetails>>
  >(initialQuotaState.quotaByModel ?? {});
  const [autoRestoreFromModel, setAutoRestoreFromModel] = useState<CortexModelId | null>(
    initialQuotaState.autoRestoreFromModel ?? null
  );
  const [checkingModel, setCheckingModel] = useState<CortexModelId | null>(null);
  const [restoredNotice, setRestoredNotice] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [imageMode, setImageMode] = useState(false);
  const [attachments, setAttachments] = useState<CortexAttachment[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [editingConvId, setEditingConvId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');

  const [isStreaming, setIsStreaming] = useState(false);
  const [streamPhase, setStreamPhase] = useState<CortexStreamPhase>('thinking');
  const [retryStatusText, setRetryStatusText] = useState<string | null>(null);
  const [streamingText, setStreamingText] = useState('');
  const [streamingSources, setStreamingSources] = useState<WebSourceCitation[]>([]);
  const [streamingQueries, setStreamingQueries] = useState<string[]>([]);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [isListening, setIsListening] = useState(false);
  const [voiceLang, setVoiceLang] = useState<'en-US' | 'bn-BD'>('en-US');

  const abortRef = useRef<AbortController | null>(null);
  const inFlightRef = useRef(false);
  const lastProbeAttemptRef = useRef<Record<string, number>>({});
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (activeConv) {
      setSearchEnabled(activeConv.searchEnabled);
      setReasoningMode(activeConv.reasoningMode);
    }
  }, [activeConv?.id]);

  useEffect(() => {
    try {
      localStorage.setItem(
        CORTEX_QUOTA_STORAGE_KEY,
        JSON.stringify({
          selectedModel,
          quotaByModel,
          autoRestoreFromModel,
        } satisfies StoredCortexQuotaState)
      );
    } catch {
      // ignore storage errors
    }
  }, [selectedModel, quotaByModel, autoRestoreFromModel]);

  const hasAnyQuotaWait = Object.keys(quotaByModel).length > 0;
  useEffect(() => {
    if (!hasAnyQuotaWait) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [hasAnyQuotaWait]);

  const verifyModelAvailability = useCallback(
    async (model: CortexModelId, options: { autoRestore?: boolean } = {}) => {
      if (!firebaseUser || checkingModel) return;
      lastProbeAttemptRef.current[model] = Date.now();
      setCheckingModel(model);
      try {
        const res = await checkCortexModelAvailability(firebaseUser, model);
        if (res.available) {
          setQuotaByModel((prev) => {
            const next = { ...prev };
            delete next[model];
            return next;
          });
          setErrorBanner(null);
          if (options.autoRestore || autoRestoreFromModel === model) {
            setSelectedModel(model);
            setAutoRestoreFromModel(null);
            setRestoredNotice(
              `${getFreeModelLabel(model)} quota has reset and is available again. Restored automatically.`
            );
          } else {
            setRestoredNotice(`${getFreeModelLabel(model)} is now available.`);
          }
        } else if (res.quota) {
          setQuotaByModel((prev) => ({
            ...prev,
            [model]: res.quota,
          }));
          if (res.message) {
            setErrorBanner(res.message);
          }
        } else if (res.message || res.error) {
          setErrorBanner(res.message || res.error || null);
        }
      } catch {
        // Keep existing quota lock until the API explicitly confirms availability.
      } finally {
        setCheckingModel(null);
      }
    },
    [firebaseUser, checkingModel, autoRestoreFromModel]
  );

  // Automatically probe API when countdown hits 0 (or conservatively every 90s when reset time is unknown).
  useEffect(() => {
    if (!firebaseUser || checkingModel) return;
    const targetModel: CortexModelId | undefined =
      autoRestoreFromModel && quotaByModel[autoRestoreFromModel]
        ? autoRestoreFromModel
        : quotaByModel[selectedModel]
          ? selectedModel
          : undefined;
    if (!targetModel) return;
    const quota = quotaByModel[targetModel];
    if (!quota || quota.kind === 'search_quota' || quota.kind === 'plan_unavailable') return;

    const lastProbe = lastProbeAttemptRef.current[targetModel] ?? 0;
    const cooldownMs = 45_000;
    if (quota.resetAtMs !== null) {
      if (nowMs >= quota.resetAtMs && nowMs - lastProbe >= cooldownMs) {
        void verifyModelAvailability(targetModel, {
          autoRestore: targetModel === autoRestoreFromModel,
        });
      }
    } else if (nowMs - lastProbe >= 90_000) {
      void verifyModelAvailability(targetModel, {
        autoRestore: targetModel === autoRestoreFromModel,
      });
    }
  }, [
    firebaseUser,
    checkingModel,
    autoRestoreFromModel,
    quotaByModel,
    selectedModel,
    nowMs,
    verifyModelAvailability,
  ]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, streamingText, isStreaming]);

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setErrorBanner(null);
    const next: CortexAttachment[] = [];

    for (const file of Array.from(files).slice(0, 4 - attachments.length)) {
      if (file.size > 7 * 1024 * 1024) {
        setErrorBanner(`"${file.name}" exceeds the 7MB upload limit.`);
        continue;
      }

      const mime =
        file.type ||
        (file.name.endsWith('.md')
          ? 'text/markdown'
          : file.name.endsWith('.ts') || file.name.endsWith('.tsx') || file.name.endsWith('.py')
          ? 'text/plain'
          : file.name.endsWith('.json')
          ? 'application/json'
          : file.name.endsWith('.csv')
          ? 'text/csv'
          : 'text/plain');

      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const res = String(reader.result || '');
          const commaIdx = res.indexOf(',');
          resolve(commaIdx >= 0 ? res.slice(commaIdx + 1) : res);
        };
        reader.onerror = () => reject(new Error('Failed to read file.'));
        reader.readAsDataURL(file);
      });

      next.push({
        id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: file.name,
        mimeType: mime,
        dataBase64: base64,
        previewUrl: mime.startsWith('image/') ? `data:${mime};base64,${base64}` : undefined,
        sizeBytes: file.size,
      });
    }

    if (next.length > 0) {
      setAttachments((prev) => [...prev, ...next].slice(0, 4));
    }
  };

  const handlePaste = async (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const files: File[] = [];
    for (const item of Array.from(items)) {
      if (item.kind === 'file') {
        const f = item.getAsFile();
        if (f) files.push(f);
      }
    }
    if (files.length > 0) {
      const dt = new DataTransfer();
      files.forEach((f) => dt.items.add(f));
      await handleFilesSelected(dt.files);
    }
  };

  const toggleVoiceInput = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setErrorBanner('Voice input is not supported in this browser.');
      return;
    }

    const rec = new SpeechRec();
    rec.lang = voiceLang;
    rec.interimResults = false;
    rec.continuous = false;
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setInputText((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onerror = (ev) => {
      setErrorBanner(`Voice recognition error: ${ev.error}`);
      setIsListening(false);
    };
    rec.onend = () => {
      setIsListening(false);
    };
    recognitionRef.current = rec;
    setIsListening(true);
    rec.start();
  };

  const handleStopGenerating = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    inFlightRef.current = false;
    setIsStreaming(false);
    setRetryStatusText(null);
  };

  const activeModelQuota = quotaByModel[selectedModel] ?? null;
  const isSelectedModelBlocked = Boolean(
    activeModelQuota && activeModelQuota.kind !== 'search_quota'
  );

  const handleSwitchFreeModel = (targetModel: CortexModelId, fromExhausted = false) => {
    if (fromExhausted && selectedModel !== targetModel) {
      setAutoRestoreFromModel(selectedModel);
    }
    setSelectedModel(targetModel);
    setErrorBanner(null);
    setRestoredNotice(null);
  };

  const sendPrompt = async (
    promptText: string,
    overrideSearch?: boolean,
    skipUserSave = false,
    currentAttachments: CortexAttachment[] = attachments
  ) => {
    const trimmed = promptText.trim();
    if ((!trimmed && currentAttachments.length === 0) || isStreaming || inFlightRef.current) return;

    if (isSelectedModelBlocked && !imageMode) {
      setErrorBanner(
        `${getFreeModelLabel(selectedModel)} quota is currently exhausted. Switch to ${getFreeModelLabel(getAlternativeFreeModel(selectedModel))} or wait for reset.`
      );
      return;
    }

    setErrorBanner(null);
    setRestoredNotice(null);
    setRetryStatusText(null);

    if (!firebaseUser) {
      setErrorBanner('Sign in with Google to chat with Cortex AI and save your history.');
      return;
    }

    inFlightRef.current = true;
    const useSearch = overrideSearch ?? searchEnabled;

    try {
      let targetConvId = activeConv?.id;
      if (!targetConvId) {
        targetConvId = await onCreateConversation(useSearch, reasoningMode);
      }

      const nowLabel = formatWhatsAppTime();
      const isFirstUserTurn = messages.filter((m) => m.role === 'user').length === 0;
      const autoTitle = isFirstUserTurn
        ? (trimmed || currentAttachments[0]?.name || 'Cortex AI Chat').slice(0, 48)
        : undefined;

      if (!skipUserSave) {
        const userMsgId = `c_u_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        await onSaveMessage(
          targetConvId,
          {
            id: userMsgId,
            role: 'user',
            text: trimmed || `Uploaded ${currentAttachments.map((a) => a.name).join(', ')}`,
            timestampLabel: nowLabel,
            attachmentLabel:
              currentAttachments.length > 0
                ? currentAttachments.map((a) => a.name).join(', ')
                : undefined,
            attachmentPreviews: currentAttachments.map((a) => ({
              name: a.name,
              mimeType: a.mimeType,
              previewUrl: a.previewUrl,
            })),
          },
          {
            ...(autoTitle ? { title: autoTitle } : {}),
            lastMessage: trimmed || currentAttachments[0]?.name || 'Attachment',
            messageCount: messages.length + 1,
          }
        );
        setInputText('');
        setAttachments([]);
      }

      // Image generation mode
      if (imageMode && currentAttachments.length === 0 && !skipUserSave) {
        setIsStreaming(true);
        setStreamPhase('thinking');
        setStreamingText('');
        try {
          const result = await generateCortexImage(firebaseUser, trimmed, '1:1', false);
          const localToken = storeGeneratedImageLocally(result.imageDataUrl);
          const aiMsgId = `c_a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          await onSaveMessage(
            targetConvId,
            {
              id: aiMsgId,
              role: 'assistant',
              text: result.caption || `Generated image for: "${trimmed}"`,
              timestampLabel: formatWhatsAppTime(),
              generatedImageUrl: localToken,
            },
            {
              lastMessage: `Image: ${trimmed}`.slice(0, 120),
              messageCount: messages.length + 2,
            }
          );
        } catch (err) {
          setErrorBanner(err instanceof Error ? err.message : 'Image generation failed.');
        } finally {
          setIsStreaming(false);
        }
        return;
      }

      // Standard / Web Search / Multimodal streaming chat
      const controller = new AbortController();
      abortRef.current = controller;
      setIsStreaming(true);
      setStreamPhase(useSearch ? 'searching' : 'thinking');
      setStreamingText('');
      setStreamingSources([]);
      setStreamingQueries([]);

      let accumulated = '';
      let collectedSources: WebSourceCitation[] = [];
      let collectedQueries: string[] = [];

      try {
        const historyPayload = messages
          .filter((m) => m.id !== 'cortex_msg_welcome')
          .slice(-16)
          .map((m) => ({ role: m.role, text: m.text }));

        await streamCortexChat({
          user: firebaseUser,
          message: trimmed,
          history: historyPayload,
          attachments: currentAttachments,
          searchEnabled: useSearch,
          reasoningMode,
          model: selectedModel,
          signal: controller.signal,
          onStatus: (phase, meta) => {
            setStreamPhase(phase);
            if (phase === 'retrying') {
              const sec = meta?.delayMs ? Math.max(1, Math.round(meta.delayMs / 1000)) : 2;
              setRetryStatusText(
                `Temporary rate limit — retrying automatically in ${sec}s (attempt ${meta?.attempt ?? 1})...`
              );
            } else {
              setRetryStatusText(null);
            }
          },
          onDelta: (chunk) => {
            accumulated += chunk;
            setStreamingText(accumulated);
          },
          onSources: (sources, queries) => {
            collectedSources = sources;
            collectedQueries = queries;
            setStreamingSources(sources);
            setStreamingQueries(queries);
          },
        });

        // Request succeeded — clear any stale quota state for this model
        setQuotaByModel((prev) => {
          if (!prev[selectedModel]) return prev;
          const next = { ...prev };
          delete next[selectedModel];
          return next;
        });

        if (accumulated.trim()) {
          const aiMsgId = `c_a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          await onSaveMessage(
            targetConvId,
            {
              id: aiMsgId,
              role: 'assistant',
              text: accumulated.trim(),
              timestampLabel: formatWhatsAppTime(),
              sourcesCount: collectedSources.length,
              sources: collectedSources,
              searchQueries: collectedQueries,
            },
            {
              lastMessage: accumulated.trim().slice(0, 140),
              messageCount: messages.length + (skipUserSave ? 1 : 2),
            }
          );
        }
      } catch (err) {
        if ((err as Error).name === 'AbortError') {
          if (accumulated.trim()) {
            const aiMsgId = `c_a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
            await onSaveMessage(
              targetConvId,
              {
                id: aiMsgId,
                role: 'assistant',
                text: `${accumulated.trim()}\n\n*(Stopped)*`,
                timestampLabel: formatWhatsAppTime(),
                sourcesCount: collectedSources.length,
                sources: collectedSources,
              },
              {
                lastMessage: accumulated.trim().slice(0, 140),
                messageCount: messages.length + (skipUserSave ? 1 : 2),
              }
            );
          }
        } else {
          if (err instanceof CortexApiError && err.quota) {
            const quotaModel = (
              err.quota.model === 'gemini-3.5-flash-lite'
                ? 'gemini-3.5-flash-lite'
                : 'gemini-4-hydrogen'
            ) as CortexModelId;
            setQuotaByModel((prev) => ({
              ...prev,
              [quotaModel]: err.quota,
            }));
            lastProbeAttemptRef.current[quotaModel] = Date.now();
          }
          setErrorBanner(err instanceof Error ? err.message : 'Cortex AI service unavailable.');
        }
      } finally {
        abortRef.current = null;
        setIsStreaming(false);
        setRetryStatusText(null);
        setStreamingText('');
        setStreamingSources([]);
        setStreamingQueries([]);
      }
    } finally {
      inFlightRef.current = false;
    }
  };

  const handleRegenerateLast = async () => {
    const lastUser = [...messages].reverse().find((m) => m.role === 'user');
    if (!lastUser) return;
    await sendPrompt(lastUser.text, searchEnabled, true, []);
  };

  const handleCopyMessage = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // ignore
    }
  };

  const headerClasses =
    platform === 'android'
      ? 'bg-[#008069] dark:bg-[#202c33] text-white'
      : platform === 'ios'
      ? 'bg-[#f6f6f6]/95 dark:bg-[#1c1c1e]/95 backdrop-blur-md text-[#111b21] dark:text-[#e9edef] border-b border-[#c6c6c8] dark:border-[#2a3942]'
      : 'bg-[#f0f2f5] dark:bg-[#202c33] text-[#111b21] dark:text-[#e9edef] border-b border-[#e9edef] dark:border-[#2a3942]';

  return (
    <div className="flex h-full w-full relative overflow-hidden bg-[#efeae2] dark:bg-[#0b141a]">
      {/* Wallpaper Pattern */}
      <div
        className="absolute inset-0 pointer-events-none opacity-90 dark:opacity-20"
        style={{ backgroundImage: WHATSAPP_DOODLE_SVG }}
      />

      {/* Conversation History Drawer */}
      {historyOpen && (
        <aside
          aria-label="Cortex AI conversation history"
          className="absolute md:relative inset-y-0 left-0 z-30 w-[290px] max-w-[85vw] bg-white dark:bg-[#111b21] border-r border-[#e9edef] dark:border-[#2a3942] flex flex-col shadow-lg md:shadow-none"
        >
          <div className="h-[59px] px-4 flex items-center justify-between bg-[#f0f2f5] dark:bg-[#202c33] border-b border-[#e9edef] dark:border-[#2a3942]">
            <div className="flex items-center gap-2">
              <History size={18} className="text-[#00a884]" />
              <span className="font-semibold text-[15px] text-[#111b21] dark:text-[#e9edef]">
                Cortex History
              </span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={async () => {
                  const id = await onCreateConversation(searchEnabled, reasoningMode);
                  onSelectConversation(id);
                  if (window.innerWidth < 768) setHistoryOpen(false);
                }}
                className="p-2 rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-[#00a884]"
                aria-label="New Cortex AI chat"
                title="New Chat"
              >
                <Plus size={19} />
              </button>
              <button
                type="button"
                onClick={() => setHistoryOpen(false)}
                className="p-2 rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-[#54656f] dark:text-[#aebac1]"
                aria-label="Close history"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto wa-scrollbar divide-y divide-[#f0f2f5] dark:divide-[#202c33]">
            {conversations.map((conv) => {
              const isSelected = conv.id === activeConv?.id;
              const isEditing = editingConvId === conv.id;
              return (
                <div
                  key={conv.id}
                  className={`group px-3.5 py-3 flex items-start justify-between gap-2 transition-colors ${
                    isSelected
                      ? 'bg-[#f0f2f5] dark:bg-[#2a3942]'
                      : 'hover:bg-[#f5f6f6] dark:hover:bg-[#202c33]'
                  }`}
                >
                  {isEditing ? (
                    <form
                      className="flex-1 flex items-center gap-1.5"
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (editingTitle.trim()) {
                          await onRenameConversation(conv.id, editingTitle);
                        }
                        setEditingConvId(null);
                      }}
                    >
                      <input
                        type="text"
                        value={editingTitle}
                        onChange={(e) => setEditingTitle(e.target.value)}
                        autoFocus
                        className="flex-1 px-2 py-1 text-[13px] rounded border border-[#00a884] bg-white dark:bg-[#111b21] text-[#111b21] dark:text-[#e9edef] outline-none"
                      />
                      <button
                        type="submit"
                        className="p-1 text-[#00a884]"
                        aria-label="Save conversation name"
                      >
                        <Check size={15} />
                      </button>
                    </form>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectConversation(conv.id);
                          if (window.innerWidth < 768) setHistoryOpen(false);
                        }}
                        className="flex-1 text-left min-w-0 cursor-pointer"
                      >
                        <div className="text-[14px] font-medium text-[#111b21] dark:text-[#e9edef] truncate">
                          {conv.title}
                        </div>
                        <div className="text-[12px] text-[#667781] dark:text-[#8696a0] truncate mt-0.5">
                          {conv.lastMessage}
                        </div>
                      </button>
                      <div className="flex items-center gap-0.5 opacity-80 group-hover:opacity-100">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingConvId(conv.id);
                            setEditingTitle(conv.title);
                          }}
                          className="p-1.5 rounded hover:bg-black/5 dark:hover:bg-white/10 text-[#54656f] dark:text-[#aebac1]"
                          aria-label={`Rename ${conv.title}`}
                        >
                          <Pencil size={13} />
                        </button>
                        {conversations.length > 1 && (
                          <button
                            type="button"
                            onClick={() => onDeleteConversation(conv.id)}
                            className="p-1.5 rounded hover:bg-red-500/10 text-[#54656f] hover:text-red-600 dark:text-[#aebac1]"
                            aria-label={`Delete ${conv.title}`}
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </aside>
      )}

      {/* Main Cortex Chat Column */}
      <div className="flex-1 flex flex-col min-w-0 relative z-10">
        {/* Top Header */}
        <header className={`h-[59px] px-3 sm:px-4 flex items-center justify-between gap-2 shrink-0 ${headerClasses}`}>
          <div className="flex items-center gap-2.5 min-w-0">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="p-1.5 -ml-1 rounded-full hover:bg-black/10 transition-colors cursor-pointer"
                aria-label="Back to chats"
              >
                {platform === 'ios' ? (
                  <ChevronLeft size={24} className="text-[#007aff]" />
                ) : (
                  <ArrowLeft size={21} />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => setInfoOpen((v) => !v)}
              className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
              aria-label="Open Cortex AI profile"
            >
              <div className="w-10 h-10 rounded-full bg-white dark:bg-[#111b21] shadow-xs flex items-center justify-center shrink-0">
                <CortexAiIcon size={26} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold text-[15.5px] truncate">Cortex AI</span>
                  <Check
                    size={13}
                    className={`shrink-0 rounded-full p-0.5 ${
                      platform === 'android'
                        ? 'bg-white text-[#008069]'
                        : 'bg-[#00a884] text-white'
                    }`}
                  />
                </div>
                <div
                  className={`text-[12px] truncate ${
                    platform === 'android'
                      ? 'text-white/85'
                      : 'text-[#667781] dark:text-[#8696a0]'
                  }`}
                >
                  {isStreaming
                    ? streamPhase === 'searching'
                      ? 'Searching live web...'
                      : streamPhase === 'retrying'
                        ? 'Retrying temporary rate limit...'
                        : streamPhase === 'thinking'
                          ? 'Thinking...'
                          : 'Responding...'
                    : `${getFreeModelLabel(selectedModel)} · Bengali & English`}
                </div>
              </div>
            </button>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <select
              aria-label="Free AI model"
              value={selectedModel}
              onChange={(e) => {
                setAutoRestoreFromModel(null);
                handleSwitchFreeModel(e.target.value as CortexModelId, false);
              }}
              className={`hidden sm:block text-[12px] font-medium px-2 py-1.5 rounded-lg border outline-none cursor-pointer ${
                platform === 'android'
                  ? 'bg-white/15 border-white/25 text-white'
                  : 'bg-white dark:bg-[#2a3942] border-[#d1d7db] dark:border-[#3b4a54] text-[#111b21] dark:text-[#e9edef]'
              }`}
            >
              {CORTEX_FREE_MODELS.map((m) => {
                const blocked =
                  quotaByModel[m.id] && quotaByModel[m.id]?.kind !== 'search_quota';
                return (
                  <option key={m.id} value={m.id} className="text-[#111b21]">
                    {m.shortLabel}
                    {blocked ? ' (Quota reached)' : ''}
                  </option>
                );
              })}
            </select>

            <select
              aria-label="Reasoning mode"
              value={reasoningMode}
              onChange={(e) => setReasoningMode(e.target.value as ReasoningMode)}
              disabled={selectedModel !== 'gemini-4-hydrogen'}
              title={
                selectedModel === 'gemini-4-hydrogen'
                  ? 'Reasoning depth'
                  : 'Reasoning level applies to Gemini 4 Hydrogen'
              }
              className={`hidden sm:block text-[12px] font-medium px-2 py-1.5 rounded-lg border outline-none cursor-pointer disabled:opacity-55 ${
                platform === 'android'
                  ? 'bg-white/15 border-white/25 text-white'
                  : 'bg-white dark:bg-[#2a3942] border-[#d1d7db] dark:border-[#3b4a54] text-[#111b21] dark:text-[#e9edef]'
              }`}
            >
              <option value="fast" className="text-[#111b21]">Fast</option>
              <option value="balanced" className="text-[#111b21]">Balanced</option>
              <option value="deep" className="text-[#111b21]">Deep Analysis</option>
            </select>

            <button
              type="button"
              onClick={() => setHistoryOpen((v) => !v)}
              className={`p-2 rounded-full transition-colors cursor-pointer ${
                platform === 'android'
                  ? 'hover:bg-white/15'
                  : 'hover:bg-black/5 dark:hover:bg-white/10 text-[#54656f] dark:text-[#aebac1]'
              }`}
              aria-label="Toggle Cortex AI chat history"
              title="Conversation History"
            >
              <History size={20} />
            </button>

            <button
              type="button"
              onClick={async () => {
                const id = await onCreateConversation(searchEnabled, reasoningMode);
                onSelectConversation(id);
              }}
              className={`p-2 rounded-full transition-colors cursor-pointer ${
                platform === 'android'
                  ? 'hover:bg-white/15'
                  : 'hover:bg-black/5 dark:hover:bg-white/10 text-[#54656f] dark:text-[#aebac1]'
              }`}
              aria-label="Start new Cortex AI chat"
              title="New Chat"
            >
              <Plus size={20} />
            </button>

            <button
              type="button"
              onClick={() => setInfoOpen((v) => !v)}
              className={`p-2 rounded-full transition-colors cursor-pointer ${
                platform === 'android'
                  ? 'hover:bg-white/15'
                  : 'hover:bg-black/5 dark:hover:bg-white/10 text-[#54656f] dark:text-[#aebac1]'
              }`}
              aria-label="Cortex AI info"
            >
              <MoreVertical size={20} />
            </button>
          </div>
        </header>

        {/* Mobile Model & Reasoning Sub-bar */}
        <div className="sm:hidden px-3 py-1.5 bg-[#f0f2f5] dark:bg-[#202c33] border-b border-[#e9edef] dark:border-[#2a3942] flex items-center justify-between gap-2 text-[12px]">
          <select
            aria-label="Free AI model mobile"
            value={selectedModel}
            onChange={(e) => {
              setAutoRestoreFromModel(null);
              handleSwitchFreeModel(e.target.value as CortexModelId, false);
            }}
            className="flex-1 min-w-0 px-2 py-1 rounded-md border border-[#d1d7db] dark:border-[#3b4a54] bg-white dark:bg-[#2a3942] text-[#111b21] dark:text-[#e9edef] outline-none"
          >
            {CORTEX_FREE_MODELS.map((m) => {
              const blocked =
                quotaByModel[m.id] && quotaByModel[m.id]?.kind !== 'search_quota';
              return (
                <option key={m.id} value={m.id}>
                  {m.shortLabel}
                  {blocked ? ' (Quota reached)' : ''}
                </option>
              );
            })}
          </select>

          <select
            aria-label="Reasoning mode mobile"
            value={reasoningMode}
            onChange={(e) => setReasoningMode(e.target.value as ReasoningMode)}
            disabled={selectedModel !== 'gemini-4-hydrogen'}
            className="px-2 py-1 rounded-md border border-[#d1d7db] dark:border-[#3b4a54] bg-white dark:bg-[#2a3942] text-[#111b21] dark:text-[#e9edef] outline-none disabled:opacity-55"
          >
            <option value="fast">Fast</option>
            <option value="balanced">Balanced</option>
            <option value="deep">Deep</option>
          </select>
        </div>

        {/* Auth Notice or Error / Quota Banners */}
        {!firebaseUser && (
          <div className="px-4 py-2.5 bg-[#fff3cd] dark:bg-[#3a3014] border-b border-[#ffe69c] dark:border-[#5a4a1b] flex items-center justify-between gap-3 text-[13px] text-[#664d03] dark:text-[#ffda6a]">
            <span>Sign in with Google to send live queries to Cortex AI and persist your history.</span>
            {onRequireSignIn && (
              <button
                type="button"
                onClick={onRequireSignIn}
                className="px-3 py-1 rounded-full bg-[#00a884] text-white text-[12px] font-medium shrink-0 cursor-pointer"
              >
                Sign in
              </button>
            )}
          </div>
        )}

        {restoredNotice && (
          <div
            role="status"
            className="px-4 py-2 bg-emerald-50 dark:bg-emerald-950/50 border-b border-emerald-200 dark:border-emerald-900 flex items-center justify-between gap-3 text-[12.5px] text-emerald-800 dark:text-emerald-200"
          >
            <span className="flex items-center gap-1.5">
              <Check size={14} className="shrink-0" />
              {restoredNotice}
            </span>
            <button
              type="button"
              onClick={() => setRestoredNotice(null)}
              aria-label="Dismiss notice"
              className="p-0.5"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {autoRestoreFromModel &&
          autoRestoreFromModel !== selectedModel &&
          quotaByModel[autoRestoreFromModel] && (() => {
            const origQuota = quotaByModel[autoRestoreFromModel]!;
            const dhaka =
              origQuota.resetAtMs !== null ? formatDhakaDateTime(origQuota.resetAtMs) : null;
            const countdown =
              origQuota.resetAtMs !== null
                ? formatCountdownBreakdown(Math.max(0, origQuota.resetAtMs - nowMs))
                : null;
            return (
              <div className="px-4 py-2 bg-[#e8f4fd] dark:bg-[#142c3c] border-b border-[#b8dcf7] dark:border-[#244c66] flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#0c4a6e] dark:text-[#bae6fd]">
                <div className="flex items-center gap-2 flex-wrap">
                  <Clock size={14} className="shrink-0" />
                  <span>
                    Switched to <strong>{getFreeModelLabel(selectedModel)}</strong>. Waiting to
                    auto-restore <strong>{getFreeModelLabel(autoRestoreFromModel)}</strong>:{' '}
                    {dhaka && countdown
                      ? `${countdown.exactLabel} · ${dhaka.fullLabel}`
                      : 'Reset time unknown'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={checkingModel === autoRestoreFromModel}
                    onClick={() =>
                      void verifyModelAvailability(autoRestoreFromModel, { autoRestore: true })
                    }
                    className="px-2 py-0.5 rounded bg-white/80 dark:bg-white/10 font-medium hover:bg-white cursor-pointer disabled:opacity-50"
                  >
                    {checkingModel === autoRestoreFromModel ? 'Checking...' : 'Check now'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAutoRestoreFromModel(null)}
                    className="underline opacity-80 hover:opacity-100 cursor-pointer"
                  >
                    Stay on {getFreeModelLabel(selectedModel)}
                  </button>
                </div>
              </div>
            );
          })()}

        {activeModelQuota && (() => {
          const isSearch = activeModelQuota.kind === 'search_quota';
          const isPlanUnavailable = activeModelQuota.kind === 'plan_unavailable';
          const altModel =
            activeModelQuota.alternativeModel ?? getAlternativeFreeModel(selectedModel);
          const hasReset = activeModelQuota.resetAtMs !== null;
          const remainingMs = hasReset
            ? Math.max(0, (activeModelQuota.resetAtMs as number) - nowMs)
            : 0;
          const countdown = hasReset ? formatCountdownBreakdown(remainingMs) : null;
          const dhaka = hasReset ? formatDhakaDateTime(activeModelQuota.resetAtMs as number) : null;

          return (
            <div
              role="region"
              aria-label="Cortex AI quota status"
              className="px-4 py-3 bg-amber-50 dark:bg-amber-950/45 border-b border-amber-200 dark:border-amber-800/80 text-[12.5px] text-amber-950 dark:text-amber-100 space-y-2"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2">
                  <AlertTriangle size={16} className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="font-semibold text-[13px]">
                      {isSearch
                        ? 'Google Search grounding quota exhausted on free tier'
                        : isPlanUnavailable
                          ? `${getFreeModelLabel(selectedModel)} is unavailable on free quota (limit: 0)`
                          : activeModelQuota.isDailyLimit
                            ? countdown
                              ? countdown.dailyHeadline
                              : `Daily limit reached for ${getFreeModelLabel(selectedModel)}.`
                            : `Rate limit reached for ${getFreeModelLabel(selectedModel)}`}
                    </div>

                    {!isSearch && (
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-amber-900 dark:text-amber-200">
                        {dhaka && countdown ? (
                          <>
                            <span>
                              Expected reset (BST):{' '}
                              <strong className="tabular-nums">{dhaka.fullLabel}</strong>
                            </span>
                            <span className="inline-flex items-center gap-1 font-mono font-semibold tabular-nums px-2 py-0.5 rounded bg-amber-200/60 dark:bg-amber-900/60">
                              <Clock size={12} />
                              {remainingMs > 0
                                ? countdown.exactLabel
                                : checkingModel === selectedModel
                                  ? 'Verifying with API...'
                                  : '0d 00h 00m 00s · Checking API'}
                            </span>
                          </>
                        ) : (
                          <span>
                            Expected reset: <strong>Reset time unknown</strong> (API did not return a
                            reset timestamp)
                          </span>
                        )}
                      </div>
                    )}

                    <div className="text-[11.5px] opacity-85">
                      Chat history is preserved. No payment required to wait for quota reset.
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                {isSearch ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchEnabled(false);
                      setQuotaByModel((prev) => {
                        const next = { ...prev };
                        delete next[selectedModel];
                        return next;
                      });
                      setErrorBanner(null);
                      const lastUser = [...messages].reverse().find((m) => m.role === 'user');
                      if (lastUser) {
                        void sendPrompt(lastUser.text, false, true, []);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#008069] hover:bg-[#006d59] text-white text-[12px] font-medium cursor-pointer"
                  >
                    <Globe size={13} />
                    Turn Off Web Search &amp; Retry
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleSwitchFreeModel(altModel, !isPlanUnavailable)}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#008069] hover:bg-[#006d59] text-white text-[12px] font-medium cursor-pointer"
                  >
                    <ArrowRightLeft size={13} />
                    Switch to {getFreeModelLabel(altModel)} (Free)
                  </button>
                )}

                {!isSearch && !isPlanUnavailable && (
                  <button
                    type="button"
                    disabled={checkingModel === selectedModel}
                    onClick={() =>
                      void verifyModelAvailability(selectedModel, { autoRestore: false })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-white/90 dark:bg-[#2a3942] border border-amber-300 dark:border-amber-700 text-amber-950 dark:text-amber-100 text-[12px] font-medium hover:bg-white cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw
                      size={12}
                      className={checkingModel === selectedModel ? 'animate-spin' : ''}
                    />
                    {checkingModel === selectedModel ? 'Checking API...' : 'Check Availability Now'}
                  </button>
                )}
              </div>
            </div>
          );
        })()}

        {errorBanner && !activeModelQuota && (
          <div
            role="alert"
            className="px-4 py-2.5 bg-red-50 dark:bg-red-950/60 border-b border-red-200 dark:border-red-900 flex items-center justify-between gap-3 text-[13px] text-red-700 dark:text-red-300"
          >
            <span>{errorBanner}</span>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              aria-label="Dismiss error"
              className="p-1"
            >
              <X size={15} />
            </button>
          </div>
        )}

        {/* Message List */}
        <div className="flex-1 overflow-y-auto wa-scrollbar px-3 sm:px-8 md:px-14 py-4 space-y-3">
          {/* Date Separator */}
          <div className="flex justify-center">
            <span className="px-3 py-1 rounded-lg bg-white/90 dark:bg-[#182229] shadow-[0_1px_0.5px_rgba(11,20,26,0.13)] text-[12px] text-[#54656f] dark:text-[#8696a0]">
              Cortex AI · End-to-End Authenticated
            </span>
          </div>

          {/* Starter Prompts when fresh chat */}
          {messages.length <= 1 && (
            <div className="flex flex-wrap justify-center gap-2 py-2">
              {STARTER_PROMPTS.map((sp) => (
                <button
                  key={sp.label}
                  type="button"
                  onClick={() => sendPrompt(sp.prompt, sp.search)}
                  className="px-3.5 py-1.5 rounded-full bg-white/95 dark:bg-[#202c33] border border-[#d1d7db] dark:border-[#2a3942] text-[12.5px] font-medium text-[#111b21] dark:text-[#e9edef] hover:border-[#00a884] transition-colors shadow-2xs cursor-pointer"
                >
                  {sp.label}
                </button>
              ))}
            </div>
          )}

          {messages.map((msg, idx) => {
            const isUser = msg.role === 'user';
            const resolvedImg = resolveGeneratedImageUrl(msg.generatedImageUrl);
            const isLastAssistant =
              !isUser && idx === messages.length - 1 && msg.id !== 'cortex_msg_welcome';

            return (
              <div
                key={msg.id}
                className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`relative max-w-[90%] sm:max-w-[78%] rounded-lg px-3 py-2 shadow-[0_1px_0.5px_rgba(11,20,26,0.13)] ${
                    isUser
                      ? 'bg-[#d9fdd3] dark:bg-[#005c4b] rounded-tr-none'
                      : 'bg-white dark:bg-[#202c33] rounded-tl-none'
                  }`}
                >
                  {isUser ? <BubbleTailRight /> : <BubbleTailLeft />}

                  {!isUser && (
                    <div className="flex items-center gap-1.5 mb-1">
                      <CortexAiIcon size={14} />
                      <span className="text-[11.5px] font-semibold text-[#008069] dark:text-[#00a884]">
                        Cortex AI
                      </span>
                    </div>
                  )}

                  {msg.attachmentPreviews && msg.attachmentPreviews.length > 0 && (
                    <div className="flex flex-wrap gap-2 mb-2">
                      {msg.attachmentPreviews.map((att, aIdx) =>
                        att.previewUrl ? (
                          <img
                            key={aIdx}
                            src={att.previewUrl}
                            alt={att.name}
                            className="max-h-40 rounded-md border border-black/10 object-cover"
                          />
                        ) : (
                          <div
                            key={aIdx}
                            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-black/5 dark:bg-white/10 text-[12px]"
                          >
                            <FileText size={14} />
                            <span className="truncate max-w-[160px]">{att.name}</span>
                          </div>
                        )
                      )}
                    </div>
                  )}

                  {msg.attachmentLabel && !msg.attachmentPreviews && (
                    <div className="flex items-center gap-1.5 mb-1.5 px-2 py-1 rounded bg-black/5 dark:bg-white/10 text-[12px] text-[#54656f] dark:text-[#aebac1]">
                      <Paperclip size={13} />
                      <span>{msg.attachmentLabel}</span>
                    </div>
                  )}

                  {resolvedImg && (
                    <div className="mb-2 space-y-1.5">
                      <img
                        src={resolvedImg}
                        alt={msg.text}
                        className="max-w-full max-h-[340px] rounded-md border border-black/10 object-contain bg-[#f0f2f5]"
                      />
                      <a
                        href={resolvedImg}
                        download={`cortex-ai-${msg.id}.png`}
                        className="inline-flex items-center gap-1 text-[12px] text-[#008069] dark:text-[#00a884] hover:underline"
                      >
                        <Download size={13} /> Download image
                      </a>
                    </div>
                  )}

                  {isUser ? (
                    <p className="text-[14.2px] leading-[1.45] text-[#111b21] dark:text-[#e9edef] whitespace-pre-wrap break-words">
                      {msg.text}
                    </p>
                  ) : (
                    <MarkdownMessage content={msg.text} />
                  )}

                  {/* Web Citations */}
                  {msg.sources && msg.sources.length > 0 && (
                    <div className="mt-2.5 pt-2 border-t border-[#e9edef] dark:border-[#2a3942]">
                      <div className="text-[11px] font-semibold text-[#667781] dark:text-[#8696a0] mb-1.5 flex items-center gap-1">
                        <Globe size={12} /> Sources &amp; References
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {msg.sources.map((src, sIdx) => {
                          const safeUri = sanitizeExternalUrl(src.uri);
                          if (!safeUri) return null;
                          return (
                            <a
                              key={sIdx}
                              href={safeUri}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#f0f2f5] dark:bg-[#111b21] hover:bg-[#e2e6ea] dark:hover:bg-[#2a3942] text-[11.5px] text-[#027eb5] dark:text-[#53bdeb] max-w-[230px]"
                            >
                              <span className="truncate">{src.title || safeUri}</span>
                              <ExternalLink size={11} className="shrink-0" />
                            </a>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Footer row: timestamp + copy/regenerate */}
                  <div className="mt-1.5 flex items-center justify-between gap-3">
                    {!isUser ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleCopyMessage(msg.id, msg.text)}
                          className="inline-flex items-center gap-1 text-[11px] text-[#667781] dark:text-[#8696a0] hover:text-[#111b21] dark:hover:text-white cursor-pointer"
                          aria-label="Copy response"
                        >
                          {copiedId === msg.id ? (
                            <>
                              <Check size={12} className="text-[#00a884]" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy size={12} />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                        {isLastAssistant && !isStreaming && (
                          <button
                            type="button"
                            onClick={handleRegenerateLast}
                            className="inline-flex items-center gap-1 text-[11px] text-[#667781] dark:text-[#8696a0] hover:text-[#111b21] dark:hover:text-white cursor-pointer"
                            aria-label="Regenerate response"
                          >
                            <RefreshCw size={12} />
                            <span>Regenerate</span>
                          </button>
                        )}
                      </div>
                    ) : (
                      <span />
                    )}
                    <span className="text-[11px] text-[#667781] dark:text-[#8696a0] tabular-nums">
                      {msg.timestampLabel}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}

          {/* Active Streaming Bubble */}
          {isStreaming && (
            <div className="flex justify-start">
              <div className="relative max-w-[90%] sm:max-w-[78%] rounded-lg rounded-tl-none px-3.5 py-2.5 bg-white dark:bg-[#202c33] shadow-[0_1px_0.5px_rgba(11,20,26,0.13)]">
                <BubbleTailLeft />
                <div className="flex items-center justify-between gap-4 mb-1.5">
                  <div className="flex items-center gap-1.5">
                    <CortexAiIcon size={15} />
                    <span className="text-[11.5px] font-semibold text-[#008069] dark:text-[#00a884]">
                      Cortex AI
                    </span>
                    <span className="text-[11px] text-[#667781] dark:text-[#8696a0]">
                      ·{' '}
                      {streamPhase === 'searching'
                        ? 'Searching live web...'
                        : streamPhase === 'retrying'
                          ? retryStatusText || 'Retrying temporary rate limit...'
                          : streamPhase === 'thinking'
                            ? 'Reasoning...'
                            : 'Streaming'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleStopGenerating}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-300 text-[11px] font-medium cursor-pointer"
                  >
                    <Square size={10} fill="currentColor" />
                    Stop
                  </button>
                </div>

                {streamingText ? (
                  <MarkdownMessage content={streamingText} />
                ) : (
                  <div className="flex items-center gap-1.5 py-2">
                    <span className="w-2 h-2 rounded-full bg-[#00a884] animate-bounce [animation-delay:-0.3s]" />
                    <span className="w-2 h-2 rounded-full bg-[#00a884] animate-bounce [animation-delay:-0.15s]" />
                    <span className="w-2 h-2 rounded-full bg-[#00a884] animate-bounce" />
                  </div>
                )}

                {streamingSources.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-[#e9edef] dark:border-[#2a3942] flex flex-wrap gap-1.5">
                    {streamingSources.map((src, i) => {
                      const safeUri = sanitizeExternalUrl(src.uri);
                      if (!safeUri) return null;
                      return (
                        <a
                          key={i}
                          href={safeUri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#f0f2f5] dark:bg-[#111b21] text-[11px] text-[#027eb5] dark:text-[#53bdeb]"
                        >
                          <span className="truncate max-w-[180px]">{src.title}</span>
                          <ExternalLink size={10} />
                        </a>
                      );
                    })}
                  </div>
                )}

                {streamingQueries.length > 0 && (
                  <div className="mt-1 text-[11px] text-[#667781] dark:text-[#8696a0]">
                    Searched: {streamingQueries.join(' · ')}
                  </div>
                )}
              </div>
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Pending Attachments Strip */}
        {attachments.length > 0 && (
          <div className="px-4 py-2 bg-[#f0f2f5] dark:bg-[#202c33] border-t border-[#e9edef] dark:border-[#2a3942] flex items-center gap-2 overflow-x-auto">
            {attachments.map((att) => (
              <div
                key={att.id}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#2a3942] border border-[#d1d7db] dark:border-[#3b4a54] text-[12px] shrink-0"
              >
                {att.previewUrl ? (
                  <img
                    src={att.previewUrl}
                    alt={att.name}
                    className="w-7 h-7 rounded object-cover"
                  />
                ) : (
                  <FileText size={16} className="text-[#00a884]" />
                )}
                <span className="max-w-[130px] truncate text-[#111b21] dark:text-[#e9edef]">
                  {att.name}
                </span>
                <button
                  type="button"
                  onClick={() => setAttachments((prev) => prev.filter((p) => p.id !== att.id))}
                  aria-label={`Remove ${att.name}`}
                  className="text-[#667781] hover:text-red-600"
                >
                  <X size={14} />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Composer Bar */}
        <footer className="bg-[#f0f2f5] dark:bg-[#202c33] px-2.5 sm:px-4 py-2 border-t border-[#e9edef] dark:border-[#2a3942]">
          {/* Mode Toggles Strip */}
          <div className="flex items-center justify-between gap-2 pb-1.5 text-[12px]">
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  const next = !searchEnabled;
                  setSearchEnabled(next);
                  setImageMode(false);
                  if (!next && activeModelQuota?.kind === 'search_quota') {
                    setQuotaByModel((prev) => {
                      const updated = { ...prev };
                      delete updated[selectedModel];
                      return updated;
                    });
                    setErrorBanner(null);
                  }
                }}
                aria-pressed={searchEnabled && !imageMode}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-medium transition-colors cursor-pointer ${
                  searchEnabled && !imageMode
                    ? 'bg-[#00a884] text-white'
                    : 'bg-white dark:bg-[#2a3942] text-[#54656f] dark:text-[#aebac1] border border-[#d1d7db] dark:border-[#3b4a54]'
                }`}
              >
                <Globe size={13} />
                <span>Web Search</span>
              </button>

              <button
                type="button"
                onClick={() => setImageMode((v) => !v)}
                aria-pressed={imageMode}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-medium transition-colors cursor-pointer ${
                  imageMode
                    ? 'bg-[#2563eb] text-white'
                    : 'bg-white dark:bg-[#2a3942] text-[#54656f] dark:text-[#aebac1] border border-[#d1d7db] dark:border-[#3b4a54]'
                }`}
              >
                <ImageIcon size={13} />
                <span>Generate Image</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setVoiceLang((l) => (l === 'en-US' ? 'bn-BD' : 'en-US'))}
              className="px-2 py-0.5 rounded text-[11.5px] font-medium text-[#54656f] dark:text-[#aebac1] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              title="Toggle voice recognition language"
            >
              Voice: {voiceLang === 'en-US' ? 'EN' : 'বাংলা'}
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendPrompt(inputText);
            }}
            className="flex items-end gap-2"
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*,.pdf,.txt,.md,.csv,.json,.ts,.tsx,.js,.py"
              className="hidden"
              onChange={(e) => {
                void handleFilesSelected(e.target.files);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="p-2.5 rounded-full text-[#54656f] dark:text-[#aebac1] hover:bg-black/5 dark:hover:bg-white/10 shrink-0 cursor-pointer"
              aria-label="Attach image or PDF document"
              title="Attach image, screenshot, PDF, or code file"
            >
              <Paperclip size={21} />
            </button>

            <div className="flex-1 bg-white dark:bg-[#2a3942] rounded-3xl px-4 py-2 flex items-center gap-2 border border-transparent focus-within:border-[#00a884]/40">
              <textarea
                rows={1}
                value={inputText}
                disabled={isSelectedModelBlocked && !imageMode}
                onPaste={handlePaste}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void sendPrompt(inputText);
                  }
                }}
                placeholder={
                  isSelectedModelBlocked && !imageMode
                    ? `${getFreeModelLabel(selectedModel)} quota exhausted — switch model or wait for reset`
                    : imageMode
                      ? 'Describe an image to generate...'
                      : 'Ask Cortex AI in English or বাংলা...'
                }
                className="w-full resize-none bg-transparent text-[14.5px] text-[#111b21] dark:text-[#e9edef] placeholder:text-[#667781] dark:placeholder:text-[#8696a0] outline-none max-h-32 disabled:opacity-60"
              />
            </div>

            <button
              type="button"
              onClick={toggleVoiceInput}
              className={`p-2.5 rounded-full shrink-0 transition-colors cursor-pointer ${
                isListening
                  ? 'bg-red-500 text-white'
                  : 'text-[#54656f] dark:text-[#aebac1] hover:bg-black/5 dark:hover:bg-white/10'
              }`}
              aria-label={isListening ? 'Stop voice input' : 'Start voice input'}
              title="Voice input"
            >
              {isListening ? <MicOff size={20} /> : <Mic size={20} />}
            </button>

            {isStreaming ? (
              <button
                type="button"
                onClick={handleStopGenerating}
                className="w-10 h-10 rounded-full bg-red-600 text-white flex items-center justify-center shrink-0 hover:bg-red-700 cursor-pointer"
                aria-label="Stop generating"
              >
                <Square size={16} fill="currentColor" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={
                  (!inputText.trim() && attachments.length === 0) ||
                  (isSelectedModelBlocked && !imageMode)
                }
                className="w-10 h-10 rounded-full bg-[#00a884] text-white flex items-center justify-center shrink-0 hover:bg-[#008f6f] disabled:opacity-45 transition-colors cursor-pointer"
                aria-label="Send to Cortex AI"
              >
                <Send size={18} />
              </button>
            )}
          </form>
        </footer>
      </div>

      {/* Cortex AI Info Drawer */}
      {infoOpen && (
        <aside
          aria-label="Cortex AI profile info"
          className="absolute md:relative inset-y-0 right-0 z-30 w-[310px] max-w-[88vw] bg-[#f0f2f5] dark:bg-[#111b21] border-l border-[#e9edef] dark:border-[#2a3942] flex flex-col"
        >
          <div className="h-[59px] px-4 flex items-center gap-4 bg-[#f0f2f5] dark:bg-[#202c33] border-b border-[#e9edef] dark:border-[#2a3942]">
            <button
              type="button"
              onClick={() => setInfoOpen(false)}
              className="p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-[#54656f] dark:text-[#aebac1]"
              aria-label="Close Cortex AI info"
            >
              <X size={20} />
            </button>
            <span className="font-medium text-[16px] text-[#111b21] dark:text-[#e9edef]">
              Cortex AI Info
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            <div className="bg-white dark:bg-[#202c33] rounded-lg p-6 flex flex-col items-center text-center shadow-2xs">
              <div className="w-20 h-20 rounded-full bg-[#f0f2f5] dark:bg-[#111b21] flex items-center justify-center mb-3">
                <CortexAiIcon size={48} />
              </div>
              <h3 className="text-[19px] font-semibold text-[#111b21] dark:text-[#e9edef]">
                Cortex AI
              </h3>
              <p className="text-[13px] text-[#667781] dark:text-[#8696a0] mt-1">
                Verified Assistant · PulseChat
              </p>
            </div>

            <div className="bg-white dark:bg-[#202c33] rounded-lg p-4 space-y-2.5 text-[13.5px] text-[#3b4a54] dark:text-[#aebac1] shadow-2xs">
              <div className="text-[12px] font-semibold text-[#008069] dark:text-[#00a884] uppercase tracking-wide">
                Capabilities
              </div>
              <div className="flex items-start gap-2">
                <Sparkles size={15} className="text-[#00a884] mt-0.5 shrink-0" />
                <span>Bengali &amp; English reasoning, math, science, and programming</span>
              </div>
              <div className="flex items-start gap-2">
                <Globe size={15} className="text-[#00a884] mt-0.5 shrink-0" />
                <span>Live Google Search grounding with clickable citations</span>
              </div>
              <div className="flex items-start gap-2">
                <ImageIcon size={15} className="text-[#00a884] mt-0.5 shrink-0" />
                <span>Image &amp; PDF vision analysis + AI image generation</span>
              </div>
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}
