import { fetchProvider } from '../http';
import { ProviderError, type ProviderAdapter, type ProviderCredentials, type VideoJobStatus } from '../types';

const BASE = 'https://api.dev.runwayml.com/v1';
const hdr = (c: ProviderCredentials) => ({ Authorization: `Bearer ${c.apiKey}`, 'X-Runway-Version': '2024-11-06' });
const RATIOS: Record<string, string> = { '16:9': '1280:720', '9:16': '720:1280', '1:1': '960:960' };

export const runwayAdapter: ProviderAdapter = {
  meta: {
    id: 'runway',
    name: 'Runway',
    capabilities: ['video'],
    envKeys: ['RUNWAYML_API_SECRET', 'RUNWAY_API_KEY'],
    docsUrl: 'https://docs.dev.runwayml.com',
    billingNote: 'تتطلب حساب مطورين في dev.runwayml.com ورصيد Credits مدفوعًا. تحتاج النماذج المدعومة هنا إلى صورة بداية.',
    defaultModels: { video: 'gen4_turbo' },
  },

  async listModels() {
    return [
      { id: 'gen4_turbo', label: 'Gen-4 Turbo (Image → Video)' },
      { id: 'gen3a_turbo', label: 'Gen-3 Alpha Turbo (Image → Video)' },
    ];
  },

  async testConnection(c, signal) {
    const r = await fetchProvider(`${BASE}/organization`, { provider: 'runway', headers: hdr(c), signal, secrets: [c.apiKey] });
    const credits = r.json?.creditBalance;
    return { detail: credits !== undefined ? `رصيد: ${credits} Credits` : 'اتصال ناجح' };
  },

  async startVideo(c, model, r, signal) {
    if (!r.imageBase64) {
      throw new ProviderError('UNSUPPORTED', 'Runway (image_to_video) يحتاج صورة بداية. ولّد صورة أو ارفع صورة أولًا.', 400, 'runway');
    }
    const res = await fetchProvider(`${BASE}/image_to_video`, {
      provider: 'runway', headers: hdr(c), signal, secrets: [c.apiKey],
      body: {
        model,
        promptImage: `data:${r.imageMimeType || 'image/png'};base64,${r.imageBase64}`,
        promptText: r.prompt.slice(0, 1000),
        ratio: RATIOS[r.aspectRatio || '16:9'],
        duration: r.durationSec && r.durationSec >= 8 ? 10 : 5,
      },
    });
    if (!res.json?.id) throw new ProviderError('UPSTREAM', 'لم يُرجع Runway معرّف مهمة.', 502, 'runway');
    return { taskId: String(res.json.id) };
  },

  async getVideo(c, _model, taskId, signal): Promise<VideoJobStatus> {
    const res = await fetchProvider(`${BASE}/tasks/${encodeURIComponent(taskId)}`, { provider: 'runway', headers: hdr(c), signal, secrets: [c.apiKey] });
    const s = String(res.json?.status || '').toUpperCase();
    if (s === 'SUCCEEDED') return { state: 'succeeded', progress: 1, videoUrl: res.json?.output?.[0] };
    if (s === 'FAILED' || s === 'CANCELLED') return { state: 'failed', error: String(res.json?.failure || 'فشل التوليد') };
    return { state: s === 'RUNNING' ? 'running' : 'pending', progress: typeof res.json?.progress === 'number' ? res.json.progress : undefined };
  },
};
