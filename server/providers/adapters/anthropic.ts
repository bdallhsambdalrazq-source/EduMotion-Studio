import { fetchProvider } from '../http';
import { extractJsonText, toJsonSchema } from '../audio';
import { ProviderError, type ProviderAdapter, type ProviderCredentials } from '../types';

const BASE = 'https://api.anthropic.com/v1';
const hdr = (c: ProviderCredentials) => ({ 'x-api-key': c.apiKey, 'anthropic-version': '2023-06-01' });

export const anthropicAdapter: ProviderAdapter = {
  meta: {
    id: 'anthropic',
    name: 'Anthropic Claude',
    capabilities: ['text', 'vision'],
    envKeys: ['ANTHROPIC_API_KEY'],
    docsUrl: 'https://docs.claude.com',
    billingNote: 'واجهة API منفصلة عن اشتراك Claude.ai وتتطلب رصيدًا في console.anthropic.com.',
    defaultModels: { text: 'claude-sonnet-5-5', vision: 'claude-sonnet-5-5' },
  },

  async listModels(c, signal) {
    const r = await fetchProvider(`${BASE}/models?limit=100`, { provider: 'anthropic', headers: hdr(c), signal, secrets: [c.apiKey] });
    return (r.json?.data ?? []).map((m: any) => ({ id: String(m.id), label: m.display_name }));
  },

  async testConnection(c, signal) {
    const models = await anthropicAdapter.listModels!(c, signal);
    return { detail: `${models.length} نموذجًا متاحًا` };
  },

  async generateText(c, model, r, signal) {
    const wantsJson = Boolean(r.jsonSchema);
    const userText = wantsJson
      ? `${r.prompt}\n\nReturn ONLY valid JSON (no markdown fences, no commentary) matching this JSON Schema:\n${JSON.stringify(toJsonSchema(r.jsonSchema))}`
      : r.prompt;
    const content: any[] = [];
    for (const img of r.images ?? [])
      content.push({ type: 'image', source: { type: 'base64', media_type: img.mimeType, data: img.base64 } });
    content.push({ type: 'text', text: userText });
    const res = await fetchProvider(`${BASE}/messages`, {
      provider: 'anthropic', headers: hdr(c), signal, secrets: [c.apiKey], timeoutMs: 180_000,
      body: {
        model,
        max_tokens: r.maxTokens ?? 8192,
        ...(r.system ? { system: r.system } : {}),
        ...(r.temperature !== undefined ? { temperature: r.temperature } : {}),
        messages: [{ role: 'user', content }],
      },
    });
    const text = (res.json?.content ?? []).filter((b: any) => b.type === 'text').map((b: any) => b.text).join('');
    if (!text) throw new ProviderError('UPSTREAM', 'لم يُرجع Claude نصًا.', 502, 'anthropic');
    return wantsJson ? extractJsonText(text) : text;
  },
};
