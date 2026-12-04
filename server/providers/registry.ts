import fs from 'node:fs';
import path from 'node:path';
import { redactSecrets } from './http';
import { geminiAdapter } from './adapters/gemini';
import { openaiAdapter } from './adapters/openai';
import { anthropicAdapter } from './adapters/anthropic';
import { elevenlabsAdapter } from './adapters/elevenlabs';
import { runwayAdapter } from './adapters/runway';
import { lumaAdapter } from './adapters/luma';
import { klingAdapter } from './adapters/kling';
import { openrouterAdapter } from './adapters/openrouter';
import { ollamaAdapter } from './adapters/ollama';
import {
  ALL_TASKS,
  TASK_CAPABILITY,
  ProviderError,
  type Capability,
  type ImageRequest,
  type ImageResult,
  type ModelInfo,
  type ProviderAdapter,
  type ProviderCredentials,
  type ProviderId,
  type ProviderSettingsFile,
  type ProviderTask,
  type TextRequest,
  type TextResult,
  type TtsRequest,
  type TtsResult,
  type VideoJobStatus,
  type VideoRequest,
} from './types';

export const ADAPTERS: Record<ProviderId, ProviderAdapter> = {
  gemini: geminiAdapter,
  openai: openaiAdapter,
  anthropic: anthropicAdapter,
  elevenlabs: elevenlabsAdapter,
  runway: runwayAdapter,
  luma: lumaAdapter,
  kling: klingAdapter,
  openrouter: openrouterAdapter,
  ollama: ollamaAdapter,
};
export const PROVIDER_IDS = Object.keys(ADAPTERS) as ProviderId[];

export function isProviderId(v: unknown): v is ProviderId {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(ADAPTERS, v);
}
export function isTask(v: unknown): v is ProviderTask {
  return typeof v === 'string' && (ALL_TASKS as string[]).includes(v);
}

// ---------------------------------------------------------------- keys (memory only)
const runtimeKeys = new Map<ProviderId, ProviderCredentials>();

/** يستبدل المفاتيح الحية في الذاكرة (تُدفع من عملية Electron الرئيسية المشفّرة). */
export function replaceRuntimeKeys(keys: Partial<Record<ProviderId, ProviderCredentials>>): void {
  runtimeKeys.clear();
  for (const id of PROVIDER_IDS) {
    const k = keys[id];
    if (k?.apiKey?.trim()) runtimeKeys.set(id, { apiKey: k.apiKey.trim(), secretKey: k.secretKey?.trim() || undefined });
  }
}

export function getCredentials(id: ProviderId): ProviderCredentials | null {
  if (id === 'ollama') return { apiKey: 'local' };
  const rt = runtimeKeys.get(id);
  if (rt) return rt;
  const meta = ADAPTERS[id].meta;
  for (const name of meta.envKeys) {
    const v = process.env[name]?.trim();
    if (v) {
      const secret = meta.needsSecretKey ? process.env[name.replace('ACCESS', 'SECRET')]?.trim() : undefined;
      return { apiKey: v, secretKey: secret };
    }
  }
  return null;
}

export function keySource(id: ProviderId): 'app' | 'env' | 'local' | 'none' {
  if (id === 'ollama') return 'local';
  if (runtimeKeys.has(id)) return 'app';
  return getCredentials(id) ? 'env' : 'none';
}

function isComplete(id: ProviderId, c: ProviderCredentials | null): c is ProviderCredentials {
  if (!c) return false;
  if (id === 'ollama') return c.apiKey === 'local';
  return ADAPTERS[id].meta.needsSecretKey ? Boolean(c.secretKey) : true;
}

// ---------------------------------------------------------------- settings
let settingsPath: string | null = null;
let settings: ProviderSettingsFile = emptySettings();

function emptySettings(): ProviderSettingsFile {
  return { version: 1, enabled: {}, models: {}, routing: {}, fallbacks: {} };
}

export function initProviderSettings(dataDir: string): void {
  settingsPath = path.join(dataDir, 'provider-settings.json');
  try {
    const raw = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
    settings = sanitizeSettings(raw);
  } catch {
    settings = emptySettings();
  }
}

export function sanitizeSettings(raw: any): ProviderSettingsFile {
  const out = emptySettings();
  if (!raw || typeof raw !== 'object') return out;
  for (const id of PROVIDER_IDS) {
    if (typeof raw.enabled?.[id] === 'boolean') out.enabled[id] = raw.enabled[id];
    const m = raw.models?.[id];
    if (m && typeof m === 'object') {
      const clean: Partial<Record<Capability, string>> = {};
      for (const cap of ['text', 'vision', 'image', 'video', 'tts'] as Capability[]) {
        if (typeof m[cap] === 'string' && /^[\w.\-:/]{1,120}$/.test(m[cap])) clean[cap] = m[cap];
      }
      out.models[id] = clean;
    }
  }
  for (const t of ALL_TASKS) {
    if (isProviderId(raw.routing?.[t])) out.routing[t] = raw.routing[t];
    if (Array.isArray(raw.fallbacks?.[t])) {
      out.fallbacks[t] = raw.fallbacks[t].filter(isProviderId).slice(0, 6);
    }
  }
  if (isProviderId(raw.defaultProvider)) out.defaultProvider = raw.defaultProvider;
  return out;
}

export function getSettings(): ProviderSettingsFile {
  return JSON.parse(JSON.stringify(settings));
}

export function mergeSettings(base: ProviderSettingsFile, patch: any): ProviderSettingsFile {
  const p = patch && typeof patch === 'object' ? patch : {};
  const next: any = JSON.parse(JSON.stringify(base));
  // enabled / models: دمج على مستوى المزود والقدرة كي لا تُمحى القيم الأخرى.
  if (p.enabled && typeof p.enabled === 'object') next.enabled = { ...next.enabled, ...p.enabled };
  if (p.models && typeof p.models === 'object') {
    for (const [id, caps] of Object.entries(p.models)) {
      if (caps && typeof caps === 'object') next.models[id] = { ...(next.models[id] ?? {}), ...(caps as object) };
    }
  }
  // routing / fallbacks: تُرسل كاملة من الواجهة فتُستبدل.
  if (p.routing && typeof p.routing === 'object') next.routing = p.routing;
  if (p.fallbacks && typeof p.fallbacks === 'object') next.fallbacks = p.fallbacks;
  if ('defaultProvider' in p) next.defaultProvider = p.defaultProvider ?? undefined;
  return sanitizeSettings(next);
}

export function updateSettings(patch: unknown): ProviderSettingsFile {
  settings = mergeSettings(settings, patch);
  if (settingsPath) {
    fs.mkdirSync(path.dirname(settingsPath), { recursive: true });
    const tmp = `${settingsPath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(settings, null, 2), 'utf8');
    fs.renameSync(tmp, settingsPath);
  }
  return getSettings();
}

export function isEnabled(id: ProviderId): boolean {
  // Ollama is local and must be explicitly enabled to avoid slow accidental fallback attempts.
  return settings.enabled[id] ?? id !== 'ollama';
}

export function modelFor(id: ProviderId, cap: Capability): string {
  const chosen = settings.models[id]?.[cap];
  if (chosen) return chosen;
  const def = ADAPTERS[id].meta.defaultModels[cap] ?? ADAPTERS[id].meta.defaultModels[cap === 'vision' ? 'text' : cap];
  if (!def) throw new ProviderError('UNSUPPORTED', `${id} لا يدعم ${cap}.`, 400, id);
  return def;
}

// ---------------------------------------------------------------- health / stats
interface Health {
  lastTest?: { ok: boolean; at: string; detail?: string; error?: string; code?: string };
  calls: number;
  failures: number;
  lastError?: string;
  lastLatencyMs?: number;
}
const health = new Map<ProviderId, Health>();
const h = (id: ProviderId): Health => {
  let x = health.get(id);
  if (!x) health.set(id, (x = { calls: 0, failures: 0 }));
  return x;
};

function safeMessage(err: unknown, id: ProviderId): string {
  const c = getCredentials(id);
  const msg = err instanceof Error ? err.message : String(err);
  return redactSecrets(msg, [c?.apiKey ?? '', c?.secretKey ?? '']);
}

async function tracked<T>(id: ProviderId, fn: () => Promise<T>): Promise<T> {
  const st = h(id);
  const t0 = Date.now();
  st.calls += 1;
  try {
    const r = await fn();
    st.lastLatencyMs = Date.now() - t0;
    return r;
  } catch (e) {
    st.failures += 1;
    st.lastError = safeMessage(e, id);
    throw e;
  }
}

export interface ProviderPublicStatus {
  id: ProviderId;
  name: string;
  capabilities: Capability[];
  needsSecretKey: boolean;
  docsUrl: string;
  billingNote: string;
  configured: boolean;
  keySource: 'app' | 'env' | 'local' | 'none';
  enabled: boolean;
  models: Partial<Record<Capability, string>>;
  defaultModels: Partial<Record<Capability, string>>;
  lastTest?: Health['lastTest'];
  calls: number;
  failures: number;
  lastError?: string;
  lastLatencyMs?: number;
}

/** حالة عامة آمنة: لا تحتوي أي مفتاح ولا جزءًا منه. */
export function publicStatus(): { providers: ProviderPublicStatus[]; settings: ProviderSettingsFile; tasks: Record<ProviderTask, Capability> } {
  const providers = PROVIDER_IDS.map((id) => {
    const meta = ADAPTERS[id].meta;
    const st = h(id);
    const models: Partial<Record<Capability, string>> = {};
    for (const cap of meta.capabilities) models[cap] = settings.models[id]?.[cap] ?? meta.defaultModels[cap];
    return {
      id,
      name: meta.name,
      capabilities: meta.capabilities,
      needsSecretKey: Boolean(meta.needsSecretKey),
      docsUrl: meta.docsUrl,
      billingNote: meta.billingNote,
      configured: isComplete(id, getCredentials(id)),
      keySource: keySource(id),
      enabled: isEnabled(id),
      models,
      defaultModels: meta.defaultModels,
      lastTest: st.lastTest,
      calls: st.calls,
      failures: st.failures,
      lastError: st.lastError,
      lastLatencyMs: st.lastLatencyMs,
    };
  });
  return { providers, settings: getSettings(), tasks: { ...TASK_CAPABILITY } };
}

export async function testProvider(id: ProviderId, signal?: AbortSignal) {
  const c = getCredentials(id);
  if (!isComplete(id, c)) throw new ProviderError('NOT_CONFIGURED', `لم يُضبط مفتاح ${ADAPTERS[id].meta.name}.`, 503, id);
  const st = h(id);
  try {
    const r = await ADAPTERS[id].testConnection(c, signal);
    st.lastTest = { ok: true, at: new Date().toISOString(), detail: r.detail };
    return st.lastTest;
  } catch (e) {
    st.lastTest = {
      ok: false,
      at: new Date().toISOString(),
      error: safeMessage(e, id),
      code: e instanceof ProviderError ? e.code : 'NETWORK',
    };
    return st.lastTest;
  }
}

export async function listProviderModels(id: ProviderId, signal?: AbortSignal): Promise<ModelInfo[]> {
  const c = getCredentials(id);
  if (!isComplete(id, c)) throw new ProviderError('NOT_CONFIGURED', 'المفتاح غير مضبوط.', 503, id);
  const a = ADAPTERS[id];
  if (!a.listModels) return Object.values(a.meta.defaultModels).map((m) => ({ id: m! }));
  return a.listModels(c, signal);
}

// ---------------------------------------------------------------- routing
export function resolveChain(task: ProviderTask): ProviderId[] {
  const cap = TASK_CAPABILITY[task];
  const supports = (id: ProviderId) => ADAPTERS[id].meta.capabilities.includes(cap === 'vision' ? 'vision' : cap);
  const usable = (id: ProviderId) => isEnabled(id) && isComplete(id, getCredentials(id)) && supports(id);
  const ordered: ProviderId[] = [];
  const push = (id?: ProviderId) => {
    if (id && !ordered.includes(id) && usable(id)) ordered.push(id);
  };
  push(settings.routing[task]);
  for (const f of settings.fallbacks[task] ?? []) push(f);
  push(settings.defaultProvider);
  // توافق مع السلوك القديم: Gemini أولًا ثم أي مزود جاهز.
  push('gemini');
  for (const id of PROVIDER_IDS) push(id);
  return ordered;
}

async function withChain<T>(task: ProviderTask, run: (id: ProviderId, c: ProviderCredentials, model: string) => Promise<T>): Promise<T> {
  const chain = resolveChain(task);
  if (chain.length === 0) {
    throw new ProviderError(
      'NOT_CONFIGURED',
      'لا يوجد مزود مفعّل لهذه المهمة. أضف مفتاح API من صفحة «مزودو الذكاء الاصطناعي».',
      503
    );
  }
  const cap = TASK_CAPABILITY[task];
  let last: ProviderError | undefined;
  for (const id of chain) {
    try {
      return await tracked(id, () => run(id, getCredentials(id)!, modelFor(id, cap)));
    } catch (e) {
      const pe = e instanceof ProviderError ? e : new ProviderError('UPSTREAM', safeMessage(e, id), 502, id);
      last = pe;
      // أخطاء الطلب نفسه لا يفيد تكرارها عند مزود آخر.
      if (pe.code === 'BAD_REQUEST' && pe.provider === undefined) break;
    }
  }
  if (chain.length > 1) {
    throw new ProviderError('ALL_PROVIDERS_FAILED', `فشلت كل المزودات (${chain.join('، ')}). آخر خطأ: ${last?.message}`, last?.status ?? 502, undefined);
  }
  throw last!;
}

export function runText(task: ProviderTask, req: TextRequest, signal?: AbortSignal): Promise<TextResult> {
  return withChain(task, async (id, c, model) => {
    const a = ADAPTERS[id];
    if (!a.generateText) throw new ProviderError('UNSUPPORTED', `${id} لا يولّد نصوصًا.`, 400, id);
    return { text: await a.generateText(c, model, req, signal), provider: id, model };
  });
}

export function runImage(req: ImageRequest, signal?: AbortSignal): Promise<ImageResult> {
  return withChain('image', async (id, c, model) => {
    const a = ADAPTERS[id];
    if (!a.generateImage) throw new ProviderError('UNSUPPORTED', `${id} لا يولّد صورًا.`, 400, id);
    return { ...(await a.generateImage(c, model, req, signal)), provider: id, model };
  });
}

export function runTts(req: TtsRequest, signal?: AbortSignal): Promise<TtsResult> {
  return withChain('tts', async (id, c, model) => {
    const a = ADAPTERS[id];
    if (!a.generateSpeech) throw new ProviderError('UNSUPPORTED', `${id} لا يدعم تحويل النص إلى صوت.`, 400, id);
    return { ...(await a.generateSpeech(c, model, req, signal)), provider: id, model };
  });
}

/** معرّف مهمة الفيديو يحمل المزود لتتبّعه بدون حالة على الخادم. */
export async function startVideoJob(req: VideoRequest, signal?: AbortSignal): Promise<{ jobId: string; provider: ProviderId; model: string }> {
  return withChain('video', async (id, c, model) => {
    const a = ADAPTERS[id];
    if (!a.startVideo) throw new ProviderError('UNSUPPORTED', `${id} لا يولّد فيديو.`, 400, id);
    const { taskId } = await a.startVideo(c, model, req, signal);
    return { jobId: `${id}~${taskId}`, provider: id, model };
  });
}

export async function getVideoJob(jobId: string, signal?: AbortSignal): Promise<VideoJobStatus & { provider: ProviderId }> {
  const sep = jobId.indexOf('~');
  const id = jobId.slice(0, sep);
  const taskId = jobId.slice(sep + 1);
  if (sep < 1 || !isProviderId(id) || !taskId || taskId.length > 200) {
    throw new ProviderError('BAD_REQUEST', 'معرّف مهمة غير صالح.', 400);
  }
  const c = getCredentials(id);
  const a = ADAPTERS[id];
  if (!isComplete(id, c) || !a.getVideo) throw new ProviderError('NOT_CONFIGURED', 'المزود غير مهيأ.', 503, id);
  const status = await tracked(id, () => a.getVideo!(c, modelFor(id, 'video'), taskId, signal));
  return { ...status, provider: id };
}
