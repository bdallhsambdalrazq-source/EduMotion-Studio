import { fetchProvider } from '../http';
import { ProviderError, type ProviderAdapter, type ProviderCredentials } from '../types';

const BASE = 'https://api.elevenlabs.io/v1';
const hdr = (c: ProviderCredentials) => ({ 'xi-api-key': c.apiKey });

export const elevenlabsAdapter: ProviderAdapter = {
  meta: {
    id: 'elevenlabs',
    name: 'ElevenLabs (TTS)',
    capabilities: ['tts'],
    envKeys: ['ELEVENLABS_API_KEY'],
    docsUrl: 'https://elevenlabs.io/docs',
    billingNote: 'يوجد مستوى مجاني محدود؛ بعض الأصوات ومعدلات الاستخدام تتطلب اشتراكًا مدفوعًا.',
    defaultModels: { tts: 'eleven_multilingual_v2' },
  },

  async listModels(c, signal) {
    const r = await fetchProvider(`${BASE}/models`, { provider: 'elevenlabs', headers: hdr(c), signal, secrets: [c.apiKey] });
    return (Array.isArray(r.json) ? r.json : [])
      .filter((m: any) => m.can_do_text_to_speech !== false)
      .map((m: any) => ({ id: String(m.model_id), label: m.name }));
  },

  async testConnection(c, signal) {
    const models = await elevenlabsAdapter.listModels!(c, signal);
    return { detail: `${models.length} نموذج صوتي` };
  },

  async generateSpeech(c, model, r, signal) {
    let voiceId = r.voice && /^[A-Za-z0-9]{10,40}$/.test(r.voice) ? r.voice : '';
    if (!voiceId) {
      const v = await fetchProvider(`${BASE}/voices`, { provider: 'elevenlabs', headers: hdr(c), signal, secrets: [c.apiKey] });
      voiceId = v.json?.voices?.[0]?.voice_id;
      if (!voiceId) throw new ProviderError('BAD_REQUEST', 'لا توجد أصوات متاحة في حساب ElevenLabs.', 400, 'elevenlabs');
    }
    const res = await fetchProvider(
      `${BASE}/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`,
      {
        provider: 'elevenlabs', headers: hdr(c), signal, secrets: [c.apiKey], timeoutMs: 120_000, raw: true,
        body: { text: r.text, model_id: model, language_code: r.language },
      }
    );
    return { buffer: res.buffer!, mimeType: 'audio/mpeg' };
  },
};
