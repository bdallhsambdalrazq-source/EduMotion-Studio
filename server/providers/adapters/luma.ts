import { fetchProvider } from '../http';
import { ProviderError, type ProviderAdapter, type ProviderCredentials, type VideoJobStatus } from '../types';

const BASE = 'https://api.lumalabs.ai/dream-machine/v1';
const hdr = (c: ProviderCredentials) => ({ Authorization: `Bearer ${c.apiKey}`, Accept: 'application/json' });

export const lumaAdapter: ProviderAdapter = {
  meta: {
    id: 'luma',
    name: 'Luma Dream Machine',
    capabilities: ['video'],
    envKeys: ['LUMA_API_KEY'],
    docsUrl: 'https://docs.lumalabs.ai',
    billingNote: 'تتطلب مفتاح API وفوترة من لوحة Luma API. الإدخال من صورة يحتاج رابط صورة عامًا ولا يُدعم هنا (نص → فيديو فقط).',
    defaultModels: { video: 'ray-2' },
  },

  async listModels() {
    return [
      { id: 'ray-2', label: 'Luma Ray 2' },
      { id: 'ray-flash-2', label: 'Luma Ray Flash 2' },
    ];
  },

  async testConnection(c, signal) {
    await fetchProvider(`${BASE}/generations?limit=1`, { provider: 'luma', headers: hdr(c), signal, secrets: [c.apiKey] });
    return { detail: 'اتصال ناجح' };
  },

  async startVideo(c, model, r, signal) {
    const res = await fetchProvider(`${BASE}/generations`, {
      provider: 'luma', headers: hdr(c), signal, secrets: [c.apiKey],
      body: {
        prompt: r.prompt,
        model,
        aspect_ratio: r.aspectRatio || '16:9',
        duration: r.durationSec && r.durationSec >= 8 ? '9s' : '5s',
      },
    });
    if (!res.json?.id) throw new ProviderError('UPSTREAM', 'لم يُرجع Luma معرّف مهمة.', 502, 'luma');
    return { taskId: String(res.json.id) };
  },

  async getVideo(c, _m, taskId, signal): Promise<VideoJobStatus> {
    const res = await fetchProvider(`${BASE}/generations/${encodeURIComponent(taskId)}`, { provider: 'luma', headers: hdr(c), signal, secrets: [c.apiKey] });
    const s = String(res.json?.state || '');
    if (s === 'completed') return { state: 'succeeded', progress: 1, videoUrl: res.json?.assets?.video };
    if (s === 'failed') return { state: 'failed', error: String(res.json?.failure_reason || 'فشل التوليد') };
    return { state: s === 'dreaming' ? 'running' : 'pending' };
  },
};
