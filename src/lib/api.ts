import { auth } from './firebase';
import type { MusicTrack } from '../types';

export class ApiClientError extends Error {
  status: number;
  code: string;
  retryable: boolean;

  constructor(message: string, opts: { status?: number; code?: string; retryable?: boolean } = {}) {
    super(message);
    this.name = 'ApiClientError';
    this.status = opts.status ?? 0;
    this.code = opts.code ?? 'API_ERROR';
    this.retryable = opts.retryable ?? false;
  }
}

function getFriendlyStatusMessage(status: number, endpoint: string, serverMessage?: string): string {
  if (serverMessage && serverMessage.trim()) return serverMessage.trim();
  switch (status) {
    case 400:
      return 'Invalid request. Please check your input and try again.';
    case 401:
      return 'Your session has expired or you are not signed in. Please refresh or sign in again.';
    case 403:
      return 'You do not have permission to access this service.';
    case 404:
      return `The API endpoint (${endpoint}) was not found on the server.`;
    case 429:
      return 'Too many requests or API quota reached. Please wait a moment and retry.';
    case 500:
      return 'The server encountered an internal error. Please try again shortly.';
    case 502:
    case 503:
    case 504:
      return 'The AI backend is temporarily unavailable or experiencing high demand. Please retry in a few seconds.';
    default:
      return `Request failed with HTTP ${status}. Please try again.`;
  }
}

async function parseApiJson<T>(res: Response, endpoint: string): Promise<T> {
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  const rawText = await res.text();
  const trimmed = rawText.trim();

  const looksLikeHtml =
    contentType.includes('text/html') ||
    trimmed.toLowerCase().startsWith('<!doctype') ||
    trimmed.toLowerCase().startsWith('<html');

  if (looksLikeHtml) {
    throw new ApiClientError(
      `Server returned an HTML page instead of JSON (HTTP ${res.status}) for ${endpoint}. The backend service may be restarting, unreachable, or served as a static page without the API server.`,
      {
        status: res.status || 502,
        code: 'HTML_RESPONSE',
        retryable: res.status >= 500 || res.status === 0,
      }
    );
  }

  const isJsonContentType = contentType.includes('application/json') || contentType.includes('+json');
  let data: (T & { error?: string; code?: string; retryable?: boolean }) | null = null;

  if (trimmed.length > 0 && (isJsonContentType || trimmed.startsWith('{') || trimmed.startsWith('['))) {
    try {
      data = JSON.parse(trimmed) as T & { error?: string; code?: string; retryable?: boolean };
    } catch {
      throw new ApiClientError(
        `Received malformed JSON from ${endpoint} (HTTP ${res.status}). Please retry.`,
        {
          status: res.status || 502,
          code: 'INVALID_JSON',
          retryable: true,
        }
      );
    }
  } else if (!res.ok) {
    throw new ApiClientError(getFriendlyStatusMessage(res.status, endpoint), {
      status: res.status,
      code: `HTTP_${res.status}`,
      retryable: res.status === 429 || res.status >= 500,
    });
  } else {
    throw new ApiClientError(
      `Expected JSON from ${endpoint} but received "${contentType || 'unknown content type'}".`,
      {
        status: res.status || 502,
        code: 'UNEXPECTED_CONTENT_TYPE',
        retryable: true,
      }
    );
  }

  if (!res.ok) {
    const retryable =
      typeof data?.retryable === 'boolean'
        ? data.retryable
        : res.status === 429 || res.status >= 500;
    throw new ApiClientError(getFriendlyStatusMessage(res.status, endpoint, data?.error), {
      status: res.status,
      code: data?.code || `HTTP_${res.status}`,
      retryable,
    });
  }

  if (data === null) {
    throw new ApiClientError(`Empty JSON response received from ${endpoint}.`, {
      status: res.status || 502,
      code: 'EMPTY_RESPONSE',
      retryable: true,
    });
  }

  return data;
}

async function safeFetch(url: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiClientError('The request timed out. Please check your connection and try again.', {
        status: 504,
        code: 'TIMEOUT',
        retryable: true,
      });
    }
    throw new ApiClientError(
      'Unable to reach the NEXORA server. Check your internet connection and try again.',
      {
        status: 0,
        code: 'NETWORK_ERROR',
        retryable: true,
      }
    );
  }
}

async function getAuthHeader(forceRefresh = false): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new ApiClientError('You must be signed in to use this feature.', {
      status: 401,
      code: 'UNAUTHENTICATED',
      retryable: false,
    });
  }
  const token = await user.getIdToken(forceRefresh);
  return { Authorization: `Bearer ${token}` };
}

async function fetchWithAuthRetry(
  url: string,
  buildInit: (authHeaders: Record<string, string>) => RequestInit
): Promise<Response> {
  const headers = await getAuthHeader(false);
  let res = await safeFetch(url, buildInit(headers));
  if (res.status === 401 && auth.currentUser) {
    try {
      const freshHeaders = await getAuthHeader(true);
      res = await safeFetch(url, buildInit(freshHeaders));
    } catch {
      // Keep original 401 response for structured error reporting
    }
  }
  return res;
}

export async function uploadMediaFiles(files: File[]): Promise<
  Array<{ url: string; mimeType: string; size: number; originalName: string }>
> {
  const headers = await getAuthHeader();
  const form = new FormData();
  for (const file of files) {
    form.append('files', file);
  }
  const res = await safeFetch('/api/uploads', {
    method: 'POST',
    headers: { ...headers, Accept: 'application/json' },
    body: form,
  });
  const data = await parseApiJson<{
    files?: Array<{ url: string; mimeType: string; size: number; originalName: string }>;
  }>(res, '/api/uploads');
  return data.files || [];
}

export async function uploadMediaFilesWithProgress(
  files: File[],
  onProgress?: (pct: number) => void
): Promise<Array<{ url: string; mimeType: string; size: number; originalName: string }>> {
  const headers = await getAuthHeader();
  const form = new FormData();
  for (const file of files) {
    form.append('files', file);
  }

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/uploads');
    if (headers.Authorization) {
      xhr.setRequestHeader('Authorization', headers.Authorization);
    }
    xhr.setRequestHeader('Accept', 'application/json');
    xhr.timeout = 90_000;

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        onProgress?.(Math.min(99, Math.round((ev.loaded / ev.total) * 100)));
      }
    };

    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText || '{}') as {
          files?: Array<{ url: string; mimeType: string; size: number; originalName: string }>;
          error?: string;
        };
        if (xhr.status >= 200 && xhr.status < 300 && Array.isArray(parsed.files)) {
          onProgress?.(100);
          resolve(parsed.files);
        } else {
          reject(
            new ApiClientError(parsed.error || getFriendlyStatusMessage(xhr.status, '/api/uploads'), {
              status: xhr.status,
              code: `HTTP_${xhr.status}`,
              retryable: xhr.status >= 500,
            })
          );
        }
      } catch {
        reject(
          new ApiClientError('Upload returned an unexpected response.', {
            status: xhr.status || 502,
            code: 'UPLOAD_PARSE_ERROR',
            retryable: true,
          })
        );
      }
    };

    xhr.onerror = () => {
      reject(
        new ApiClientError('Network error while uploading media. Check your connection and retry.', {
          status: 0,
          code: 'NETWORK_ERROR',
          retryable: true,
        })
      );
    };

    xhr.ontimeout = () => {
      reject(
        new ApiClientError('Upload timed out. Please retry.', {
          status: 504,
          code: 'TIMEOUT',
          retryable: true,
        })
      );
    };

    xhr.send(form);
  });
}

export async function fetchWebRtcIceServers(): Promise<{
  iceServers: RTCIceServer[];
  turnConfigured: boolean;
}> {
  const headers = await getAuthHeader();
  const res = await safeFetch('/api/webrtc/ice-servers', {
    headers: { ...headers, Accept: 'application/json' },
    signal: AbortSignal.timeout(6000),
  });
  const data = await parseApiJson<{
    iceServers?: RTCIceServer[];
    turnConfigured?: boolean;
  }>(res, '/api/webrtc/ice-servers');
  return {
    iceServers: Array.isArray(data.iceServers) && data.iceServers.length > 0
      ? data.iceServers
      : [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
        ],
    turnConfigured: Boolean(data.turnConfigured),
  };
}

export async function notifyMessageRecipients(payload: {
  conversationId: string;
  recipientUids: string[];
  senderName: string;
  senderPhoto?: string;
  previewText: string;
  dedupeKey?: string;
  actionUrl?: string;
}): Promise<{
  ok: boolean;
  realtimeDeliveredUids: string[];
  fcmConfigured: boolean;
  fcmSentCount: number;
}> {
  const headers = await getAuthHeader();
  const res = await safeFetch('/api/messages/notify', {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(6000),
  });
  return parseApiJson(res, '/api/messages/notify');
}

export async function dispatchRichNotificationPush(payload: {
  recipientUid: string;
  category: string;
  kind: string;
  title: string;
  body?: string;
  actorName?: string;
  actorPhoto?: string;
  targetId?: string;
  dedupeKey?: string;
  actionUrl?: string;
  notificationId?: string;
}): Promise<{
  ok: boolean;
  wsDelivered: boolean;
  fcmConfigured: boolean;
  fcmSentCount: number;
}> {
  const headers = await getAuthHeader();
  const res = await safeFetch('/api/notifications/push', {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(5000),
  });
  return parseApiJson(res, '/api/notifications/push');
}

export async function inviteCallPeer(payload: {
  callId: string;
  calleeUid: string;
  mode: 'audio' | 'video';
  callerName: string;
  callerPhoto?: string;
  expiresAtMs?: number;
  fcmTokens?: string[];
}): Promise<{
  ok: boolean;
  callId: string;
  calleeOnline: boolean;
  wsDelivered: boolean;
  fcmConfigured: boolean;
  fcmSentCount: number;
  expiresAtMs: number;
}> {
  const headers = await getAuthHeader();
  const res = await safeFetch('/api/calls/invite', {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(6000),
  });
  return parseApiJson(res, '/api/calls/invite');
}

export async function searchMusicCatalogue(
  queryText: string,
  region = 'all'
): Promise<{ tracks: MusicTrack[]; source?: string }> {
  const headers = await getAuthHeader();
  const params = new URLSearchParams({ q: queryText, region });
  const endpoint = `/api/music/search?${params.toString()}`;
  const res = await safeFetch(endpoint, {
    headers: { ...headers, Accept: 'application/json' },
  });
  const data = await parseApiJson<{ tracks?: MusicTrack[]; source?: string }>(res, '/api/music/search');
  return { tracks: data.tracks || [], source: data.source };
}

export type AiProviderId = 'auto' | 'openai';

export type AiStage =
  | 'connecting'
  | 'thinking'
  | 'switching_provider'
  | 'generating'
  | 'completed';

export interface AiCitation {
  title: string;
  url: string;
  domain: string;
  publishedDate?: string;
}

export interface AiImagePayload {
  mimeType: string;
  data: string; // raw base64
}

export interface AiKnowledgeEntry {
  id: string;
  question: string;
  patterns: string[];
  answerMarkdown: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface UserUsageSnapshot {
  minuteUsed: number;
  minuteLimit: number;
  dailyUsed: number;
  dailyLimit: number;
  remainingToday: number;
}

export interface AiProviderQuota {
  provider: 'openai';
  configured: boolean;
  status: 'healthy' | 'rate_limited' | 'quota_exhausted' | 'auth_error' | 'unavailable' | 'unconfigured';
  coolingDown: boolean;
  cooldownRemainingSec: number;
  retryAfterAt: number | null;
  requestsTotal: number;
  requestsFailed: number;
  estimatedTokens: number;
  estimatedCostUsd: number;
}

export type AiAvailabilityStatus =
  | 'connected'
  | 'configuration_required'
  | 'temporarily_unavailable';

export interface AiProviderStatus {
  id: 'openai';
  label: string;
  role?: 'primary' | 'first_fallback' | 'second_fallback' | 'optional_adapter';
  configured: boolean;
  status?: 'connected' | 'not_tested' | 'unavailable' | 'unconfigured';
  availabilityStatus?: AiAvailabilityStatus;
  availabilityLabel?: 'Connected' | 'Configuration Required' | 'Temporarily Unavailable';
  model: string;
  fastModel?: string;
  capabilities?: {
    text: boolean;
    streaming: boolean;
    webSearch: boolean;
    multilingual: boolean;
    vision: boolean;
    audio: boolean;
  };
  verified: boolean;
  testedAt: number | null;
  lastSuccessAt?: number | null;
  lastLatencyMs: number | null;
  lastTtftMs?: number | null;
  avgLatencyMs?: number | null;
  lastError: string | null;
  lastErrorCode?: string | null;
  coolingDown: boolean;
  cooldownRemainingSec?: number;
  quota?: AiProviderQuota;
}

export interface AiStatusResponse {
  ok: boolean;
  configured: boolean;
  availabilityStatus?: AiAvailabilityStatus;
  availabilityLabel?: 'Connected' | 'Configuration Required' | 'Temporarily Unavailable';
  primaryProvider: string;
  primaryModel: string;
  fallbackOrder?: string[];
  avgLatencyMs: number | null;
  avgTtftMs: number | null;
  sampleCount: number;
  cacheSize?: number;
  cacheHits?: number;
  dailyEstimatedCostUsd?: number;
  costAlertUsd?: number;
  costHardLimitUsd?: number;
  costAlertTriggered?: boolean;
  userUsage?: UserUsageSnapshot | null;
  providers: AiProviderStatus[];
  endpoints: string[];
}

export async function fetchAiStatus(): Promise<AiStatusResponse> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (auth.currentUser) {
    try {
      const token = await auth.currentUser.getIdToken();
      headers.Authorization = `Bearer ${token}`;
    } catch {
      // Optional auth for per-user usage snapshot
    }
  }
  const res = await safeFetch('/api/ai/status', {
    headers,
    signal: AbortSignal.timeout(10000),
  });
  return parseApiJson(res, '/api/ai/status');
}

export async function testAiProviders(provider: AiProviderId | 'all' = 'all'): Promise<{
  ok: boolean;
  testedAt: number;
  results: Array<{
    id: string;
    label: string;
    configured: boolean;
    connected: boolean;
    latencyMs: number | null;
    model: string;
    error: string | null;
    errorCode?: string | null;
  }>;
  snapshot?: AiStatusResponse;
}> {
  const res = await fetchWithAuthRetry('/api/ai/test', (headers) => ({
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ provider }),
    signal: AbortSignal.timeout(30000),
  }));
  return parseApiJson(res, '/api/ai/test');
}

export async function fetchAiKnowledge(): Promise<{ ok: boolean; entries: AiKnowledgeEntry[] }> {
  const headers = await getAuthHeader();
  const res = await safeFetch('/api/ai/knowledge', {
    headers: { ...headers, Accept: 'application/json' },
    signal: AbortSignal.timeout(10000),
  });
  return parseApiJson(res, '/api/ai/knowledge');
}

export async function updateAiKnowledge(
  entries: AiKnowledgeEntry[]
): Promise<{ ok: boolean; entries: AiKnowledgeEntry[] }> {
  const headers = await getAuthHeader();
  const res = await safeFetch('/api/ai/knowledge', {
    method: 'PUT',
    headers: { ...headers, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ entries }),
    signal: AbortSignal.timeout(12000),
  });
  return parseApiJson(res, '/api/ai/knowledge');
}

export async function switchPrimaryAiProvider(
  provider: 'openai'
): Promise<{ ok: boolean; primaryProvider: string; configured: boolean; snapshot: AiStatusResponse }> {
  const headers = await getAuthHeader();
  const res = await safeFetch('/api/ai/provider', {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ provider }),
    signal: AbortSignal.timeout(10000),
  });
  return parseApiJson(res, '/api/ai/provider');
}

export async function callNexoraChatGpt(params: {
  mode: 'chat' | 'caption' | 'hashtags' | 'write' | 'translate' | 'moderate' | 'alt_text' | 'subtitles';
  prompt: string;
  language?: string;
  provider?: AiProviderId;
  webSearch?: 'auto' | 'on' | 'off';
  image?: AiImagePayload;
  history?: Array<{ role: 'user' | 'model'; text: string }>;
  signal?: AbortSignal;
}): Promise<{
  text: string;
  model: string;
  provider?: string;
  taskKind?: string;
  latencyMs?: number;
  citations?: AiCitation[];
  webSearchUsed?: boolean;
  webSearchVerified?: boolean;
  webSearchNote?: string;
  cached?: boolean;
  failoverChain?: string[];
  userUsage?: UserUsageSnapshot;
}> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 35000);
  const onExternalAbort = () => controller.abort();
  params.signal?.addEventListener('abort', onExternalAbort, { once: true });

  try {
    const res = await fetchWithAuthRetry('/api/ai/chatgpt', (headers) => ({
      method: 'POST',
      headers: {
        ...headers,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        mode: params.mode,
        prompt: params.prompt,
        language: params.language,
        provider: params.provider,
        webSearch: params.webSearch,
        image: params.image,
        history: params.history,
      }),
      signal: controller.signal,
    }));
    const data = await parseApiJson<{
      text?: string;
      model?: string;
      provider?: string;
      taskKind?: string;
      latencyMs?: number;
      citations?: AiCitation[];
      webSearchUsed?: boolean;
      webSearchVerified?: boolean;
      webSearchNote?: string;
      cached?: boolean;
      failoverChain?: string[];
      userUsage?: UserUsageSnapshot;
    }>(res, '/api/ai/chatgpt');
    if (typeof data.text !== 'string' || !data.text.trim()) {
      throw new ApiClientError('OpenAI ChatGPT returned an empty response. Please try again.', {
        status: 502,
        code: 'EMPTY_RESPONSE',
        retryable: true,
      });
    }
    return {
      text: data.text,
      model: data.model || 'gpt-4o-mini',
      provider: data.provider || 'openai',
      taskKind: data.taskKind,
      latencyMs: data.latencyMs,
      citations: data.citations || [],
      webSearchUsed: data.webSearchUsed,
      webSearchVerified: data.webSearchVerified,
      webSearchNote: data.webSearchNote,
      cached: data.cached,
      failoverChain: data.failoverChain,
      userUsage: data.userUsage,
    };
  } finally {
    window.clearTimeout(timeoutId);
    params.signal?.removeEventListener('abort', onExternalAbort);
  }
}

export async function streamNexoraAI(params: {
  mode: 'chat' | 'caption' | 'hashtags' | 'write' | 'translate' | 'moderate' | 'alt_text' | 'subtitles';
  prompt: string;
  language?: string;
  provider?: AiProviderId;
  webSearch?: 'auto' | 'on' | 'off';
  image?: AiImagePayload;
  history?: Array<{ role: 'user' | 'model'; text: string }>;
  signal?: AbortSignal;
  onStatus?: (stage: AiStage, detail?: string, meta?: { from?: string; to?: string }) => void;
  onMeta?: (meta: {
    provider: string;
    model: string;
    taskKind?: string;
    webSearchUsed?: boolean;
    cached?: boolean;
    failoverFrom?: string;
  }) => void;
  onCitations?: (citations: AiCitation[], verified: boolean, note?: string) => void;
  onToken: (delta: string, fullText: string) => void;
}): Promise<{
  text: string;
  provider: string;
  model: string;
  taskKind?: string;
  ttftMs: number;
  latencyMs: number;
  citations: AiCitation[];
  webSearchUsed: boolean;
  webSearchVerified: boolean;
  webSearchNote?: string;
  cached?: boolean;
  failoverChain: string[];
  estimatedCostUsd?: number;
  userUsage?: UserUsageSnapshot;
  aborted?: boolean;
}> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 50000);
  let userAborted = false;
  const onExternalAbort = () => {
    userAborted = true;
    controller.abort();
  };
  params.signal?.addEventListener('abort', onExternalAbort, { once: true });

  const startedAt = Date.now();
  let firstTokenAt: number | null = null;
  let fullText = '';
  let resolvedProvider = 'openai';
  let resolvedModel = 'gpt-4o-mini';
  let resolvedTaskKind: string | undefined;
  let resolvedCitations: AiCitation[] = [];
  let webSearchUsed = false;
  let webSearchVerified = false;
  let webSearchNote: string | undefined;
  let cached = false;
  let failoverChain: string[] = [];
  let estimatedCostUsd: number | undefined;
  let userUsage: UserUsageSnapshot | undefined;

  try {
    const headers = await getAuthHeader(false);
    const makeStreamRequest = (authHdr: Record<string, string>) =>
      fetch('/api/ai/stream', {
        method: 'POST',
        headers: {
          ...authHdr,
          'Content-Type': 'application/json',
          Accept: 'text/event-stream, application/json',
        },
        body: JSON.stringify({
          mode: params.mode,
          prompt: params.prompt,
          language: params.language || 'auto',
          provider: params.provider || 'auto',
          webSearch: params.webSearch || 'auto',
          image: params.image,
          history: params.history,
        }),
        signal: controller.signal,
      });

    let res = await makeStreamRequest(headers);
    if (res.status === 401 && auth.currentUser) {
      try {
        const freshHeaders = await getAuthHeader(true);
        res = await makeStreamRequest(freshHeaders);
      } catch {
        // Keep 401 response
      }
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!res.ok || !contentType.includes('text/event-stream')) {
      await parseApiJson(res, '/api/ai/stream');
      throw new ApiClientError('Streaming endpoint did not return an event stream.', {
        status: res.status || 502,
        code: 'STREAM_UNSUPPORTED',
        retryable: true,
      });
    }

    if (!res.body) {
      throw new ApiClientError('Readable stream unavailable in this browser.', {
        status: 502,
        code: 'NO_BODY',
        retryable: true,
      });
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let doneMeta: { ttftMs?: number; latencyMs?: number } = {};

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const chunks = buffer.split('\n\n');
      buffer = chunks.pop() || '';
      for (const rawChunk of chunks) {
        const line = rawChunk
          .split('\n')
          .find((l) => l.startsWith('data:'));
        if (!line) continue;
        const jsonStr = line.slice(5).trim();
        if (!jsonStr) continue;
        let evt: {
          type?: string;
          stage?: AiStage;
          detail?: string;
          from?: string;
          to?: string;
          provider?: string;
          model?: string;
          taskKind?: string;
          webSearchUsed?: boolean;
          webSearchVerified?: boolean;
          webSearchNote?: string;
          verified?: boolean;
          note?: string;
          citations?: AiCitation[];
          cached?: boolean;
          failoverFrom?: string;
          failoverChain?: string[];
          estimatedCostUsd?: number;
          userUsage?: UserUsageSnapshot;
          text?: string;
          ttftMs?: number;
          latencyMs?: number;
          error?: string;
          code?: string;
          status?: number;
          retryable?: boolean;
        };
        try {
          evt = JSON.parse(jsonStr);
        } catch {
          continue;
        }
        if (evt.type === 'status' && evt.stage) {
          params.onStatus?.(evt.stage, evt.detail, { from: evt.from, to: evt.to });
        } else if (evt.type === 'meta') {
          resolvedProvider = evt.provider || resolvedProvider;
          resolvedModel = evt.model || resolvedModel;
          resolvedTaskKind = evt.taskKind || resolvedTaskKind;
          if (typeof evt.webSearchUsed === 'boolean') webSearchUsed = evt.webSearchUsed;
          if (typeof evt.cached === 'boolean') cached = evt.cached;
          params.onMeta?.({
            provider: resolvedProvider,
            model: resolvedModel,
            taskKind: resolvedTaskKind,
            webSearchUsed,
            cached,
            failoverFrom: evt.failoverFrom,
          });
        } else if (evt.type === 'token' && evt.text) {
          if (firstTokenAt === null) firstTokenAt = Date.now();
          fullText += evt.text;
          params.onToken(evt.text, fullText);
        } else if (evt.type === 'citations') {
          resolvedCitations = Array.isArray(evt.citations) ? evt.citations : [];
          webSearchVerified = evt.verified === true;
          webSearchNote = evt.note;
          params.onCitations?.(resolvedCitations, webSearchVerified, webSearchNote);
        } else if (evt.type === 'done') {
          resolvedProvider = evt.provider || resolvedProvider;
          resolvedModel = evt.model || resolvedModel;
          resolvedTaskKind = evt.taskKind || resolvedTaskKind;
          if (Array.isArray(evt.citations)) resolvedCitations = evt.citations;
          if (typeof evt.webSearchUsed === 'boolean') webSearchUsed = evt.webSearchUsed;
          if (typeof evt.webSearchVerified === 'boolean') webSearchVerified = evt.webSearchVerified;
          if (evt.webSearchNote) webSearchNote = evt.webSearchNote;
          if (typeof evt.cached === 'boolean') cached = evt.cached;
          if (Array.isArray(evt.failoverChain)) failoverChain = evt.failoverChain;
          if (typeof evt.estimatedCostUsd === 'number') estimatedCostUsd = evt.estimatedCostUsd;
          if (evt.userUsage) userUsage = evt.userUsage;
          doneMeta = { ttftMs: evt.ttftMs, latencyMs: evt.latencyMs };
        } else if (evt.type === 'aborted') {
          return {
            text: fullText,
            provider: resolvedProvider,
            model: resolvedModel,
            taskKind: resolvedTaskKind,
            ttftMs: firstTokenAt ? firstTokenAt - startedAt : Date.now() - startedAt,
            latencyMs: Date.now() - startedAt,
            citations: resolvedCitations,
            webSearchUsed,
            webSearchVerified,
            webSearchNote,
            cached,
            failoverChain,
            estimatedCostUsd,
            userUsage,
            aborted: true,
          };
        } else if (evt.type === 'error') {
          throw new ApiClientError(evt.error || 'AI streaming failed.', {
            status: evt.status || 500,
            code: evt.code || 'STREAM_ERROR',
            retryable: evt.retryable ?? true,
          });
        }
      }
    }

    if (!fullText.trim()) {
      throw new ApiClientError('OpenAI ChatGPT returned an empty response. Please retry.', {
        status: 502,
        code: 'EMPTY_RESPONSE',
        retryable: true,
      });
    }

    return {
      text: fullText.trim(),
      provider: resolvedProvider,
      model: resolvedModel,
      taskKind: resolvedTaskKind,
      ttftMs: doneMeta.ttftMs ?? (firstTokenAt ? firstTokenAt - startedAt : Date.now() - startedAt),
      latencyMs: doneMeta.latencyMs ?? Date.now() - startedAt,
      citations: resolvedCitations,
      webSearchUsed,
      webSearchVerified,
      webSearchNote,
      cached,
      failoverChain,
      estimatedCostUsd,
      userUsage,
    };
  } catch (err) {
    if (userAborted || (err instanceof DOMException && err.name === 'AbortError' && userAborted)) {
      return {
        text: fullText,
        provider: resolvedProvider,
        model: resolvedModel,
        taskKind: resolvedTaskKind,
        ttftMs: firstTokenAt ? firstTokenAt - startedAt : Date.now() - startedAt,
        latencyMs: Date.now() - startedAt,
        citations: resolvedCitations,
        webSearchUsed,
        webSearchVerified,
        webSearchNote,
        cached,
        failoverChain,
        estimatedCostUsd,
        userUsage,
        aborted: true,
      };
    }
    if (err instanceof ApiClientError) throw err;
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiClientError('The ChatGPT request timed out. Please retry.', {
        status: 504,
        code: 'TIMEOUT',
        retryable: true,
      });
    }
    throw new ApiClientError(
      err instanceof Error ? err.message : 'Unable to reach OpenAI ChatGPT.',
      { status: 0, code: 'NETWORK_ERROR', retryable: true }
    );
  } finally {
    window.clearTimeout(timeoutId);
    params.signal?.removeEventListener('abort', onExternalAbort);
  }
}

export async function fetchServerHealth(): Promise<{
  ok: boolean;
  onlineUsersCount: number;
  uptimeSeconds: number;
  uploadedFiles: number;
  uploadBytes: number;
  timestamp: number;
}> {
  const res = await safeFetch('/api/health', {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(8000),
  });
  return parseApiJson(res, '/api/health');
}

export interface SportsTeamSide {
  name: string;
  abbr: string;
  logo: string;
  score: number | null;
  scoreText: string;
  winner: boolean;
  record: string;
}

export interface SportsMatch {
  id: string;
  name: string;
  shortName: string;
  date: string;
  status: 'pre' | 'in' | 'post';
  statusDetail: string;
  clock: string;
  venue: string;
  home: SportsTeamSide;
  away: SportsTeamSide;
  events: Array<{ clock: string; type: string; player: string; scoringPlay: boolean }>;
}

export interface SportsScoreboardResponse {
  ok: boolean;
  sport: string;
  league: string;
  leagueName: string;
  source: string;
  fetchedAt: number;
  unavailable?: boolean;
  notice?: string;
  matches: SportsMatch[];
}

export interface SportsNewsArticle {
  headline: string;
  description: string;
  published: string;
  link: string;
  image: string;
  byline: string;
}

export interface SportsStandingRow {
  rank: number;
  team: string;
  abbr: string;
  logo: string;
  played: string;
  wins: string;
  draws: string;
  losses: string;
  diff: string;
  points: string;
}

export async function fetchSportsScoreboard(
  sport: string,
  league?: string
): Promise<SportsScoreboardResponse> {
  const headers = await getAuthHeader();
  const params = new URLSearchParams({ sport });
  if (league) params.set('league', league);
  const res = await safeFetch(`/api/sports/scoreboard?${params.toString()}`, {
    headers: { ...headers, Accept: 'application/json' },
    signal: AbortSignal.timeout(12000),
  });
  return parseApiJson(res, '/api/sports/scoreboard');
}

export async function fetchSportsNews(sport: string): Promise<{
  ok: boolean;
  sport: string;
  leagueName?: string;
  source: string;
  fetchedAt: number;
  articles: SportsNewsArticle[];
  notice?: string;
}> {
  const headers = await getAuthHeader();
  const params = new URLSearchParams({ sport });
  const res = await safeFetch(`/api/sports/news?${params.toString()}`, {
    headers: { ...headers, Accept: 'application/json' },
    signal: AbortSignal.timeout(12000),
  });
  return parseApiJson(res, '/api/sports/news');
}

export async function fetchSportsStandings(league: string): Promise<{
  ok: boolean;
  league: string;
  leagueName: string;
  source: string;
  fetchedAt: number;
  rows: SportsStandingRow[];
  notice?: string;
}> {
  const headers = await getAuthHeader();
  const params = new URLSearchParams({ league });
  const res = await safeFetch(`/api/sports/standings?${params.toString()}`, {
    headers: { ...headers, Accept: 'application/json' },
    signal: AbortSignal.timeout(12000),
  });
  return parseApiJson(res, '/api/sports/standings');
}

export async function verifySportsPrediction(payload: {
  league: string;
  matchId: string;
  predictedWinner: 'home' | 'away' | 'draw';
  predictedHomeScore?: number;
  predictedAwayScore?: number;
  predictedFirstGoalTeam?: 'home' | 'away' | 'none';
}): Promise<{
  ok: boolean;
  verified: boolean;
  actualHomeScore: number;
  actualAwayScore: number;
  pointsAwarded: number;
  breakdown: string;
  verifiedAt: number;
}> {
  const headers = await getAuthHeader();
  const res = await safeFetch('/api/sports/verify-prediction', {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15000),
  });
  return parseApiJson(res, '/api/sports/verify-prediction');
}

export async function transcribeAudioWithOpenAi(payload: {
  mimeType?: string;
  data?: string;
  uploadUrl?: string;
  language?: string;
  prompt?: string;
}): Promise<{
  ok: boolean;
  text: string;
  model: string;
  latencyMs: number;
}> {
  const res = await fetchWithAuthRetry('/api/ai/transcribe', (headers) => ({
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(45000),
  }));
  return parseApiJson(res, '/api/ai/transcribe');
}

export async function fetchSecurityDeviceInfo(): Promise<{
  ok: boolean;
  browser: string;
  os: string;
  deviceType: 'Mobile' | 'Tablet' | 'Desktop';
  label: string;
  networkMask: string;
  checkedAtMs: number;
}> {
  const res = await fetchWithAuthRetry('/api/security/device-info', (headers) => ({
    headers: { ...headers, Accept: 'application/json' },
    signal: AbortSignal.timeout(8000),
  }));
  return parseApiJson(res, '/api/security/device-info');
}

export async function generateTwoFactorSetup(accountName?: string): Promise<{
  ok: boolean;
  secret: string;
  otpAuthUri: string;
  issuer: string;
  accountName: string;
  recoveryCodes: string[];
  recoveryHashes: string[];
}> {
  const res = await fetchWithAuthRetry('/api/security/2fa/generate', (headers) => ({
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ accountName }),
    signal: AbortSignal.timeout(10000),
  }));
  return parseApiJson(res, '/api/security/2fa/generate');
}

export async function verifyTwoFactorCode(payload: {
  secret: string;
  code: string;
  recoveryHashes?: string[];
}): Promise<{
  ok: boolean;
  verified: boolean;
  method: 'totp' | 'recovery';
  matchedHashIndex: number;
}> {
  const res = await fetchWithAuthRetry('/api/security/2fa/verify', (headers) => ({
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10000),
  }));
  return parseApiJson(res, '/api/security/2fa/verify');
}

