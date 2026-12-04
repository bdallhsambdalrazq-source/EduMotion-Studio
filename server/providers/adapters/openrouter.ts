import { fetchProvider } from '../http';
import { extractJsonText, toJsonSchema } from '../audio';
import { ProviderError, type ProviderAdapter, type ProviderCredentials } from '../types';

const BASE = 'https://openrouter.ai/api/v1';
const headers = (c: ProviderCredentials) => ({
  Authorization: `Bearer ${c.apiKey}`,
  'HTTP-Referer': 'https://edumotion.studio',
  'X-Title': 'EduMotion Studio',
});

export const openrouterAdapter: ProviderAdapter = {
  meta: {
    id: 'openrouter',
    name: 'OpenRouter',
    capabilities: ['text', 'vision'],
    envKeys: ['OPENROUTER_API_KEY'],
    docsUrl: 'https://openrouter.ai/docs',
    billingNote: 'يضم نماذج مجانية وأخرى مدفوعة؛ توافر النماذج وحدودها يتغير. اختر النماذج ذات علامة :free من قائمة النماذج وراجع لوحة الاستخدام.',
    defaultModels: { text: 'openrouter/free', vision: 'openrouter/free' },
  },

  async listModels(c, signal) {
    const response = await fetchProvider(`${BASE}/models`, {
      provider: 'openrouter', headers: headers(c), signal, secrets: [c.apiKey], timeoutMs: 45_000,
    });
    const models = (response.json?.data ?? []).map((model: any) => ({
      id: String(model.id ?? ''),
      label: typeof model.name === 'string' ? model.name : String(model.id ?? ''),
    })).filter((model: { id: string }) => model.id.length > 0);
    return models.sort((a: { id: string }, b: { id: string }) => Number(!a.id.endsWith(':free')) - Number(!b.id.endsWith(':free')) || a.id.localeCompare(b.id)).slice(0, 500);
  },

  async testConnection(c, signal) {
    const models = await openrouterAdapter.listModels!(c, signal);
    return { detail: `${models.length} نموذجًا متاحًا؛ قد تتطلب بعض النماذج رصيدًا` };
  },

  async generateText(c, model, request, signal) {
    const wantsJson = Boolean(request.jsonSchema);
    const prompt = wantsJson
      ? `${request.prompt}\n\nReturn ONLY valid JSON matching this JSON Schema:\n${JSON.stringify(toJsonSchema(request.jsonSchema))}`
      : request.prompt;
    const content: any[] = [{ type: 'text', text: prompt }];
    for (const image of request.images ?? []) {
      content.push({ type: 'image_url', image_url: { url: `data:${image.mimeType};base64,${image.base64}` } });
    }
    const body: any = {
      model,
      messages: [
        ...(request.system ? [{ role: 'system', content: request.system }] : []),
        { role: 'user', content },
      ],
      ...(request.maxTokens ? { max_tokens: request.maxTokens } : {}),
      ...(request.temperature !== undefined ? { temperature: request.temperature } : {}),
      ...(wantsJson ? { response_format: { type: 'json_object' } } : {}),
    };
    const response = await fetchProvider(`${BASE}/chat/completions`, {
      provider: 'openrouter', headers: headers(c), body, signal, secrets: [c.apiKey], timeoutMs: 120_000,
    });
    const text = response.json?.choices?.[0]?.message?.content;
    if (typeof text !== 'string' || !text.trim()) {
      throw new ProviderError('UPSTREAM', 'لم يُرجع OpenRouter نصًا.', 502, 'openrouter');
    }
    return wantsJson ? extractJsonText(text) : text;
  },
};
