import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHmac } from 'node:crypto';
import { redactSecrets, fetchProvider } from './http';
import { extractJsonText, pcm16ToWav, toJsonSchema, parsePcmRate } from './audio';
import { wavDurationSec, parseFfmpegTime } from './duration';
import { klingToken } from './adapters/kling';
import { flattenContents } from './bridge';
import { parseKeyPayload, tokensEqual } from './routes';
import {
  initProviderSettings, publicStatus, replaceRuntimeKeys, resolveChain, runText, runTts,
  sanitizeSettings, startVideoJob, getVideoJob, testProvider, updateSettings,
} from './registry';
import { ProviderError } from './types';

type FetchFn = typeof fetch;
const realFetch: FetchFn = globalThis.fetch;
interface Call { url: string; init: any }
function mockFetch(handler: (c: Call) => { status?: number; json?: unknown; body?: Buffer; ct?: string }): Call[] {
  const calls: Call[] = [];
  globalThis.fetch = (async (url: any, init: any) => {
    const c = { url: String(url), init };
    calls.push(c);
    const r = handler(c);
    const status = r.status ?? 200;
    const body = r.body ?? Buffer.from(JSON.stringify(r.json ?? {}));
    return new Response(new Uint8Array(body), { status, headers: { 'content-type': r.ct ?? 'application/json' } });
  }) as FetchFn;
  return calls;
}
function reset() {
  globalThis.fetch = realFetch;
  replaceRuntimeKeys({});
  for (const k of ['GEMINI_API_KEY', 'OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'ELEVENLABS_API_KEY', 'RUNWAYML_API_SECRET', 'RUNWAY_API_KEY', 'LUMA_API_KEY', 'KLING_ACCESS_KEY', 'KLING_SECRET_KEY', 'OPENROUTER_API_KEY', 'OLLAMA_BASE_URL']) delete process.env[k];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'prov-'));
  initProviderSettings(dir);
  return dir;
}

test('redactSecrets يخفي المفاتيح المعروفة والمفاتيح الممررة', () => {
  const t = redactSecrets('err sk-abcdefghijklmnop1234 and AIzaSyA1234567890123456789012 and mykey123456', ['mykey123456']);
  assert.ok(!t.includes('sk-abcdef') && !t.includes('AIza') && !t.includes('mykey123456'));
});

test('fetchProvider يرفض http غير الآمن', async () => {
  await assert.rejects(() => fetchProvider('http://example.com', { provider: 'openai' }), (e: any) => e.code === 'BAD_REQUEST');
});

test('fetchProvider يربط رموز الحالة برموز أخطاء مفهومة', async () => {
  for (const [status, code] of [[401, 'INVALID_KEY'], [403, 'FORBIDDEN'], [402, 'QUOTA_OR_BILLING'], [400, 'BAD_REQUEST']] as const) {
    mockFetch(() => ({ status, json: { error: 'x' } }));
    await assert.rejects(() => fetchProvider('https://a.test/x', { provider: 'openai', retries: 0 }), (e: any) => e.code === code);
  }
  mockFetch(() => ({ status: 429, json: { error: { message: 'You exceeded your current quota, billing' } } }));
  await assert.rejects(() => fetchProvider('https://a.test/x', { provider: 'openai', retries: 0 }), (e: any) => e.code === 'QUOTA_OR_BILLING');
  globalThis.fetch = realFetch;
});

test('fetchProvider يعيد المحاولة عند 503 ثم ينجح', async () => {
  let n = 0;
  mockFetch(() => (++n < 2 ? { status: 503, json: {} } : { json: { ok: true } }));
  const r = await fetchProvider('https://a.test/x', { provider: 'gemini', retries: 2 });
  assert.equal(r.json.ok, true);
  assert.equal(n, 2);
  globalThis.fetch = realFetch;
});

test('أدوات الصوت وJSON', () => {
  const wav = pcm16ToWav(Buffer.alloc(48000), 24000);
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
  assert.equal(wavDurationSec(wav), 1);
  assert.equal(parsePcmRate('audio/L16;codec=pcm;rate=16000'), 16000);
  assert.equal(extractJsonText('```json\n{"a":1}\n```'), '{"a":1}');
  assert.equal(extractJsonText('Here: {"a":[1,2]} done'), '{"a":[1,2]}');
  assert.deepEqual(toJsonSchema({ type: 'OBJECT', properties: { x: { type: 'ARRAY', items: { type: 'STRING' } } } }), {
    type: 'object', properties: { x: { type: 'array', items: { type: 'string' } } },
  });
  assert.equal(parseFfmpegTime('a time=00:00:01.50 b\nsize=1 time=00:01:02.25 x'), 62.25);
});

test('klingToken: JWT HS256 صحيح التوقيع والمطالبات', () => {
  const t = klingToken('AK', 'SK', 1000);
  const [h, b, s] = t.split('.');
  assert.deepEqual(JSON.parse(Buffer.from(h, 'base64url').toString()), { alg: 'HS256', typ: 'JWT' });
  assert.deepEqual(JSON.parse(Buffer.from(b, 'base64url').toString()), { iss: 'AK', exp: 2800, nbf: 995 });
  assert.equal(s, createHmac('sha256', 'SK').update(`${h}.${b}`).digest('base64url'));
});

test('flattenContents يجمع النصوص والصور', () => {
  const r = flattenContents([{ role: 'user', parts: [{ inlineData: { data: 'AAA', mimeType: 'image/png' } }, { text: 'hi' }] }, 'more']);
  assert.equal(r.prompt, 'hi\nmore');
  assert.equal(r.images.length, 1);
});

test('إعدادات: تنظيف المدخلات الخبيثة', () => {
  const s = sanitizeSettings({ routing: { lesson: 'evil', quiz: 'openai' }, models: { openai: { text: 'gpt x; rm -rf' } }, enabled: { gemini: 'yes' } });
  assert.equal(s.routing.lesson, undefined);
  assert.equal(s.routing.quiz, 'openai');
  assert.equal(s.models.openai?.text, undefined);
  assert.equal(s.enabled.gemini, undefined);
});

test('دمج الإعدادات لا يمحو القيم الأخرى ويسمح بمسح الافتراضي', () => {
  reset();
  updateSettings({ enabled: { openai: false }, models: { openai: { text: 'gpt-x' } }, defaultProvider: 'openai' });
  const s = updateSettings({ enabled: { gemini: false }, models: { openai: { image: 'img-1' } } });
  assert.equal(s.enabled.openai, false);
  assert.equal(s.enabled.gemini, false);
  assert.deepEqual(s.models.openai, { text: 'gpt-x', image: 'img-1' });
  assert.equal(s.defaultProvider, 'openai');
  assert.equal(updateSettings({ defaultProvider: null }).defaultProvider, undefined);
});

test('الإعدادات تُحفظ في القرص وتُستعاد', () => {
  const dir = reset();
  updateSettings({ routing: { quiz: 'openai' } });
  initProviderSettings(dir);
  assert.equal(publicStatus().settings.routing.quiz, 'openai');
  fs.writeFileSync(path.join(dir, 'provider-settings.json'), '{corrupt');
  initProviderSettings(dir);
  assert.deepEqual(publicStatus().settings.routing, {});
});

test('رمز المفاتيح الداخلي وتحليل الحمولة', () => {
  assert.ok(tokensEqual('abc', 'abc'));
  assert.ok(!tokensEqual('abc', 'abd') && !tokensEqual('abc', 'abcd'));
  const p = parseKeyPayload({ keys: { openai: { apiKey: 'k' }, openrouter: { apiKey: 'or-key' }, bogus: { apiKey: 'z' }, kling: { apiKey: 'a', secretKey: 's' } } });
  assert.deepEqual(Object.keys(p).sort(), ['kling', 'openai', 'openrouter']);
});

test('publicStatus لا يسرّب أي مفتاح', () => {
  reset();
  replaceRuntimeKeys({ openai: { apiKey: 'sk-SECRETSECRETSECRET1234' }, kling: { apiKey: 'AKSECRETVALUE1', secretKey: 'SKSECRETVALUE2' } });
  const json = JSON.stringify(publicStatus());
  assert.ok(!json.includes('SECRETSECRET') && !json.includes('AKSECRETVALUE1') && !json.includes('SKSECRETVALUE2'));
  const o = publicStatus().providers.find((p) => p.id === 'openai')!;
  assert.equal(o.configured, true);
  assert.equal(o.keySource, 'app');
});

test('Kling لا يُعدّ مهيأً بدون Secret Key', () => {
  reset();
  replaceRuntimeKeys({ kling: { apiKey: 'AK' } });
  assert.equal(publicStatus().providers.find((p) => p.id === 'kling')!.configured, false);
});

test('OpenAI: شكل الطلب وإرجاع JSON', async () => {
  reset();
  replaceRuntimeKeys({ openai: { apiKey: 'sk-test-key-123456' } });
  updateSettings({ routing: { quiz: 'openai' } });
  const calls = mockFetch(() => ({ json: { choices: [{ message: { content: '```json\n{"q":1}\n```' } }] } }));
  const r = await runText('quiz', { prompt: 'make', system: 'sys', jsonSchema: { type: 'OBJECT' } });
  assert.equal(r.provider, 'openai');
  assert.equal(r.text, '{"q":1}');
  assert.equal(calls[0].url, 'https://api.openai.com/v1/chat/completions');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer sk-test-key-123456');
  const body = JSON.parse(calls[0].init.body);
  assert.equal(body.response_format.type, 'json_object');
  assert.equal(body.messages[0].role, 'system');
  globalThis.fetch = realFetch;
});

test('Anthropic: ترويسات وصيغة الرسائل والصور', async () => {
  reset();
  replaceRuntimeKeys({ anthropic: { apiKey: 'sk-ant-test-123456789' } });
  updateSettings({ routing: { ocr: 'anthropic' } });
  const calls = mockFetch(() => ({ json: { content: [{ type: 'text', text: 'نص' }] } }));
  const r = await runText('ocr', { prompt: 'read', images: [{ mimeType: 'image/png', base64: 'QUJD' }] });
  assert.equal(r.text, 'نص');
  assert.equal(calls[0].init.headers['x-api-key'], 'sk-ant-test-123456789');
  assert.equal(calls[0].init.headers['anthropic-version'], '2023-06-01');
  const body = JSON.parse(calls[0].init.body);
  assert.equal(body.messages[0].content[0].type, 'image');
  assert.ok(body.max_tokens > 0);
  globalThis.fetch = realFetch;
});

test('Gemini: مفتاح في الترويسة لا في الرابط، وTTS يُغلَّف WAV', async () => {
  reset();
  replaceRuntimeKeys({ gemini: { apiKey: 'AIzaTestKeyTestKeyTestKey1234' } });
  updateSettings({ routing: { tts: 'gemini' } });
  const pcm = Buffer.alloc(48000).toString('base64');
  const calls = mockFetch(() => ({ json: { candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/L16;codec=pcm;rate=24000', data: pcm } }] } }] } }));
  const r = await runTts({ text: 'مرحبا', language: 'ar' });
  assert.equal(r.mimeType, 'audio/wav');
  assert.equal(wavDurationSec(r.buffer), 1);
  assert.ok(!calls[0].url.includes('AIza'));
  assert.equal(calls[0].init.headers['x-goog-api-key'], 'AIzaTestKeyTestKeyTestKey1234');
  globalThis.fetch = realFetch;
});

test('بديل تلقائي عند فشل المزود الأساسي', async () => {
  reset();
  replaceRuntimeKeys({ openai: { apiKey: 'sk-openai-key-123456' }, anthropic: { apiKey: 'sk-ant-key-1234567890' } });
  updateSettings({ routing: { lesson: 'openai' }, fallbacks: { lesson: ['anthropic'] } });
  mockFetch((c) => (c.url.includes('openai') ? { status: 401, json: {} } : { json: { content: [{ type: 'text', text: 'ok' }] } }));
  const r = await runText('lesson', { prompt: 'x' });
  assert.equal(r.provider, 'anthropic');
  const st = publicStatus().providers.find((p) => p.id === 'openai')!;
  assert.equal(st.failures, 1);
  globalThis.fetch = realFetch;
});

test('لا مزود مهيأ → NOT_CONFIGURED، والمزود المعطّل يُستبعد', async () => {
  reset();
  await assert.rejects(() => runText('lesson', { prompt: 'x' }), (e: any) => e.code === 'NOT_CONFIGURED');
  replaceRuntimeKeys({ openai: { apiKey: 'sk-openai-key-123456' } });
  assert.deepEqual(resolveChain('lesson'), ['openai']);
  updateSettings({ enabled: { openai: false } });
  assert.deepEqual(resolveChain('lesson'), []);
});

test('اختبار الاتصال يسجّل النجاح والفشل بدون كشف المفتاح', async () => {
  reset();
  replaceRuntimeKeys({ openai: { apiKey: 'sk-openai-key-123456' } });
  mockFetch(() => ({ json: { data: [{ id: 'm1' }, { id: 'm2' }] } }));
  const ok = await testProvider('openai');
  assert.equal(ok.ok, true);
  mockFetch(() => ({ status: 401, json: { error: 'bad sk-openai-key-123456' } }));
  const bad = await testProvider('openai');
  assert.equal(bad.ok, false);
  assert.equal(bad.code, 'INVALID_KEY');
  assert.ok(!JSON.stringify(publicStatus()).includes('sk-openai-key'));
  globalThis.fetch = realFetch;
});

test('فيديو: Runway يشترط صورة، Luma نص فقط، ومعرّف المهمة يحمل المزود', async () => {
  reset();
  replaceRuntimeKeys({ runway: { apiKey: 'key_runway_123456789012' } });
  updateSettings({ routing: { video: 'runway' } });
  await assert.rejects(() => startVideoJob({ prompt: 'x' }), (e: any) => e instanceof ProviderError && e.code === 'UNSUPPORTED');
  const calls = mockFetch((c) => (c.init.method === 'POST' ? { json: { id: 'task1' } } : { json: { status: 'SUCCEEDED', output: ['https://cdn.test/v.mp4'] } }));
  const job = await startVideoJob({ prompt: 'x', imageBase64: 'QUJD', aspectRatio: '16:9' });
  assert.equal(job.jobId, 'runway~task1');
  assert.equal(calls[0].init.headers['X-Runway-Version'], '2024-11-06');
  assert.equal(JSON.parse(calls[0].init.body).ratio, '1280:720');
  const st = await getVideoJob(job.jobId);
  assert.equal(st.state, 'succeeded');
  assert.equal(st.videoUrl, 'https://cdn.test/v.mp4');
  await assert.rejects(() => getVideoJob('bad'), (e: any) => e.code === 'BAD_REQUEST');
  await assert.rejects(() => getVideoJob('evil~x'), (e: any) => e.code === 'BAD_REQUEST');
  globalThis.fetch = realFetch;
});


test('OpenRouter: يكتشف النماذج ويرسل طلب OpenAI-compatible بالمفتاح', async () => {
  reset();
  replaceRuntimeKeys({ openrouter: { apiKey: 'or-test-secret-123456' } });
  updateSettings({ routing: { lesson: 'openrouter' } });
  const calls = mockFetch((call) => call.url.endsWith('/models')
    ? { json: { data: [{ id: 'provider/paid-model', name: 'Paid model' }, { id: 'provider/free-model:free', name: 'Free model' }] } }
    : { json: { choices: [{ message: { content: 'درس جاهز' } }] } });
  const models = await (await import('./adapters/openrouter')).openrouterAdapter.listModels!({ apiKey: 'or-test-secret-123456' });
  assert.equal(models[0].id, 'provider/free-model:free');
  const result = await runText('lesson', { prompt: 'اشرح' });
  assert.equal(result.provider, 'openrouter');
  assert.equal(result.text, 'درس جاهز');
  assert.equal(calls[1].url, 'https://openrouter.ai/api/v1/chat/completions');
  assert.equal(calls[1].init.headers.Authorization, 'Bearer or-test-secret-123456');
  globalThis.fetch = realFetch;
});

test('Ollama: يعمل عبر loopback دون مفتاح ولا يُفعّل تلقائيًا', async () => {
  reset();
  process.env.OLLAMA_BASE_URL = 'http://127.0.0.1:11434';
  const before = publicStatus().providers.find((provider) => provider.id === 'ollama')!;
  assert.equal(before.configured, true);
  assert.equal(before.keySource, 'local');
  assert.equal(before.enabled, false);
  updateSettings({ enabled: { ollama: true }, routing: { lesson: 'ollama' } });
  const calls = mockFetch((call) => call.url.endsWith('/api/tags')
    ? { json: { models: [{ name: 'qwen2.5:7b', details: { family: 'qwen' } }] } }
    : { json: { message: { content: 'إجابة محلية' } } });
  const tested = await testProvider('ollama');
  assert.equal(tested.ok, true);
  const result = await runText('lesson', { prompt: 'اشرح' });
  assert.equal(result.provider, 'ollama');
  assert.equal(result.text, 'إجابة محلية');
  assert.ok(calls.every((call) => call.url.startsWith('http://127.0.0.1:11434/')));
  globalThis.fetch = realFetch;
});

test('HTTP غير مشفر مسموح فقط لخادم Ollama المحلي', async () => {
  reset();
  mockFetch(() => ({ json: { models: [] } }));
  const response = await fetchProvider('http://127.0.0.1:11434/api/tags', {
    provider: 'ollama', retries: 0,
  });
  assert.deepEqual(response.json.models, []);
  await assert.rejects(
    () => fetchProvider('http://192.168.1.10:11434/api/tags', { provider: 'ollama', retries: 0 }),
    (error: any) => error.code === 'BAD_REQUEST'
  );
  globalThis.fetch = realFetch;
});

test('Ollama refuses non-loopback endpoints to prevent remote HTTP requests', async () => {
  reset();
  process.env.OLLAMA_BASE_URL = 'http://192.168.1.50:11434';
  const result = await testProvider('ollama');
  assert.equal(result.ok, false);
  assert.equal(result.code, 'BAD_REQUEST');
  reset();
});
