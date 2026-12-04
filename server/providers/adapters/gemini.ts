import { fetchProvider } from '../http';
import { parsePcmRate, pcm16ToWav } from '../audio';
import { ProviderError, type ProviderAdapter, type ProviderCredentials } from '../types';

const BASE = 'https://generativelanguage.googleapis.com/v1beta';
const h = (c: ProviderCredentials) => ({ 'x-goog-api-key': c.apiKey });
const call = (c: ProviderCredentials, path: string, body?: unknown, signal?: AbortSignal, timeoutMs?: number) =>
  fetchProvider(`${BASE}${path}`, { provider: 'gemini', headers: h(c), body, signal, secrets: [c.apiKey], timeoutMs });

export const geminiAdapter: ProviderAdapter = {
  meta: {
    id: 'gemini',
    name: 'Google Gemini',
    capabilities: ['text', 'vision', 'image', 'tts'],
    envKeys: ['GEMINI_API_KEY'],
    docsUrl: 'https://ai.google.dev/gemini-api/docs',
    billingNote: 'يوجد مستوى مجاني محدود؛ الاستخدام الأعلى يتطلب تفعيل الفوترة في Google AI Studio.',
    defaultModels: {
      text: 'gemini-2.5-flash',
      vision: 'gemini-2.5-flash',
      image: 'gemini-2.5-flash-image',
      tts: 'gemini-2.5-flash-preview-tts',
    },
  },

  async listModels(c, signal) {
    const r = await call(c, '/models?pageSize=200', undefined, signal);
    return (r.json?.models ?? []).map((m: any) => ({
      id: String(m.name).replace(/^models\//, ''),
      label: m.displayName,
    }));
  },

  async testConnection(c, signal) {
    const models = await geminiAdapter.listModels!(c, signal);
    return { detail: `${models.length} نموذجًا متاحًا` };
  },

  async generateText(c, model, r, signal) {
    const parts: any[] = [{ text: r.prompt }];
    for (const img of r.images ?? []) parts.push({ inlineData: { mimeType: img.mimeType, data: img.base64 } });
    const generationConfig: any = {};
    if (r.jsonSchema) {
      generationConfig.responseMimeType = 'application/json';
      generationConfig.responseSchema = r.jsonSchema;
    }
    if (r.maxTokens) generationConfig.maxOutputTokens = r.maxTokens;
    if (r.temperature !== undefined) generationConfig.temperature = r.temperature;
    const res = await call(
      c,
      `/models/${encodeURIComponent(model)}:generateContent`,
      {
        ...(r.system ? { systemInstruction: { parts: [{ text: r.system }] } } : {}),
        contents: [{ role: 'user', parts }],
        generationConfig,
      },
      signal,
      120_000
    );
    const text = (res.json?.candidates?.[0]?.content?.parts ?? [])
      .map((p: any) => p.text ?? '')
      .join('');
    if (!text) {
      const reason = res.json?.promptFeedback?.blockReason || res.json?.candidates?.[0]?.finishReason;
      throw new ProviderError('UPSTREAM', `لم يُرجع Gemini نصًا${reason ? ` (${reason})` : ''}.`, 502, 'gemini');
    }
    return text;
  },

  async generateImage(c, model, r, signal) {
    const res = await call(
      c,
      `/models/${encodeURIComponent(model)}:generateContent`,
      {
        contents: [{ role: 'user', parts: [{ text: r.prompt }] }],
        generationConfig: { responseModalities: ['IMAGE', 'TEXT'] },
      },
      signal,
      120_000
    );
    const part = (res.json?.candidates?.[0]?.content?.parts ?? []).find((p: any) => p.inlineData?.data);
    if (!part) throw new ProviderError('UPSTREAM', 'لم يُرجع Gemini صورة.', 502, 'gemini');
    return { mimeType: part.inlineData.mimeType || 'image/png', base64: part.inlineData.data };
  },

  async generateSpeech(c, model, r, signal) {
    const voice = r.voice && /^[A-Za-z]+$/.test(r.voice) ? r.voice : 'Kore';
    const res = await call(
      c,
      `/models/${encodeURIComponent(model)}:generateContent`,
      {
        contents: [{ role: 'user', parts: [{ text: r.text }] }],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } },
        },
      },
      signal,
      120_000
    );
    const part = (res.json?.candidates?.[0]?.content?.parts ?? []).find((p: any) => p.inlineData?.data);
    if (!part) throw new ProviderError('UPSTREAM', 'لم يُرجع Gemini بيانات صوتية.', 502, 'gemini');
    const pcm = Buffer.from(part.inlineData.data, 'base64');
    const mime: string = part.inlineData.mimeType || '';
    if (/wav|mpeg|mp3/i.test(mime)) return { buffer: pcm, mimeType: mime };
    return { buffer: pcm16ToWav(pcm, parsePcmRate(mime)), mimeType: 'audio/wav' };
  },
};
