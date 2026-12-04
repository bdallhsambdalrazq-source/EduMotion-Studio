import { createHmac } from 'node:crypto';
import { fetchProvider } from '../http';
import { ProviderError, type ProviderAdapter, type ProviderCredentials, type VideoJobStatus } from '../types';

const base = () => process.env.EDUMOTION_KLING_BASE_URL?.replace(/\/+$/, '') || 'https://api.klingai.com';

const b64url = (b: Buffer | string) =>
  Buffer.from(b).toString('base64').replace(/=+$/g, '').replace(/\+/g, '-').replace(/\//g, '_');

/** JWT بخوارزمية HS256 كما تشترط وثائق Kling: iss = Access Key، التوقيع بـ Secret Key. */
export function klingToken(accessKey: string, secretKey: string, nowSec = Math.floor(Date.now() / 1000)): string {
  const head = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64url(JSON.stringify({ iss: accessKey, exp: nowSec + 1800, nbf: nowSec - 5 }));
  const sig = b64url(createHmac('sha256', secretKey).update(`${head}.${body}`).digest());
  return `${head}.${body}.${sig}`;
}

function auth(c: ProviderCredentials) {
  if (!c.secretKey) throw new ProviderError('NOT_CONFIGURED', 'Kling يحتاج Access Key و Secret Key معًا.', 503, 'kling');
  return { Authorization: `Bearer ${klingToken(c.apiKey, c.secretKey)}` };
}
const secrets = (c: ProviderCredentials) => [c.apiKey, c.secretKey || ''];

export const klingAdapter: ProviderAdapter = {
  meta: {
    id: 'kling',
    name: 'Kling AI',
    capabilities: ['video'],
    envKeys: ['KLING_ACCESS_KEY'],
    needsSecretKey: true,
    docsUrl: 'https://app.klingai.com/global/dev/document-api',
    billingNote: 'تتطلب حزمة موارد مدفوعة في بوابة مطوري Kling. نطاق الخدمة قد يختلف بحسب المنطقة (يمكن ضبط EDUMOTION_KLING_BASE_URL). لم تُختبر على حساب حي.',
    defaultModels: { video: 'kling-v1-6' },
  },

  async listModels() {
    return [
      { id: 'kling-v1-6', label: 'Kling v1.6' },
      { id: 'kling-v1-5', label: 'Kling v1.5' },
      { id: 'kling-v2-master', label: 'Kling v2 Master' },
    ];
  },

  async testConnection(c, signal) {
    await fetchProvider(`${base()}/v1/videos/text2video?pageNum=1&pageSize=1`, { provider: 'kling', headers: auth(c), signal, secrets: secrets(c) });
    return { detail: 'اتصال ناجح' };
  },

  async startVideo(c, model, r, signal) {
    const withImage = Boolean(r.imageBase64);
    const res = await fetchProvider(`${base()}/v1/videos/${withImage ? 'image2video' : 'text2video'}`, {
      provider: 'kling', headers: auth(c), signal, secrets: secrets(c),
      body: {
        model_name: model,
        prompt: r.prompt,
        duration: r.durationSec && r.durationSec >= 8 ? '10' : '5',
        aspect_ratio: r.aspectRatio || '16:9',
        mode: 'std',
        ...(withImage ? { image: r.imageBase64 } : {}),
      },
    });
    const id = res.json?.data?.task_id;
    if (res.json?.code !== 0 || !id) {
      throw new ProviderError('UPSTREAM', `رفض Kling الطلب: ${String(res.json?.message || 'خطأ غير معروف').slice(0, 200)}`, 502, 'kling');
    }
    return { taskId: `${withImage ? 'i' : 't'}:${id}` };
  },

  async getVideo(c, _m, taskId, signal): Promise<VideoJobStatus> {
    const [kind, id] = taskId.split(':');
    const res = await fetchProvider(`${base()}/v1/videos/${kind === 'i' ? 'image2video' : 'text2video'}/${encodeURIComponent(id)}`, {
      provider: 'kling', headers: auth(c), signal, secrets: secrets(c),
    });
    const s = String(res.json?.data?.task_status || '');
    if (s === 'succeed') return { state: 'succeeded', progress: 1, videoUrl: res.json?.data?.task_result?.videos?.[0]?.url };
    if (s === 'failed') return { state: 'failed', error: String(res.json?.data?.task_status_msg || 'فشل التوليد') };
    return { state: s === 'processing' ? 'running' : 'pending' };
  },
};
