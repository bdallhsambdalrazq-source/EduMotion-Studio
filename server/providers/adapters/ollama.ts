import { fetchProvider } from '../http';
import { extractJsonText, toJsonSchema } from '../audio';
import { ProviderError, type ProviderAdapter, type ProviderCredentials } from '../types';

function baseUrl(): string {
  const configured = process.env.OLLAMA_BASE_URL?.trim() || 'http://127.0.0.1:11434';
  let url: URL;
  try { url = new URL(configured); } catch {
    throw new ProviderError('BAD_REQUEST', 'OLLAMA_BASE_URL ليس رابطًا صالحًا.', 400, 'ollama');
  }
  if (url.protocol !== 'http:' || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
    throw new ProviderError('BAD_REQUEST', 'Ollama مسموح به محليًا فقط عبر localhost أو loopback.', 400, 'ollama');
  }
  return url.toString().replace(/\/+$/, '');
}

function ensureLocal(c: ProviderCredentials): void {
  if (c.apiKey !== 'local') throw new ProviderError('NOT_CONFIGURED', 'Ollama المحلي غير مهيأ.', 503, 'ollama');
}

export const ollamaAdapter: ProviderAdapter = {
  meta: {
    id: 'ollama',
    name: 'Ollama (Local / Offline)',
    capabilities: ['text', 'vision'],
    envKeys: [],
    docsUrl: 'https://ollama.com/',
    billingNote: 'تشغيل محلي مجاني بعد تنزيل Ollama والنموذج. لا يحتاج مفتاح API أو إنترنت أثناء الاستخدام، لكنه يحتاج مساحة وذاكرة RAM/VRAM مناسبة.',
    defaultModels: { text: 'llama3.2', vision: 'llava' },
  },

  async listModels(c, signal) {
    ensureLocal(c);
    const response = await fetchProvider(`${baseUrl()}/api/tags`, { provider: 'ollama', signal, timeoutMs: 15_000, retries: 0 });
    return (response.json?.models ?? []).map((model: any) => ({
      id: String(model.name ?? model.model ?? ''),
      label: typeof model.details?.family === 'string' ? `${model.name} · ${model.details.family}` : String(model.name ?? model.model ?? ''),
    })).filter((model: { id: string }) => model.id.length > 0);
  },

  async testConnection(c, signal) {
    const models = await ollamaAdapter.listModels!(c, signal);
    return { detail: models.length ? `${models.length} نموذجًا محليًا مثبتًا` : 'Ollama يعمل؛ لم يتم تنزيل أي نموذج بعد' };
  },

  async generateText(c, model, request, signal) {
    ensureLocal(c);
    const wantsJson = Boolean(request.jsonSchema);
    const prompt = wantsJson
      ? `${request.prompt}\n\nReturn ONLY valid JSON matching this JSON Schema:\n${JSON.stringify(toJsonSchema(request.jsonSchema))}`
      : request.prompt;
    const userMessage: any = { role: 'user', content: prompt };
    if (request.images?.length) userMessage.images = request.images.map((image) => image.base64);
    const response = await fetchProvider(`${baseUrl()}/api/chat`, {
      provider: 'ollama',
      body: {
        model,
        messages: [
          ...(request.system ? [{ role: 'system', content: request.system }] : []),
          userMessage,
        ],
        stream: false,
        ...(wantsJson ? { format: 'json' } : {}),
        options: {
          ...(request.maxTokens ? { num_predict: request.maxTokens } : {}),
          ...(request.temperature !== undefined ? { temperature: request.temperature } : {}),
        },
      },
      signal,
      timeoutMs: 300_000,
      retries: 0,
    });
    const text = response.json?.message?.content;
    if (typeof text !== 'string' || !text.trim()) throw new ProviderError('UPSTREAM', 'لم يُرجع Ollama نصًا.', 502, 'ollama');
    return wantsJson ? extractJsonText(text) : text;
  },
};
