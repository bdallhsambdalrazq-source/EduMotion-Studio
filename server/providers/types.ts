export type ProviderId =
  | 'gemini'
  | 'openai'
  | 'anthropic'
  | 'elevenlabs'
  | 'runway'
  | 'luma'
  | 'kling'
  | 'openrouter'
  | 'ollama';

export type Capability = 'text' | 'vision' | 'image' | 'video' | 'tts';

/** المهام التي يختار لها المستخدم مزودًا مستقلًا. */
export type ProviderTask =
  | 'lesson' // تحليل المذكرات وفهم الدروس والتلخيص
  | 'script' // السيناريوهات والتحريك
  | 'quiz' // الأسئلة والاختبارات
  | 'ocr' // استخراج النص من الصور
  | 'tutor' // معلم المذكرات والشرح
  | 'image' // توليد الصور
  | 'video' // توليد الفيديو
  | 'tts'; // التعليق الصوتي

export const ALL_TASKS: ProviderTask[] = [
  'lesson',
  'script',
  'quiz',
  'ocr',
  'tutor',
  'image',
  'video',
  'tts',
];

export const TASK_CAPABILITY: Record<ProviderTask, Capability> = {
  lesson: 'text',
  script: 'text',
  quiz: 'text',
  ocr: 'vision',
  tutor: 'text',
  image: 'image',
  video: 'video',
  tts: 'tts',
};

export interface ProviderCredentials {
  /** المفتاح الأساسي (API Key أو Access Key). */
  apiKey: string;
  /** يستخدم مع Kling فقط (Secret Key). */
  secretKey?: string;
}

export interface ProviderMeta {
  id: ProviderId;
  name: string;
  capabilities: Capability[];
  /** متغيرات البيئة المقبولة كبديل للمفتاح (وضع التطوير فقط). */
  envKeys: string[];
  needsSecretKey?: boolean;
  docsUrl: string;
  /** هل يحتاج حسابًا مدفوعًا/رصيدًا بحسب وثائق المزود. */
  billingNote: string;
  defaultModels: Partial<Record<Capability, string>>;
}

export interface ImageInput {
  mimeType: string;
  base64: string;
}

export interface TextRequest {
  system?: string;
  prompt: string;
  images?: ImageInput[];
  /** JSON Schema مبسط يُطلب الالتزام به. */
  jsonSchema?: unknown;
  maxTokens?: number;
  temperature?: number;
}

export interface TextResult {
  text: string;
  provider: ProviderId;
  model: string;
}

export interface ImageRequest {
  prompt: string;
  size?: string;
}
export interface ImageResult {
  mimeType: string;
  base64: string;
  provider: ProviderId;
  model: string;
}

export interface TtsRequest {
  text: string;
  language: 'ar' | 'en';
  voice?: string;
}
export interface TtsResult {
  /** صوت جاهز للحفظ. */
  buffer: Buffer;
  mimeType: string;
  provider: ProviderId;
  model: string;
}

export interface VideoRequest {
  prompt: string;
  imageBase64?: string;
  imageMimeType?: string;
  durationSec?: number;
  aspectRatio?: '16:9' | '9:16' | '1:1';
}
export interface VideoJobStatus {
  state: 'pending' | 'running' | 'succeeded' | 'failed';
  progress?: number;
  videoUrl?: string;
  error?: string;
}

export interface ModelInfo {
  id: string;
  label?: string;
}

export interface ProviderAdapter {
  meta: ProviderMeta;
  listModels?(c: ProviderCredentials, signal?: AbortSignal): Promise<ModelInfo[]>;
  /** اختبار اتصال حقيقي منخفض التكلفة. */
  testConnection(c: ProviderCredentials, signal?: AbortSignal): Promise<{ detail?: string }>;
  generateText?(c: ProviderCredentials, model: string, r: TextRequest, signal?: AbortSignal): Promise<string>;
  generateImage?(c: ProviderCredentials, model: string, r: ImageRequest, signal?: AbortSignal): Promise<Omit<ImageResult, 'provider' | 'model'>>;
  generateSpeech?(c: ProviderCredentials, model: string, r: TtsRequest, signal?: AbortSignal): Promise<Omit<TtsResult, 'provider' | 'model'>>;
  startVideo?(c: ProviderCredentials, model: string, r: VideoRequest, signal?: AbortSignal): Promise<{ taskId: string }>;
  getVideo?(c: ProviderCredentials, model: string, taskId: string, signal?: AbortSignal): Promise<VideoJobStatus>;
}

export type ProviderErrorCode =
  | 'NOT_CONFIGURED'
  | 'INVALID_KEY'
  | 'FORBIDDEN'
  | 'RATE_LIMITED'
  | 'QUOTA_OR_BILLING'
  | 'BAD_REQUEST'
  | 'TIMEOUT'
  | 'NETWORK'
  | 'UPSTREAM'
  | 'UNSUPPORTED'
  | 'ALL_PROVIDERS_FAILED';

export class ProviderError extends Error {
  constructor(
    public readonly code: ProviderErrorCode,
    message: string,
    public readonly status: number = 502,
    public readonly provider?: ProviderId,
    public readonly retryable: boolean = false
  ) {
    super(message);
    this.name = 'ProviderError';
  }
}

export interface ProviderSettingsFile {
  version: 1;
  /** تفعيل/تعطيل كل مزود. */
  enabled: Partial<Record<ProviderId, boolean>>;
  /** النموذج المختار لكل (مزود، قدرة). */
  models: Partial<Record<ProviderId, Partial<Record<Capability, string>>>>;
  /** المزود الأساسي لكل مهمة. */
  routing: Partial<Record<ProviderTask, ProviderId>>;
  /** ترتيب البدائل عند الفشل (يُجرَّب بعد الأساسي). */
  fallbacks: Partial<Record<ProviderTask, ProviderId[]>>;
  /** مزود افتراضي عام للمهام غير المحددة. */
  defaultProvider?: ProviderId;
}
