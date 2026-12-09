import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI, ThinkingLevel, type Part } from '@google/genai';

export type AiProviderId = 'gemini';

export type AiTaskKind =
  | 'founder_kb'
  | 'simple'
  | 'complex'
  | 'coding'
  | 'math'
  | 'translation'
  | 'captions'
  | 'current_info'
  | 'moderation'
  | 'writing'
  | 'vision';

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

export interface AiImageInput {
  mimeType: string;
  data: string; // raw base64 (without data:*;base64, prefix)
}

export interface NormalizedAiError {
  status: number;
  code: string;
  message: string;
  retryable: boolean;
  permanent: boolean;
  retryAfterMs?: number;
}

export interface AiKnowledgeEntry {
  id: string;
  question: string;
  patterns: string[];
  answerMarkdown: string;
  updatedAt: string;
  updatedBy: string;
}

export interface AiRequestOptions {
  uid: string;
  mode: string;
  prompt: string;
  language?: string;
  history?: Array<{ role?: string; text?: string }>;
  requestedProvider?: string; // accepted for backwards-compatibility; always runs direct Google Gemini
  webSearch?: 'auto' | 'on' | 'off';
  image?: AiImageInput;
  signal?: AbortSignal;
  /** Admin-only controlled failure simulation */
  simulateFailures?: Partial<
    Record<AiProviderId, { status: number; code?: string; retryAfterSec?: number; message?: string }>
  >;
  disableFallback?: boolean;
}

export interface AiStreamCallbacks {
  onStatus?: (stage: AiStage, detail?: string, meta?: { from?: string; to?: string }) => void;
  onMeta?: (info: {
    provider: AiProviderId;
    model: string;
    taskKind: AiTaskKind;
    webSearchUsed: boolean;
    cached?: boolean;
    failoverFrom?: string;
  }) => void;
  onToken?: (delta: string) => void;
  onCitations?: (citations: AiCitation[], verified: boolean, note?: string) => void;
}

export interface UserUsageSnapshot {
  minuteUsed: number;
  minuteLimit: number;
  dailyUsed: number;
  dailyLimit: number;
  remainingToday: number;
}

export interface AiResponseResult {
  text: string;
  provider: AiProviderId | 'nexora_kb';
  model: string;
  taskKind: AiTaskKind;
  ttftMs: number;
  latencyMs: number;
  citations: AiCitation[];
  webSearchUsed: boolean;
  webSearchVerified: boolean;
  webSearchNote?: string;
  cached: boolean;
  failoverChain: string[];
  estimatedInputTokens: number;
  estimatedOutputTokens: number;
  estimatedCostUsd: number;
  userUsage: UserUsageSnapshot;
}

export interface ProviderQuotaStatus {
  provider: AiProviderId;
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

export interface ProviderHealthSnapshot {
  id: AiProviderId;
  label: string;
  role: 'primary';
  configured: boolean;
  status: 'connected' | 'not_tested' | 'unavailable' | 'unconfigured';
  verified: boolean;
  model: string;
  fastModel: string;
  availableModels: string[];
  capabilities: {
    text: boolean;
    streaming: boolean;
    webSearch: boolean;
    multilingual: boolean;
    vision: boolean;
    audio: boolean;
  };
  testedAt: number | null;
  lastSuccessAt: number | null;
  lastLatencyMs: number | null;
  lastTtftMs: number | null;
  avgLatencyMs: number | null;
  lastError: string | null;
  lastErrorCode: string | null;
  coolingDown: boolean;
  cooldownRemainingSec: number;
  quota: ProviderQuotaStatus;
}

export const ORDERED_PROVIDERS: AiProviderId[] = ['gemini'];

export const OFFICIAL_FOUNDER_QUESTION = 'Who is the founder of NEXORA?';

export const OFFICIAL_FOUNDER_ANSWER = `| Field | Information |
| --- | --- |
| Name | Santosh Timilsaina |
| From | Achham, Nepal |
| Interesting | Web Developer, App Developer and More |
| Position | Founder of NEXORA |
| Description | Good Boy Santosh Young |`;

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const MAX_IMAGE_BYTES = 6 * 1024 * 1024; // 6 MB decoded

// Approximate blended per-1M token USD estimate for transparent admin tracking only
const GEMINI_COST_PER_1M = { input: 0.1, output: 0.4 };

const DATA_DIR = path.resolve(process.cwd(), 'data');
const KB_FILE = path.join(DATA_DIR, 'nexora-kb.json');

function defaultKnowledgeBase(): AiKnowledgeEntry[] {
  return [
    {
      id: 'founder-official',
      question: OFFICIAL_FOUNDER_QUESTION,
      patterns: [
        'who is the founder of nexora',
        'who founded nexora',
        'who is the creator of nexora',
        'who created nexora',
        'who built nexora',
        'who made nexora',
        'who owns nexora',
        'nexora founder',
        'nexora creator',
        'nexora को संस्थापक',
        'nexora कसले बनायो',
        'नेक्सोरा कसले बनायो',
      ],
      answerMarkdown: OFFICIAL_FOUNDER_ANSWER,
      updatedAt: new Date().toISOString(),
      updatedBy: 'system',
    },
  ];
}

function loadKnowledgeBase(): AiKnowledgeEntry[] {
  try {
    if (fs.existsSync(KB_FILE)) {
      const raw = fs.readFileSync(KB_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed as AiKnowledgeEntry[];
      }
    }
  } catch {
    // fall back to default approved KB
  }
  return defaultKnowledgeBase();
}

function persistKnowledgeBase(entries: AiKnowledgeEntry[]): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(KB_FILE, JSON.stringify(entries, null, 2), 'utf8');
  } catch {
    // non-fatal on read-only filesystem
  }
}

function getGeminiApiKey(): string {
  const raw = (process.env.GEMINI_API_KEY || '').trim();
  if (!raw || raw === 'MY_GEMINI_API_KEY') return '';
  return raw;
}

function getGeminiModels(): { primary: string; fallbackChain: string[] } {
  const configuredPrimary = (process.env.GEMINI_MODEL || '').trim();
  const configuredFast = (process.env.GEMINI_MODEL_FAST || '').trim();
  const defaults = [
    configuredPrimary || 'gemini-3.5-flash-lite',
    configuredFast || 'gemini-3.1-flash-lite',
    'gemini-3.8-flash',
    'gemini-4-hydrogen',
  ];
  const unique = Array.from(new Set(defaults.filter(Boolean)));
  return {
    primary: unique[0],
    fallbackChain: unique,
  };
}

function createGeminiClient(): GoogleGenAI {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    const err = new Error(
      'GEMINI_API_KEY is not configured on the server. Add your Google Gemini API key in Settings → Secrets.'
    );
    Object.assign(err, { status: 500, code: 'API_KEY_MISSING' });
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

function parseRetryAfterMs(raw: string): number | undefined {
  const secMatch = raw.match(/retry[- ]?(?:after|in)\s*:?\s*(\d+(?:\.\d+)?)\s*s?/i);
  if (secMatch) {
    const secs = Number(secMatch[1]);
    if (Number.isFinite(secs) && secs > 0) {
      return Math.min(Math.round(secs * 1000), 120_000);
    }
  }
  return undefined;
}

function classifyGeminiError(err: unknown): NormalizedAiError {
  const e = err as { status?: number; code?: string; message?: string; name?: string; retryAfterMs?: number } | null;
  const rawMsg = typeof e?.message === 'string' ? e.message : 'Unexpected Google Gemini API error.';
  let status = typeof e?.status === 'number' ? e.status : 0;
  let code = typeof e?.code === 'string' ? e.code : '';
  let parsedMsg = rawMsg;

  const jsonIdx = rawMsg.indexOf('{');
  if (jsonIdx !== -1) {
    try {
      const parsed = JSON.parse(rawMsg.slice(jsonIdx)) as {
        error?: { code?: number; message?: string; status?: string };
      };
      if (parsed?.error) {
        if (typeof parsed.error.code === 'number') status = parsed.error.code;
        if (typeof parsed.error.message === 'string') parsedMsg = parsed.error.message;
        if (typeof parsed.error.status === 'string') code = parsed.error.status;
      }
    } catch {
      // keep raw message
    }
  }

  const lower = `${parsedMsg} ${code}`.toLowerCase();
  const retryAfterMs = e?.retryAfterMs ?? parseRetryAfterMs(parsedMsg);

  if (code === 'API_KEY_MISSING') {
    return {
      status: 500,
      code: 'API_KEY_MISSING',
      message: 'Google Gemini API key is not configured on the server.',
      retryable: false,
      permanent: true,
    };
  }
  if (
    status === 401 ||
    lower.includes('api key not valid') ||
    lower.includes('api_key_invalid') ||
    lower.includes('unauthenticated')
  ) {
    return {
      status: 401,
      code: 'API_KEY_INVALID',
      message: 'The server GEMINI_API_KEY is invalid or expired. Update your key in Settings → Secrets.',
      retryable: false,
      permanent: true,
    };
  }
  if (status === 403 || lower.includes('permission_denied') || lower.includes('forbidden')) {
    return {
      status: 403,
      code: 'PERMISSION_DENIED',
      message: 'The configured GEMINI_API_KEY does not have permission to use this Gemini model.',
      retryable: false,
      permanent: true,
    };
  }
  if (status === 404 || lower.includes('not_found') || lower.includes('is not found') || lower.includes('no longer available')) {
    return {
      status: 404,
      code: 'MODEL_NOT_FOUND',
      message: parsedMsg || 'The selected Google Gemini model is unavailable in this project.',
      retryable: false,
      permanent: false,
    };
  }
  if (status === 429 || lower.includes('resource_exhausted') || lower.includes('quota')) {
    const isBilling = lower.includes('billing') || lower.includes('exceeded your current quota');
    return {
      status: 429,
      code: isBilling ? 'QUOTA_EXHAUSTED' : 'RATE_LIMITED',
      message: isBilling
        ? 'Google Gemini API quota for this model is exhausted. Please check your Google AI Studio plan/billing or try again later.'
        : 'Google Gemini rate limit reached. Please wait a moment and retry.',
      retryable: !isBilling,
      permanent: false, // another Gemini model in the project may still have quota
      retryAfterMs: retryAfterMs ?? 20_000,
    };
  }
  if (status === 400 || lower.includes('invalid_argument')) {
    return {
      status: 400,
      code: 'INVALID_REQUEST',
      message: parsedMsg || 'Invalid request sent to Google Gemini.',
      retryable: false,
      permanent: true,
    };
  }
  if (status === 503 || lower.includes('unavailable') || lower.includes('high demand') || lower.includes('overloaded')) {
    return {
      status: 503,
      code: 'SERVICE_OVERLOADED',
      message: 'Google Gemini is temporarily experiencing high demand. Please retry in a few seconds.',
      retryable: true,
      permanent: false,
      retryAfterMs: retryAfterMs ?? 5_000,
    };
  }
  if (status === 500 || status === 502 || status === 504) {
    return {
      status,
      code: 'UPSTREAM_ERROR',
      message: 'Google Gemini encountered a temporary server error. Please retry shortly.',
      retryable: true,
      permanent: false,
    };
  }
  if (e?.name === 'AbortError' || lower.includes('timeout') || lower.includes('fetch failed') || lower.includes('econnreset')) {
    return {
      status: 502,
      code: 'NETWORK_ERROR',
      message: 'Could not reach the Google Gemini API due to a network error or timeout. Please retry.',
      retryable: true,
      permanent: false,
    };
  }

  return {
    status: status >= 400 && status <= 599 ? status : 500,
    code: code || 'INTERNAL_ERROR',
    message: parsedMsg || 'Google Gemini request failed. Please try again.',
    retryable: status >= 500 || status === 0,
    permanent: false,
  };
}

function classifyTask(mode: string, prompt: string, hasImage: boolean): AiTaskKind {
  if (hasImage) return 'vision';
  if (mode === 'translate') return 'translation';
  if (mode === 'caption' || mode === 'hashtags' || mode === 'alt_text' || mode === 'subtitles') return 'captions';
  if (mode === 'moderate') return 'moderation';
  if (mode === 'write') return 'writing';

  const lower = prompt.toLowerCase();
  if (/\b(today|latest|current|news|live score|headline|yesterday|this week|weather|stock price|who won)\b/.test(lower)) {
    return 'current_info';
  }
  if (/\b(code|typescript|javascript|python|java|react|sql|html|css|bug|function|algorithm|api|regex|kotlin|swift)\b/.test(lower) || prompt.includes('```')) {
    return 'coding';
  }
  if (/\b(solve|equation|integral|derivative|matrix|calculate|probability|algebra|calculus|theorem)\b/.test(lower)) {
    return 'math';
  }
  if (/\b(translate|अनुवाद|übersetz|tradui|traduc)\b/.test(lower)) {
    return 'translation';
  }
  if (prompt.length > 260) return 'complex';
  return 'simple';
}

function extractGeminiCitations(response: unknown): AiCitation[] {
  const r = response as {
    candidates?: Array<{
      groundingMetadata?: {
        groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
      };
    }>;
  } | null;
  const chunks = r?.candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks)) return [];

  const seen = new Set<string>();
  const citations: AiCitation[] = [];
  for (const ch of chunks) {
    const uri = ch?.web?.uri?.trim();
    if (!uri) continue;
    try {
      const u = new URL(uri);
      if (u.protocol !== 'https:' && u.protocol !== 'http:') continue;
      if (seen.has(uri)) continue;
      seen.add(uri);
      citations.push({
        title: (ch?.web?.title || u.hostname).trim().slice(0, 140),
        url: uri,
        domain: u.hostname.replace(/^www\./, ''),
      });
      if (citations.length >= 8) break;
    } catch {
      // skip invalid URL
    }
  }
  return citations;
}

function validateImageInput(image?: AiImageInput): AiImageInput | undefined {
  if (!image) return undefined;
  const mimeType = String(image.mimeType || '').trim().toLowerCase();
  if (!ALLOWED_IMAGE_MIMES.has(mimeType)) {
    const err = new Error('Unsupported image format. Allowed: JPEG, PNG, WebP, or GIF.');
    Object.assign(err, { status: 400, code: 'INVALID_IMAGE_TYPE' });
    throw err;
  }
  const cleanData = String(image.data || '')
    .replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '')
    .replace(/\s+/g, '');
  if (!cleanData) {
    const err = new Error('Uploaded image data is empty.');
    Object.assign(err, { status: 400, code: 'INVALID_IMAGE_DATA' });
    throw err;
  }
  const approxBytes = Math.floor((cleanData.length * 3) / 4);
  if (approxBytes > MAX_IMAGE_BYTES) {
    const err = new Error('Image is too large. Please upload an image under 6 MB.');
    Object.assign(err, { status: 400, code: 'IMAGE_TOO_LARGE' });
    throw err;
  }
  return { mimeType, data: cleanData };
}

function delay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      const e = new Error('Aborted');
      e.name = 'AbortError';
      reject(e);
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      const e = new Error('Aborted');
      e.name = 'AbortError';
      reject(e);
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

interface InternalHealthState {
  verified: boolean;
  testedAt: number | null;
  lastSuccessAt: number | null;
  lastActiveModel: string | null;
  lastLatencyMs: number | null;
  lastTtftMs: number | null;
  latencies: number[];
  lastError: string | null;
  lastErrorCode: string | null;
  cooldownUntil: number;
  requestsTotal: number;
  requestsFailed: number;
  estimatedTokens: number;
  estimatedCostUsd: number;
}

export class NexoraGeminiEngine {
  private knowledgeBase: AiKnowledgeEntry[] = loadKnowledgeBase();
  private state: InternalHealthState = {
    verified: false,
    testedAt: null,
    lastSuccessAt: null,
    lastActiveModel: null,
    lastLatencyMs: null,
    lastTtftMs: null,
    latencies: [],
    lastError: null,
    lastErrorCode: null,
    cooldownUntil: 0,
    requestsTotal: 0,
    requestsFailed: 0,
    estimatedTokens: 0,
    estimatedCostUsd: 0,
  };

  private recentLatencies: number[] = [];
  private recentTtft: number[] = [];
  private cache = new Map<
    string,
    { text: string; model: string; taskKind: AiTaskKind; expiresAt: number }
  >();
  private cacheHits = 0;

  private userMinuteHits = new Map<string, number[]>();
  private userDailyHits = new Map<string, { day: string; count: number }>();
  private dailyCostTracker = { day: this.todayKey(), usd: 0 };

  private todayKey(): string {
    return new Date().toISOString().slice(0, 10);
  }

  private getLimits() {
    return {
      rpm: Math.max(1, Number(process.env.AI_USER_RPM || 15) || 15),
      daily: Math.max(5, Number(process.env.AI_USER_DAILY_LIMIT || 150) || 150),
      costAlertUsd: Math.max(0.05, Number(process.env.AI_DAILY_COST_ALERT_USD || 1.0) || 1.0),
      costHardLimitUsd: Math.max(0.25, Number(process.env.AI_DAILY_COST_HARD_LIMIT_USD || 5.0) || 5.0),
    };
  }

  private rollDailyCost(): void {
    const today = this.todayKey();
    if (this.dailyCostTracker.day !== today) {
      this.dailyCostTracker = { day: today, usd: 0 };
    }
  }

  public getUserUsage(uid: string): UserUsageSnapshot {
    const limits = this.getLimits();
    const now = Date.now();
    const recent = (this.userMinuteHits.get(uid) || []).filter((t) => now - t < 60_000);
    const today = this.todayKey();
    const dailyRec = this.userDailyHits.get(uid);
    const dailyUsed = dailyRec && dailyRec.day === today ? dailyRec.count : 0;
    return {
      minuteUsed: recent.length,
      minuteLimit: limits.rpm,
      dailyUsed,
      dailyLimit: limits.daily,
      remainingToday: Math.max(0, limits.daily - dailyUsed),
    };
  }

  private enforceRateAndCostLimits(uid: string): UserUsageSnapshot {
    this.rollDailyCost();
    const limits = this.getLimits();
    if (this.dailyCostTracker.usd >= limits.costHardLimitUsd) {
      const err = new Error(
        `Daily estimated Gemini API cost limit ($${limits.costHardLimitUsd.toFixed(2)}) has been reached. Please try again tomorrow.`
      );
      Object.assign(err, { status: 429, code: 'DAILY_COST_LIMIT', retryable: false, permanent: true });
      throw err;
    }

    const now = Date.now();
    const hits = (this.userMinuteHits.get(uid) || []).filter((t) => now - t < 60_000);
    if (hits.length >= limits.rpm) {
      const err = new Error(
        `Rate limit reached (${limits.rpm} requests/minute). Please wait a few seconds before sending another question.`
      );
      Object.assign(err, { status: 429, code: 'USER_RATE_LIMITED', retryable: true, permanent: false });
      throw err;
    }

    const today = this.todayKey();
    const dailyRec = this.userDailyHits.get(uid);
    const dailyCount = dailyRec && dailyRec.day === today ? dailyRec.count : 0;
    if (dailyCount >= limits.daily) {
      const err = new Error(
        `Daily question limit reached (${limits.daily} requests/day). Usage resets at UTC midnight.`
      );
      Object.assign(err, { status: 429, code: 'USER_DAILY_LIMIT', retryable: false, permanent: true });
      throw err;
    }

    hits.push(now);
    this.userMinuteHits.set(uid, hits);
    this.userDailyHits.set(uid, { day: today, count: dailyCount + 1 });

    return {
      minuteUsed: hits.length,
      minuteLimit: limits.rpm,
      dailyUsed: dailyCount + 1,
      dailyLimit: limits.daily,
      remainingToday: Math.max(0, limits.daily - (dailyCount + 1)),
    };
  }

  public getKnowledgeBase(): AiKnowledgeEntry[] {
    return this.knowledgeBase;
  }

  public updateKnowledgeBase(entries: AiKnowledgeEntry[], adminEmail: string): AiKnowledgeEntry[] {
    const sanitized: AiKnowledgeEntry[] = entries
      .filter((e) => e && e.question?.trim() && e.answerMarkdown?.trim())
      .slice(0, 50)
      .map((e, idx) => ({
        id: (e.id || `kb_${idx + 1}`).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) || `kb_${idx + 1}`,
        question: e.question.trim().slice(0, 200),
        patterns: Array.isArray(e.patterns)
          ? e.patterns.map((p) => String(p).toLowerCase().trim()).filter(Boolean).slice(0, 20)
          : [e.question.toLowerCase().trim()],
        answerMarkdown: e.answerMarkdown.trim().slice(0, 3000),
        updatedAt: new Date().toISOString(),
        updatedBy: adminEmail,
      }));
    this.knowledgeBase = sanitized.length > 0 ? sanitized : defaultKnowledgeBase();
    persistKnowledgeBase(this.knowledgeBase);
    return this.knowledgeBase;
  }

  private matchKnowledgeBase(prompt: string): AiKnowledgeEntry | null {
    const normalized = prompt
      .toLowerCase()
      .replace(/[?!.,'":;()]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (normalized.length > 140) return null;
    for (const entry of this.knowledgeBase) {
      const qNorm = entry.question.toLowerCase().replace(/[?!.,]/g, '').trim();
      if (normalized === qNorm) return entry;
      for (const pat of entry.patterns) {
        if (normalized.includes(pat)) return entry;
      }
    }
    return null;
  }

  private buildSystemInstruction(language?: string): string {
    const kbSummary = this.knowledgeBase
      .map((e) => `Q: ${e.question}\nApproved Answer:\n${e.answerMarkdown}`)
      .join('\n\n');

    const langDirective =
      language && language.toLowerCase() !== 'auto'
        ? `- Respond strictly in **${language}**, unless the user explicitly asks to translate into a different language. Preserve proper names, numbers, code, and technical terminology accurately.`
        : `- Automatically detect the user's language (including Nepali, English, Hindi, German, French, Spanish, Arabic, Chinese, Japanese, Korean, and more) and respond naturally in that same language. Preserve proper names, numbers, and technical terms.`;

    return `You are Google Gemini, integrated directly inside NEXORA ("Connect. Create. Share. Discover.").

OFFICIAL APPROVED NEXORA KNOWLEDGE BASE (use verbatim facts; NEVER invent extra personal details):
${kbSummary}

CORE RULES:
- Today's UTC date is ${this.todayKey()}.
- NEXORA uses a mutual friend system (Add Friend, Friend Requests, Mutual Friends) — never mention followers/following.
- Never mention or refer to any former platform name. The social app brand is strictly NEXORA.
${langDirective}
- Never fabricate citations, URLs, publication dates, live scores, or current news you cannot verify.
- Keep answers accurate, well-structured, concise for simple questions, and thorough for educational, coding, math, science, and image questions.`;
  }

  private buildTaskPrompt(mode: string, prompt: string, language?: string): string {
    const target = language && language.toLowerCase() !== 'auto' ? language : 'English';
    switch (mode) {
      case 'caption':
        return `Write 3 engaging, authentic social media captions for NEXORA based on this idea (plain numbered options):\n${prompt}`;
      case 'hashtags':
        return `Generate 8 to 12 relevant hashtags (space-separated, starting with #) for this NEXORA topic:\n${prompt}`;
      case 'write':
        return `Polish and improve this text for clarity, natural tone, and impact while preserving the original meaning:\n\n${prompt}`;
      case 'translate':
        return `Translate the following text accurately into ${target}. Preserve proper names, numbers, and technical terms. Return only the clean translation:\n\n${prompt}`;
      case 'moderate':
        return `Analyze this text for spam, harassment, hate speech, or safety policy risks. Return a brief verdict (Safe / Caution / Flagged) and 1-sentence reason:\n\n${prompt}`;
      case 'alt_text':
        return `Write a concise, accessible alt-text image description (max 2 sentences) for screen readers:\n${prompt}`;
      case 'subtitles':
        return `Format this spoken transcript into concise timestamped subtitle cues (SRT-style short lines):\n\n${prompt}`;
      default:
        return prompt;
    }
  }

  public switchProvider(_provider: AiProviderId): { primaryProvider: AiProviderId; configured: boolean } {
    return {
      primaryProvider: 'gemini',
      configured: Boolean(getGeminiApiKey()),
    };
  }

  private recordSuccess(model: string, latencyMs: number, ttftMs: number, inTok: number, outTok: number): number {
    this.rollDailyCost();
    const cost =
      (inTok / 1_000_000) * GEMINI_COST_PER_1M.input +
      (outTok / 1_000_000) * GEMINI_COST_PER_1M.output;
    this.dailyCostTracker.usd += cost;

    const st = this.state;
    st.verified = true;
    st.testedAt = Date.now();
    st.lastSuccessAt = Date.now();
    st.lastActiveModel = model;
    st.lastLatencyMs = latencyMs;
    st.lastTtftMs = ttftMs;
    st.lastError = null;
    st.lastErrorCode = null;
    st.cooldownUntil = 0;
    st.requestsTotal += 1;
    st.estimatedTokens += inTok + outTok;
    st.estimatedCostUsd += cost;
    st.latencies.push(latencyMs);
    if (st.latencies.length > 30) st.latencies.shift();

    this.recentLatencies.push(latencyMs);
    if (this.recentLatencies.length > 30) this.recentLatencies.shift();
    this.recentTtft.push(ttftMs);
    if (this.recentTtft.length > 30) this.recentTtft.shift();
    return cost;
  }

  public recordProviderError(_provider: AiProviderId, norm: NormalizedAiError): void {
    const st = this.state;
    st.requestsTotal += 1;
    st.requestsFailed += 1;
    st.testedAt = Date.now();
    st.lastError = norm.message;
    st.lastErrorCode = norm.code;
    st.verified = false;
    if (norm.status === 429 || norm.status === 503) {
      st.cooldownUntil = Date.now() + (norm.retryAfterMs ?? 10_000);
    }
  }

  public getProviderQuotaStatus(): ProviderQuotaStatus {
    const configured = Boolean(getGeminiApiKey());
    const st = this.state;
    const now = Date.now();
    const coolingDown = st.cooldownUntil > now;
    const cooldownRemainingSec = coolingDown ? Math.ceil((st.cooldownUntil - now) / 1000) : 0;

    let status: ProviderQuotaStatus['status'] = 'unconfigured';
    if (configured) {
      if (st.lastErrorCode === 'API_KEY_INVALID' || st.lastErrorCode === 'PERMISSION_DENIED') {
        status = 'auth_error';
      } else if (st.lastErrorCode === 'QUOTA_EXHAUSTED') {
        status = 'quota_exhausted';
      } else if (coolingDown || st.lastErrorCode === 'RATE_LIMITED') {
        status = 'rate_limited';
      } else if (st.testedAt !== null && !st.verified) {
        status = 'unavailable';
      } else {
        status = 'healthy';
      }
    }

    return {
      provider: 'gemini',
      configured,
      status,
      coolingDown,
      cooldownRemainingSec,
      retryAfterAt: coolingDown ? st.cooldownUntil : null,
      requestsTotal: st.requestsTotal,
      requestsFailed: st.requestsFailed,
      estimatedTokens: st.estimatedTokens,
      estimatedCostUsd: +st.estimatedCostUsd.toFixed(6),
    };
  }

  public getStatusSnapshot(uid?: string) {
    this.rollDailyCost();
    const configured = Boolean(getGeminiApiKey());
    const models = getGeminiModels();
    const st = this.state;
    const quota = this.getProviderQuotaStatus();
    const limits = this.getLimits();

    let status: ProviderHealthSnapshot['status'] = 'unconfigured';
    if (configured) {
      if (st.verified && !quota.coolingDown) status = 'connected';
      else if (st.testedAt !== null && (!st.verified || quota.coolingDown)) status = 'unavailable';
      else status = 'not_tested';
    }

    const avg = (arr: number[]) =>
      arr.length === 0 ? null : Math.round(arr.reduce((a, b) => a + b, 0) / arr.length);

    const providerSnap: ProviderHealthSnapshot = {
      id: 'gemini',
      label: 'Google Gemini',
      role: 'primary',
      configured,
      status,
      verified: configured ? st.verified : false,
      model: st.lastActiveModel || models.primary,
      fastModel: models.primary,
      availableModels: models.fallbackChain,
      capabilities: {
        text: true,
        streaming: true,
        webSearch: true,
        multilingual: true,
        vision: true,
        audio: true,
      },
      testedAt: st.testedAt,
      lastSuccessAt: st.lastSuccessAt,
      lastLatencyMs: st.lastLatencyMs,
      lastTtftMs: st.lastTtftMs,
      avgLatencyMs: avg(st.latencies),
      lastError: configured ? st.lastError : 'GEMINI_API_KEY is not configured on the server.',
      lastErrorCode: configured ? st.lastErrorCode : 'API_KEY_MISSING',
      coolingDown: quota.coolingDown,
      cooldownRemainingSec: quota.cooldownRemainingSec,
      quota,
    };

    const totalCostUsd = +this.dailyCostTracker.usd.toFixed(6);

    return {
      ok: true,
      configured,
      primaryProvider: 'gemini',
      primaryModel: st.lastActiveModel || models.primary,
      fallbackOrder: models.fallbackChain,
      avgLatencyMs: avg(this.recentLatencies),
      avgTtftMs: avg(this.recentTtft),
      sampleCount: this.recentLatencies.length,
      cacheSize: this.cache.size,
      cacheHits: this.cacheHits,
      dailyEstimatedCostUsd: totalCostUsd,
      costAlertUsd: limits.costAlertUsd,
      costHardLimitUsd: limits.costHardLimitUsd,
      costAlertTriggered: totalCostUsd >= limits.costAlertUsd,
      userUsage: uid ? this.getUserUsage(uid) : null,
      providers: [providerSnap],
      endpoints: [
        '/api/ai/stream',
        '/api/ai/gemini',
        '/api/ai/gimini',
        '/api/ai/transcribe',
        '/api/ai/status',
        '/api/ai/test',
        '/api/ai/knowledge',
      ],
    };
  }

  public async checkProviderHealth(_provider: AiProviderId = 'gemini'): Promise<{
    id: AiProviderId;
    label: string;
    configured: boolean;
    connected: boolean;
    latencyMs: number | null;
    model: string;
    error: string | null;
    code?: string;
  }> {
    const models = getGeminiModels();
    if (!getGeminiApiKey()) {
      return {
        id: 'gemini',
        label: 'Google Gemini',
        configured: false,
        connected: false,
        latencyMs: null,
        model: models.primary,
        error: 'GEMINI_API_KEY is not configured on the server.',
        code: 'API_KEY_MISSING',
      };
    }

    const ai = createGeminiClient();
    let lastNorm: NormalizedAiError | null = null;
    let lastModel = models.primary;

    for (const model of models.fallbackChain) {
      lastModel = model;
      const t0 = Date.now();
      try {
        const res = await ai.models.generateContent({
          model,
          contents: 'Reply with OK only.',
        });
        const text = (res.text || '').trim();
        const latencyMs = Date.now() - t0;
        if (!text) {
          throw Object.assign(new Error('Google Gemini returned an empty test response.'), { status: 502 });
        }
        this.recordSuccess(model, latencyMs, latencyMs, 6, estimateTokens(text));
        return {
          id: 'gemini',
          label: 'Google Gemini',
          configured: true,
          connected: true,
          latencyMs,
          model,
          error: null,
        };
      } catch (err) {
        const norm = classifyGeminiError(err);
        lastNorm = norm;
        if (norm.permanent) break;
      }
    }

    if (lastNorm) this.recordProviderError('gemini', lastNorm);
    return {
      id: 'gemini',
      label: 'Google Gemini',
      configured: true,
      connected: false,
      latencyMs: null,
      model: lastModel,
      error: lastNorm?.message || 'Google Gemini is currently unavailable.',
      code: lastNorm?.code || 'UNAVAILABLE',
    };
  }

  public async streamResponse(
    req: AiRequestOptions,
    cb: AiStreamCallbacks = {}
  ): Promise<AiResponseResult> {
    return this.execute(req, true, cb);
  }

  public async generateResponse(req: AiRequestOptions): Promise<AiResponseResult> {
    return this.execute(req, false, {});
  }

  public async transcribeAudio(req: {
    uid: string;
    mimeType: string;
    base64Data: string;
    language?: string;
    prompt?: string;
  }): Promise<{
    text: string;
    model: string;
    latencyMs: number;
    userUsage: UserUsageSnapshot;
  }> {
    const startedAt = Date.now();
    const cleanData = String(req.base64Data || '').replace(/^data:[^;]+;base64,/, '').trim();
    const mimeType = String(req.mimeType || 'audio/webm').split(';')[0].trim().toLowerCase();
    const allowedMimes = new Set([
      'audio/webm',
      'audio/mp3',
      'audio/mpeg',
      'audio/mp4',
      'audio/m4a',
      'audio/ogg',
      'audio/wav',
      'audio/wave',
      'audio/x-wav',
      'audio/aac',
      'audio/flac',
    ]);
    if (!cleanData || cleanData.length > 11_000_000) {
      throw Object.assign(new Error('Audio payload missing or exceeds ~8 MB limit.'), {
        status: 400,
        code: 'INVALID_AUDIO',
        retryable: false,
      });
    }
    if (!allowedMimes.has(mimeType)) {
      throw Object.assign(new Error(`Unsupported audio MIME type: ${mimeType}`), {
        status: 400,
        code: 'UNSUPPORTED_AUDIO_TYPE',
        retryable: false,
      });
    }

    const userUsage = this.enforceRateAndCostLimits(req.uid);
    const ai = createGeminiClient();
    const langHint = req.language && req.language !== 'auto' ? ` Expected language: ${req.language}.` : '';
    const customInstruction = req.prompt?.trim()
      ? req.prompt.trim().slice(0, 400)
      : `Transcribe this audio accurately word-for-word without commentary.${langHint}`;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: cleanData,
              },
            },
            { text: customInstruction },
          ],
        },
      });
      const text = (response.text || '').trim();
      const latencyMs = Date.now() - startedAt;
      if (!text) {
        throw Object.assign(new Error('No speech could be detected in this audio.'), {
          status: 422,
          code: 'EMPTY_TRANSCRIPT',
        });
      }
      this.recordSuccess('gemini-3.5-transcribe', latencyMs, latencyMs, 320, estimateTokens(text));
      return { text, model: 'gemini-3.5-transcribe', latencyMs, userUsage };
    } catch (err) {
      const norm = classifyGeminiError(err);
      this.recordProviderError('gemini', norm);
      throw Object.assign(new Error(norm.message), norm);
    }
  }

  private async execute(
    req: AiRequestOptions,
    stream: boolean,
    cb: AiStreamCallbacks
  ): Promise<AiResponseResult> {
    const startedAt = Date.now();
    const rawPrompt = String(req.prompt || '').trim();
    const mode = String(req.mode || 'chat').trim();
    const language = typeof req.language === 'string' ? req.language.trim() : 'auto';
    const validImage = validateImageInput(req.image);

    if (!rawPrompt && !validImage) {
      const err = new Error('Please enter a question or attach an image.');
      Object.assign(err, { status: 400, code: 'INVALID_REQUEST', retryable: false });
      throw err;
    }

    // 1. Instant Official Approved NEXORA Knowledge Base (no external API call required)
    if (mode === 'chat' && !validImage && rawPrompt) {
      const kbMatch = this.matchKnowledgeBase(rawPrompt);
      if (kbMatch) {
        const latencyMs = Math.max(0, Date.now() - startedAt);
        cb.onMeta?.({
          provider: 'gemini',
          model: 'official-knowledge-base',
          taskKind: 'founder_kb',
          webSearchUsed: false,
          cached: false,
        });
        if (stream) cb.onToken?.(kbMatch.answerMarkdown);
        cb.onStatus?.('completed', 'Answered from official NEXORA knowledge base');
        return {
          text: kbMatch.answerMarkdown,
          provider: 'nexora_kb',
          model: 'official-knowledge-base',
          taskKind: 'founder_kb',
          ttftMs: latencyMs,
          latencyMs,
          citations: [],
          webSearchUsed: false,
          webSearchVerified: false,
          cached: false,
          failoverChain: [],
          estimatedInputTokens: 0,
          estimatedOutputTokens: 0,
          estimatedCostUsd: 0,
          userUsage: this.getUserUsage(req.uid),
        };
      }
    }

    // 2. Enforce transparent per-user rate limit & daily cost cap
    const userUsage = this.enforceRateAndCostLimits(req.uid);

    // 3. Task classification & safe cache lookup (text-only single-turn non-current queries)
    const effectivePrompt = rawPrompt || 'Describe this image clearly and answer any visible questions.';
    const taskKind = classifyTask(mode, effectivePrompt, Boolean(validImage));
    const trimmedHistory = (Array.isArray(req.history) ? req.history : [])
      .filter((h) => h && typeof h.text === 'string' && h.text.trim())
      .slice(-14);

    const wantWebSearch =
      !validImage &&
      mode === 'chat' &&
      (req.webSearch === 'on' || (req.webSearch !== 'off' && taskKind === 'current_info'));

    const cacheable =
      !validImage &&
      !wantWebSearch &&
      trimmedHistory.length === 0 &&
      !req.simulateFailures &&
      (mode === 'hashtags' || mode === 'translate' || mode === 'alt_text' || taskKind === 'simple');
    const cacheKey = `${mode}::${language}::${effectivePrompt.toLowerCase()}`;

    if (cacheable) {
      const hit = this.cache.get(cacheKey);
      if (hit && hit.expiresAt > Date.now()) {
        this.cacheHits += 1;
        cb.onMeta?.({
          provider: 'gemini',
          model: hit.model,
          taskKind: hit.taskKind,
          webSearchUsed: false,
          cached: true,
        });
        if (stream) cb.onToken?.(hit.text);
        cb.onStatus?.('completed', 'Completed (cached)');
        return {
          text: hit.text,
          provider: 'gemini',
          model: hit.model,
          taskKind: hit.taskKind,
          ttftMs: 1,
          latencyMs: 1,
          citations: [],
          webSearchUsed: false,
          webSearchVerified: false,
          cached: true,
          failoverChain: [],
          estimatedInputTokens: 0,
          estimatedOutputTokens: 0,
          estimatedCostUsd: 0,
          userUsage,
        };
      }
    }

    // 4. Controlled admin simulation hook (never used for normal traffic)
    if (req.simulateFailures?.gemini) {
      const sim = req.simulateFailures.gemini;
      const simErr = Object.assign(new Error(sim.message || `Simulated HTTP ${sim.status}`), {
        status: sim.status,
        code: sim.code,
        retryAfterMs: sim.retryAfterSec ? sim.retryAfterSec * 1000 : undefined,
      });
      const norm = classifyGeminiError(simErr);
      this.recordProviderError('gemini', norm);
      const wrapped = new Error(norm.message);
      Object.assign(wrapped, { ...norm, failoverChain: [`gemini: SIMULATED_${sim.status}_${norm.code}`] });
      throw wrapped;
    }

    // 5. Direct official Google Gemini API call (never switches to another AI provider)
    const ai = createGeminiClient();
    const { fallbackChain } = getGeminiModels();
    const modelsToTry = req.disableFallback ? [fallbackChain[0]] : fallbackChain;

    const systemInstruction = this.buildSystemInstruction(language);
    const taskPrompt = this.buildTaskPrompt(mode, effectivePrompt, language);

    const userParts: Part[] = [];
    if (validImage) {
      userParts.push({
        inlineData: {
          mimeType: validImage.mimeType,
          data: validImage.data,
        },
      });
    }
    userParts.push({ text: taskPrompt });

    const contents: Array<{ role: 'user' | 'model'; parts: Part[] }> = [
      ...trimmedHistory.map((h) => ({
        role: (h.role === 'model' ? 'model' : 'user') as 'user' | 'model',
        parts: [{ text: String(h.text).slice(0, 4000) }],
      })),
      { role: 'user', parts: userParts },
    ];

    const inputTextForEstimate =
      systemInstruction + trimmedHistory.map((h) => h.text || '').join('') + taskPrompt;
    const estimatedInputTokens = estimateTokens(inputTextForEstimate) + (validImage ? 258 : 0);

    const failoverChain: string[] = [];
    let lastError: NormalizedAiError | null = null;

    cb.onStatus?.('connecting', 'Connecting to Google Gemini…');

    for (let mi = 0; mi < modelsToTry.length; mi++) {
      const model = modelsToTry[mi];
      const useThinking = model.startsWith('gemini-4-');
      const maxAttempts = mi === 0 ? 2 : 1; // Safe single retry on primary model for transient 503/network

      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        let emittedAny = false;
        let firstTokenAt: number | null = null;

        try {
          if (mi > 0 && attempt === 1) {
            cb.onStatus?.('switching_provider', `Trying Gemini model ${model}…`, {
              from: modelsToTry[mi - 1],
              to: model,
            });
          } else if (attempt > 1) {
            cb.onStatus?.('thinking', `Temporary spike — retrying ${model}…`);
          } else {
            cb.onStatus?.('thinking', wantWebSearch ? 'Searching with Google…' : 'Thinking…');
          }

          const config: Record<string, unknown> = {
            systemInstruction,
            temperature: mode === 'translate' || taskKind === 'math' ? 0.3 : 0.7,
            ...(useThinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
            ...(wantWebSearch ? { tools: [{ googleSearch: {} }] } : {}),
          };

          let fullText = '';
          let citations: AiCitation[] = [];

          if (stream) {
            const responseStream = await ai.models.generateContentStream({
              model,
              contents,
              config,
            });

            cb.onMeta?.({
              provider: 'gemini',
              model,
              taskKind,
              webSearchUsed: wantWebSearch,
              cached: false,
              failoverFrom: mi > 0 ? modelsToTry[0] : undefined,
            });

            for await (const chunk of responseStream) {
              if (req.signal?.aborted) {
                const abortErr = new Error('Aborted');
                abortErr.name = 'AbortError';
                throw abortErr;
              }
              const delta = chunk.text || '';
              if (delta) {
                if (firstTokenAt === null) {
                  firstTokenAt = Date.now();
                  cb.onStatus?.('generating', 'Generating response…');
                }
                emittedAny = true;
                fullText += delta;
                cb.onToken?.(delta);
              }
              if (wantWebSearch) {
                const found = extractGeminiCitations(chunk);
                if (found.length > 0) citations = found;
              }
            }
          } else {
            const response = await ai.models.generateContent({
              model,
              contents,
              config,
            });
            fullText = (response.text || '').trim();
            if (wantWebSearch) citations = extractGeminiCitations(response);
            firstTokenAt = Date.now();
          }

          const cleanText = fullText.trim();
          if (!cleanText) {
            throw Object.assign(new Error('Google Gemini returned an empty response.'), {
              status: 502,
              code: 'EMPTY_RESPONSE',
            });
          }

          const latencyMs = Date.now() - startedAt;
          const ttftMs = firstTokenAt ? firstTokenAt - startedAt : latencyMs;
          const estimatedOutputTokens = estimateTokens(cleanText);
          const costUsd = this.recordSuccess(
            model,
            latencyMs,
            ttftMs,
            estimatedInputTokens,
            estimatedOutputTokens
          );

          const webSearchVerified = wantWebSearch && citations.length > 0;
          const webSearchNote =
            wantWebSearch && !webSearchVerified
              ? 'Google Search grounding ran, but no external source links were returned for this answer.'
              : undefined;

          if (wantWebSearch || citations.length > 0) {
            cb.onCitations?.(citations, webSearchVerified, webSearchNote);
          }

          if (cacheable && cleanText.length <= 4000) {
            if (this.cache.size >= 100) {
              const oldestKey = this.cache.keys().next().value;
              if (oldestKey) this.cache.delete(oldestKey);
            }
            this.cache.set(cacheKey, {
              text: cleanText,
              model,
              taskKind,
              expiresAt: Date.now() + 10 * 60 * 1000,
            });
          }

          cb.onStatus?.('completed', 'Completed');

          return {
            text: cleanText,
            provider: 'gemini',
            model,
            taskKind,
            ttftMs,
            latencyMs,
            citations,
            webSearchUsed: wantWebSearch,
            webSearchVerified,
            webSearchNote,
            cached: false,
            failoverChain,
            estimatedInputTokens,
            estimatedOutputTokens,
            estimatedCostUsd: +costUsd.toFixed(6),
            userUsage,
          };
        } catch (err) {
          if ((err as Error)?.name === 'AbortError' || req.signal?.aborted) throw err;
          if (emittedAny) throw err;

          const norm = classifyGeminiError(err);
          lastError = norm;
          failoverChain.push(`${model}: ${norm.status} ${norm.code}`);

          // Never retry permanent invalid key / permission / bad request errors
          if (norm.permanent) {
            this.recordProviderError('gemini', norm);
            const wrapped = new Error(norm.message);
            Object.assign(wrapped, { ...norm, failoverChain });
            throw wrapped;
          }

          // Safe single short retry on transient 503/5xx/network errors
          if (attempt < maxAttempts && norm.retryable && norm.status !== 429) {
            await delay(700, req.signal);
            continue;
          }
          break; // advance to next available Gemini model in project
        }
      }
    }

    const finalErr: NormalizedAiError = lastError || {
      status: 503,
      code: 'SERVICE_UNAVAILABLE',
      message: 'Google Gemini is temporarily unavailable. Please retry in a few moments.',
      retryable: true,
      permanent: false,
    };
    this.recordProviderError('gemini', finalErr);
    const wrapped = new Error(finalErr.message);
    Object.assign(wrapped, { ...finalErr, failoverChain });
    throw wrapped;
  }
}

export const aiEngine = new NexoraGeminiEngine();
