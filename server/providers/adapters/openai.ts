import { fetchProvider } from '../http';
import { extractJsonText, toJsonSchema } from '../audio';
import { ProviderError, type ProviderAdapter, type ProviderCredentials } from '../types';

function getOpenAiBaseUrl(): string {
  const raw = (process.env.OPENAI_COMPAT_BASE_URL || process.env.OPENAI_BASE_URL || '').trim();
  if (!raw) return 'https://api.openai.com/v1';
  try {
    const parsed = new URL(raw);
    if (!['http:', 'https:'].includes(parsed.protocol)) return 'https://api.openai.com/v1';
    if (parsed.hostname === '169.254.169.254' || parsed.hostname === 'metadata.google.internal') {
      return 'https://api.openai.com/v1';
    }
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return 'https://api.openai.com/v1';
  }
}
const hdr = (c: ProviderCredentials) => ({ Authorization: `Bearer ${c.apiKey}` });

export const openaiAdapter: ProviderAdapter = {
  meta: {
    id: 'openai',
    name: 'OpenAI',
    capabilities: ['text', 'vision', 'image', 'tts'],
    envKeys: ['OPENAI_API_KEY'],
    docsUrl: 'https://platform.openai.com/docs',
    billingNote: 'واجهة API منفصلة عن اشتراك ChatGPT وتتطلب رصيدًا/فوترة في platform.openai.com.',
    defaultModels: { text: 'gpt-4.1', vision: 'gpt-4.1', image: 'gpt-image-1', tts: 'gpt-4o-mini-tts' },
  },

  async listModels(c, signal) {
    const r = await fetchProvider(`${getOpenAiBaseUrl()}/models`, { provider: 'openai', headers: hdr(c), signal, secrets: [c.apiKey] });
    return (r.json?.data ?? []).map((m: any) => ({ id: String(m.id) })).sort((a: any, b: any) => a.id.localeCompare(b.id));
  },

  async testConnection(c, signal) {
    const models = await openaiAdapter.listModels!(c, signal);
    return { detail: `${models.length} نموذجًا متاحًا` };
  },

  async generateText(c, model, r, signal) {
    const wantsJson = Boolean(r.jsonSchema);
    const userText = wantsJson
      ? `${r.prompt}\n\nReturn ONLY valid JSON matching this JSON Schema:\n${JSON.stringify(toJsonSchema(r.jsonSchema))}`
      : r.prompt;
    const content: any[] = [{ type: 'text', text: userText }];
    for (const img of r.images ?? [])
      content.push({ type: 'image_url', image_url: { url: `data:${img.mimeType};base64,${img.base64}` } });
    const body: any = {
      model,
      messages: [
        ...(r.system ? [{ role: 'system', content: r.system }] : []),
        { role: 'user', content },
      ],
    };
    if (wantsJson) body.response_format = { type: 'json_object' };
    if (r.maxTokens) body.max_completion_tokens = r.maxTokens;
    const res = await fetchProvider(`${getOpenAiBaseUrl()}/chat/completions`, {
      provider: 'openai', headers: hdr(c), body, signal, secrets: [c.apiKey], timeoutMs: 120_000,
    });
    const text = res.json?.choices?.[0]?.message?.content;
    if (!text) throw new ProviderError('UPSTREAM', 'لم يُرجع OpenAI نصًا.', 502, 'openai');
    return wantsJson ? extractJsonText(text) : text;
  },

  async generateImage(c, model, r, signal) {
    const res = await fetchProvider(`${getOpenAiBaseUrl()}/images/generations`, {
      provider: 'openai', headers: hdr(c), signal, secrets: [c.apiKey], timeoutMs: 180_000,
      body: { model, prompt: r.prompt, size: r.size || '1024x1024', n: 1 },
    });
    const item = res.json?.data?.[0];
    if (item?.b64_json) return { mimeType: 'image/png', base64: item.b64_json };
    if (item?.url) {
      const img = await fetchProvider(item.url, { provider: 'openai', raw: true, signal });
      return { mimeType: img.contentType || 'image/png', base64: img.buffer!.toString('base64') };
    }
    throw new ProviderError('UPSTREAM', 'لم يُرجع OpenAI صورة.', 502, 'openai');
  },

  async generateSpeech(c, model, r, signal) {
    const res = await fetchProvider(`${getOpenAiBaseUrl()}/audio/speech`, {
      provider: 'openai', headers: hdr(c), signal, secrets: [c.apiKey], timeoutMs: 120_000, raw: true,
      body: {
        model,
        input: r.text,
        voice: r.voice || 'alloy',
        response_format: 'mp3',
        ...(model.startsWith('gpt-4o')
          ? { instructions: r.language === 'ar' ? 'Speak clear, warm Modern Standard Arabic like an educational narrator.' : 'Speak clearly like an educational narrator.' }
          : {}),
      },
    });
    return { buffer: res.buffer!, mimeType: 'audio/mpeg' };
  },
};
