import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Clock,
  DollarSign,
  Globe,
  HelpCircle,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Server,
  ShieldCheck,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  type AiKnowledgeEntry,
  type AiProviderStatus,
  type AiStatusResponse,
  fetchAiKnowledge,
  switchPrimaryAiProvider,
  testAiProviders,
  updateAiKnowledge,
} from '../../lib/api';

interface AiStatusPanelProps {
  status: AiStatusResponse | null;
  loading: boolean;
  isAdmin: boolean;
  onRefresh: () => Promise<void>;
  onStatusUpdate: (next: AiStatusResponse) => void;
  onClose: () => void;
}

const ROLE_LABELS: Record<string, string> = {
  primary: 'Primary',
  first_fallback: '1st Fallback',
  second_fallback: '2nd Fallback',
  optional_adapter: 'Optional Adapter',
};

function formatTime(ts: number | null | undefined): string {
  if (!ts) return 'Never';
  try {
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  } catch {
    return 'Unknown';
  }
}

function StatusBadge({ p }: { p: AiProviderStatus }) {
  const availability =
    p.availabilityStatus ||
    (!p.configured || p.lastErrorCode === 'API_KEY_INVALID' || p.lastErrorCode === 'PERMISSION_DENIED'
      ? 'configuration_required'
      : p.status === 'connected' || (p.verified && !p.coolingDown)
        ? 'connected'
        : 'temporarily_unavailable');

  if (availability === 'connected') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 whitespace-nowrap">
        <CheckCircle2 className="w-3 h-3" />
        Connected
      </span>
    );
  }
  if (availability === 'configuration_required') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30 whitespace-nowrap">
        <AlertTriangle className="w-3 h-3" />
        Configuration Required
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-red-500/15 text-red-700 dark:text-red-300 border border-red-500/30 whitespace-nowrap">
      <XCircle className="w-3 h-3" />
      Temporarily Unavailable
    </span>
  );
}

export function AiStatusPanel({
  status,
  loading,
  isAdmin,
  onRefresh,
  onStatusUpdate,
  onClose,
}: AiStatusPanelProps) {
  const [testingTarget, setTestingTarget] = useState<string | null>(null);
  const [switchingProvider, setSwitchingProvider] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'warn' | 'err'; text: string } | null>(null);

  // Admin Knowledge Base state
  const [activeTab, setActiveTab] = useState<'providers' | 'kb'>('providers');
  const [kbEntries, setKbEntries] = useState<AiKnowledgeEntry[]>([]);
  const [kbLoading, setKbLoading] = useState(false);
  const [kbSaving, setKbSaving] = useState(false);

  useEffect(() => {
    if (activeTab !== 'kb') return;
    let cancelled = false;
    setKbLoading(true);
    fetchAiKnowledge()
      .then((res) => {
        if (!cancelled) setKbEntries(res.entries || []);
      })
      .catch((err) => {
        if (!cancelled) {
          setNotice({ kind: 'err', text: err instanceof Error ? err.message : 'Could not load knowledge base.' });
        }
      })
      .finally(() => {
        if (!cancelled) setKbLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab]);

  const handleTest = async (target: 'all' | 'openai') => {
    setTestingTarget(target);
    setNotice(null);
    try {
      const res = await testAiProviders(target);
      if (res.snapshot) {
        onStatusUpdate(res.snapshot);
      } else {
        await onRefresh();
      }
      const okCount = res.results.filter((r) => r.connected).length;
      const cfgCount = res.results.filter((r) => r.configured).length;
      setNotice({
        kind: okCount > 0 ? 'ok' : cfgCount === 0 ? 'warn' : 'err',
        text:
          target === 'all'
            ? cfgCount === 0
              ? 'OpenAI ChatGPT key is not configured on the server yet.'
              : `Live test finished: ${okCount}/${cfgCount} configured provider(s) connected.`
            : res.results[0]?.connected
              ? `${res.results[0].label} connected (${res.results[0].latencyMs ?? 0}ms, ${res.results[0].model}).`
              : `${res.results[0]?.label || target}: ${res.results[0]?.error || 'Unavailable'}`,
      });
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Live provider test failed.',
      });
    } finally {
      setTestingTarget(null);
    }
  };

  const handleSetPrimary = async (id: 'openai') => {
    if (!isAdmin) return;
    setSwitchingProvider(id);
    setNotice(null);
    try {
      const res = await switchPrimaryAiProvider(id);
      if (res.snapshot) onStatusUpdate(res.snapshot);
      setNotice({
        kind: res.configured ? 'ok' : 'warn',
        text: res.configured
          ? `Active primary provider switched to ${id.toUpperCase()}.`
          : `Primary set to ${id.toUpperCase()}, but its server API key is not configured yet (requests will fall back).`,
      });
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : 'Unable to switch primary provider.' });
    } finally {
      setSwitchingProvider(null);
    }
  };

  const handleSaveKb = async () => {
    if (!isAdmin) return;
    setKbSaving(true);
    setNotice(null);
    try {
      const res = await updateAiKnowledge(kbEntries);
      setKbEntries(res.entries || []);
      setNotice({ kind: 'ok', text: 'Official NEXORA Knowledge Base saved to server.' });
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : 'Failed to save knowledge base.' });
    } finally {
      setKbSaving(false);
    }
  };

  const addKbEntry = () => {
    setKbEntries((prev) => [
      ...prev,
      {
        id: `kb_${Date.now()}`,
        question: 'New official NEXORA question?',
        patterns: ['new official nexora question'],
        answerMarkdown: 'Approved factual answer here.',
      },
    ]);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-gray-200 dark:border-gray-800 bg-gradient-to-r from-purple-600/10 via-pink-500/10 to-orange-500/10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl nexora-gradient text-white flex items-center justify-center shadow-sm">
              <Server className="w-4.5 h-4.5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-gray-900 dark:text-white">
                OpenAI ChatGPT API Status &amp; Controls
              </h2>
              <p className="text-[11px] text-gray-500 dark:text-gray-400">
                Real live checks only — statuses are never fabricated.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-500 cursor-pointer"
            aria-label="Close status panel"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        {/* Sub-tabs */}
        <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-2.5 border-b border-gray-100 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-950/40">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab('providers')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                activeTab === 'providers'
                  ? 'bg-purple-600 text-white'
                  : 'text-gray-600 dark:text-gray-300 hover:bg-gray-200/70 dark:hover:bg-gray-800'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              Providers & Cost
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('kb')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                activeTab === 'kb'
                  ? 'bg-purple-600 text-white'
                  : 'text-gray-600 dark:text-gray-300 hover:bg-gray-200/70 dark:hover:bg-gray-800'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              Official Knowledge Base
              {isAdmin && <ShieldCheck className="w-3 h-3 opacity-80" />}
            </button>
          </div>

          {activeTab === 'providers' && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onRefresh()}
                disabled={loading}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-700 dark:text-gray-200 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                Refresh
              </button>
              <button
                type="button"
                onClick={() => handleTest('all')}
                disabled={testingTarget !== null}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-gradient-to-r from-purple-600 via-pink-500 to-orange-500 text-white hover:opacity-95 disabled:opacity-60 cursor-pointer"
              >
                {testingTarget === 'all' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Activity className="w-3.5 h-3.5" />
                )}
                Test All Live
              </button>
            </div>
          )}
        </div>

        {/* Notice banner */}
        {notice && (
          <div
            className={`mx-4 sm:mx-5 mt-3 px-3 py-2 rounded-xl text-xs font-medium border ${
              notice.kind === 'ok'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800'
                : notice.kind === 'warn'
                  ? 'bg-amber-50/80 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 border-amber-200/80 dark:border-amber-800/60'
                  : 'bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-200 border-red-200 dark:border-red-800'
            }`}
          >
            {notice.text}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {activeTab === 'providers' ? (
            <>
              {/* Cost Alert */}
              {status?.costAlertTriggered && (
                <div className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 text-xs">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold">Daily estimated cost alert reached:</span> $
                    {(status.dailyEstimatedCostUsd ?? 0).toFixed(4)} / $
                    {(status.costAlertUsd ?? 1).toFixed(2)} alert threshold (hard cap $
                    {(status.costHardLimitUsd ?? 5).toFixed(2)}).
                  </div>
                </div>
              )}

              {/* Metrics Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-950/40">
                  <div className="text-[11px] text-gray-500 flex items-center gap-1">
                    <Clock className="w-3 h-3" /> Avg TTFT
                  </div>
                  <div className="text-base font-bold text-gray-900 dark:text-white mt-0.5">
                    {status?.avgTtftMs != null ? `${status.avgTtftMs} ms` : '—'}
                  </div>
                </div>
                <div className="p-3 rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-950/40">
                  <div className="text-[11px] text-gray-500 flex items-center gap-1">
                    <Activity className="w-3 h-3" /> Avg Total
                  </div>
                  <div className="text-base font-bold text-gray-900 dark:text-white mt-0.5">
                    {status?.avgLatencyMs != null ? `${status.avgLatencyMs} ms` : '—'}
                  </div>
                </div>
                <div className="p-3 rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-950/40">
                  <div className="text-[11px] text-gray-500 flex items-center gap-1">
                    <DollarSign className="w-3 h-3" /> Est. Daily Cost
                  </div>
                  <div className="text-base font-bold text-gray-900 dark:text-white mt-0.5">
                    ${(status?.dailyEstimatedCostUsd ?? 0).toFixed(4)}
                  </div>
                </div>
                <div className="p-3 rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-950/40">
                  <div className="text-[11px] text-gray-500">Cache Hits / Size</div>
                  <div className="text-base font-bold text-gray-900 dark:text-white mt-0.5">
                    {status?.cacheHits ?? 0} / {status?.cacheSize ?? 0}
                  </div>
                </div>
              </div>

              {/* Direct OpenAI ChatGPT Model Order */}
              <div className="text-xs text-gray-600 dark:text-gray-300 flex flex-wrap items-center gap-1.5">
                <span className="font-semibold text-gray-800 dark:text-gray-100">Provider:</span>
                <span className="font-semibold px-2 py-0.5 rounded bg-purple-100 dark:bg-purple-900/40 text-purple-800 dark:text-purple-200">
                  OpenAI ChatGPT
                </span>
                {status?.fallbackOrder && status.fallbackOrder.length > 0 && (
                  <>
                    <span className="text-gray-400">•</span>
                    <span className="font-semibold text-gray-800 dark:text-gray-100">Model Chain:</span>
                    <span className="font-mono text-[11px]">
                      {status.fallbackOrder.join(' → ')}
                    </span>
                  </>
                )}
              </div>

              {/* Provider Cards */}
              <div className="space-y-3">
                {(status?.providers || []).map((p) => (
                  <div
                    key={p.id}
                    className="p-3.5 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-950/50 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm text-gray-900 dark:text-white">{p.label}</span>
                        {p.role && (
                          <span className="text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300">
                            {ROLE_LABELS[p.role] || p.role}
                          </span>
                        )}
                        <StatusBadge p={p} />
                        {p.capabilities?.webSearch && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-medium px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-700 dark:text-blue-300">
                            <Globe className="w-2.5 h-2.5" /> Web Grounding
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {isAdmin && status?.primaryProvider !== p.id && (
                          <button
                            type="button"
                            onClick={() => handleSetPrimary(p.id)}
                            disabled={switchingProvider !== null}
                            className="px-2.5 py-1 rounded-lg text-[11px] font-medium border border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-900/30 disabled:opacity-50 cursor-pointer"
                          >
                            {switchingProvider === p.id ? 'Setting…' : 'Set Primary'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleTest(p.id)}
                          disabled={testingTarget !== null}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-800 dark:text-gray-100 disabled:opacity-50 cursor-pointer"
                        >
                          {testingTarget === p.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <RefreshCw className="w-3 h-3" />
                          )}
                          Test
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-gray-600 dark:text-gray-400">
                      <div>
                        <span className="text-gray-400 block">Models (fast / capable)</span>
                        <span className="font-mono text-gray-800 dark:text-gray-200 break-all">
                          {p.fastModel && p.fastModel !== p.model ? `${p.fastModel} / ${p.model}` : p.model}
                        </span>
                      </div>
                      <div>
                        <span className="text-gray-400 block">Last Latency / TTFT</span>
                        <span className="font-mono text-gray-800 dark:text-gray-200">
                          {p.lastLatencyMs != null ? `${p.lastLatencyMs}ms` : '—'}
                          {p.lastTtftMs != null ? ` / ${p.lastTtftMs}ms` : ''}
                        </span>
                      </div>
                      <div>
                        <span className="text-gray-400 block">Last Success</span>
                        <span className="text-gray-800 dark:text-gray-200">{formatTime(p.lastSuccessAt)}</span>
                      </div>
                      <div>
                        <span className="text-gray-400 block">Requests / Est. Cost</span>
                        <span className="font-mono text-gray-800 dark:text-gray-200">
                          {p.quota ? `${p.quota.requestsTotal} (${p.quota.requestsFailed} err) · $${p.quota.estimatedCostUsd.toFixed(4)}` : '—'}
                        </span>
                      </div>
                    </div>

                    {p.coolingDown && (
                      <div className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 px-2.5 py-1 rounded-lg">
                        Rate-limit cooldown active — {p.cooldownRemainingSec ?? 0}s remaining before retry.
                      </div>
                    )}

                    {p.lastError && (
                      <div
                        className={`text-[11px] px-2.5 py-1.5 rounded-lg break-words ${
                          p.lastErrorCode === 'OPENAI_API_KEY_MISSING' || p.availabilityStatus === 'configuration_required'
                            ? 'text-amber-900 dark:text-amber-200 bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/50'
                            : 'text-red-700 dark:text-red-300 bg-red-50/70 dark:bg-red-950/30'
                        }`}
                      >
                        <span className="font-semibold">
                          {p.lastErrorCode === 'OPENAI_API_KEY_MISSING' ? 'Setup note' : p.lastErrorCode || 'INFO'}:
                        </span>{' '}
                        {p.lastError}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Per-user usage note */}
              {status?.userUsage && (
                <div className="p-3 rounded-xl border border-purple-200/70 dark:border-purple-800/50 bg-purple-50/50 dark:bg-purple-950/20 text-xs text-gray-700 dark:text-gray-200">
                  <span className="font-semibold">Your current AI quota:</span>{' '}
                  {status.userUsage.dailyUsed} / {status.userUsage.dailyLimit} requests used today (
                  {status.userUsage.remainingToday} remaining) · {status.userUsage.minuteUsed} /{' '}
                  {status.userUsage.minuteLimit} this minute. Quotas protect reliability and API cost limits.
                </div>
              )}

              <p className="text-[11px] text-gray-500 dark:text-gray-400">
                NEXORA connects directly to the official OpenAI ChatGPT API using your server-side{' '}
                <code className="font-mono">OPENAI_API_KEY</code> environment variable (never exposed to browser code). Usage is subject to OpenAI API rate limits and project quota.
              </p>
            </>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-gray-600 dark:text-gray-300">
                  Approved factual NEXORA answers served instantly without requiring an external API call.
                  {!isAdmin && ' (Read-only — only administrators can edit.)'}
                </p>
                {isAdmin && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={addKbEntry}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Entry
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveKb}
                      disabled={kbSaving}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-purple-600 text-white hover:bg-purple-700 disabled:opacity-60 cursor-pointer"
                    >
                      {kbSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                      Save Changes
                    </button>
                  </div>
                )}
              </div>

              {kbLoading ? (
                <div className="py-10 flex items-center justify-center text-gray-400 text-xs gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" /> Loading knowledge base…
                </div>
              ) : (
                kbEntries.map((entry, idx) => (
                  <div
                    key={entry.id || idx}
                    className="p-3.5 rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50/60 dark:bg-gray-950/40 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[11px] font-semibold uppercase text-gray-500">
                        Official Question #{idx + 1}
                      </label>
                      {isAdmin && kbEntries.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setKbEntries((prev) => prev.filter((_, i) => i !== idx))}
                          className="p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 rounded cursor-pointer"
                          title="Delete entry"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      value={entry.question}
                      disabled={!isAdmin}
                      onChange={(e) =>
                        setKbEntries((prev) =>
                          prev.map((it, i) => (i === idx ? { ...it, question: e.target.value } : it))
                        )
                      }
                      className="w-full px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs sm:text-sm text-gray-900 dark:text-white disabled:opacity-75"
                    />
                    <label className="text-[11px] font-semibold uppercase text-gray-500 block">
                      Trigger Patterns (comma-separated)
                    </label>
                    <input
                      type="text"
                      value={(entry.patterns || []).join(', ')}
                      disabled={!isAdmin}
                      onChange={(e) =>
                        setKbEntries((prev) =>
                          prev.map((it, i) =>
                            i === idx
                              ? {
                                  ...it,
                                  patterns: e.target.value
                                    .split(',')
                                    .map((p) => p.trim().toLowerCase())
                                    .filter(Boolean),
                                }
                              : it
                          )
                        )
                      }
                      className="w-full px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs font-mono text-gray-700 dark:text-gray-200 disabled:opacity-75"
                    />
                    <label className="text-[11px] font-semibold uppercase text-gray-500 block">
                      Approved Markdown Answer
                    </label>
                    <textarea
                      rows={6}
                      value={entry.answerMarkdown}
                      disabled={!isAdmin}
                      onChange={(e) =>
                        setKbEntries((prev) =>
                          prev.map((it, i) => (i === idx ? { ...it, answerMarkdown: e.target.value } : it))
                        )
                      }
                      className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs font-mono text-gray-800 dark:text-gray-100 disabled:opacity-75"
                    />
                    {entry.updatedAt && (
                      <div className="text-[10px] text-gray-400">
                        Updated {new Date(entry.updatedAt).toLocaleString()} by {entry.updatedBy || 'system'}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
