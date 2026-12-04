import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, KeyRound, Loader2, PlugZap, RefreshCw, Trash2, XCircle } from 'lucide-react';
import type {
  AppLanguage,
  ProviderCapabilityUi,
  ProviderIdUi,
  ProviderStatusUi,
  ProviderTaskUi,
  ProvidersOverview,
} from '../types/studio';
import {
  fetchProviderModels,
  fetchProviders,
  saveProviderSettings,
  testProviderConnection,
} from '../services/api';

interface Props {
  language: AppLanguage;
}

const TASK_LABELS: Record<ProviderTaskUi, { ar: string; en: string }> = {
  lesson: { ar: 'تحليل المذكرات والدروس والتلخيص', en: 'Lesson analysis & summaries' },
  script: { ar: 'السيناريوهات والتحريك والشخصيات', en: 'Scripts, animation & characters' },
  quiz: { ar: 'الأسئلة والاختبارات', en: 'Questions & quizzes' },
  ocr: { ar: 'OCR واستخراج النص من الصور', en: 'OCR / image text extraction' },
  tutor: { ar: 'معلم المذكرات والشرح', en: 'Workbook tutor & explanations' },
  image: { ar: 'توليد الصور', en: 'Image generation' },
  video: { ar: 'توليد الفيديو', en: 'Video generation' },
  tts: { ar: 'التعليق الصوتي', en: 'Voice-over (TTS)' },
};

const CAP_LABELS: Record<ProviderCapabilityUi, { ar: string; en: string }> = {
  text: { ar: 'نصوص', en: 'Text' },
  vision: { ar: 'رؤية/OCR', en: 'Vision/OCR' },
  image: { ar: 'صور', en: 'Images' },
  video: { ar: 'فيديو', en: 'Video' },
  tts: { ar: 'صوت', en: 'Speech' },
};

const inputCls =
  'w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-600 dark:bg-slate-800';
const btnCls =
  'inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold cursor-pointer disabled:cursor-not-allowed disabled:opacity-50';

function ProviderCard({
  p,
  language,
  hasDesktop,
  onChanged,
  onError,
}: {
  p: ProviderStatusUi;
  language: AppLanguage;
  hasDesktop: boolean;
  onChanged: (o: ProvidersOverview) => void;
  onError: (m: string) => void;
}) {
  const ar = language === 'ar';
  const [apiKey, setApiKey] = useState('');
  const [secretKey, setSecretKey] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [models, setModels] = useState<{ id: string; label?: string }[] | null>(null);

  const refresh = async () => onChanged(await fetchProviders());

  const run = async (name: string, fn: () => Promise<void>) => {
    setBusy(name);
    try {
      await fn();
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const saveKey = () =>
    run('save', async () => {
      await window.edumotionDesktop!.setProviderKey(p.id, apiKey, p.needsSecretKey ? secretKey : undefined);
      setApiKey('');
      setSecretKey('');
      await refresh();
    });

  const clearKey = () =>
    run('clear', async () => {
      await window.edumotionDesktop!.clearProviderKey(p.id);
      await refresh();
    });

  const test = () => run('test', async () => onChanged(await testProviderConnection(p.id)));

  const loadModels = () =>
    run('models', async () => setModels(await fetchProviderModels(p.id)));

  const setEnabled = (enabled: boolean) =>
    run('enable', async () => onChanged(await saveProviderSettings({ enabled: { [p.id]: enabled } as never })));

  const setModel = (cap: ProviderCapabilityUi, model: string) =>
    run('model', async () => onChanged(await saveProviderSettings({ models: { [p.id]: { [cap]: model } } as never })));

  const caps = p.capabilities.filter((c) => !(c === 'vision' && p.capabilities.includes('text') && p.id !== 'ollama' && p.id !== 'openrouter'));

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <PlugZap className="h-4 w-4 text-blue-600" />
          <span className="text-sm font-black">{p.name}</span>
          {p.configured ? (
            <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
              {p.keySource === 'local' ? (ar ? 'محلي' : 'Local') : ar ? 'مفتاح مضبوط' : 'Key set'} {p.keySource === 'env' ? (ar ? '(بيئة)' : '(env)') : ''}
            </span>
          ) : (
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {ar ? 'غير مفعّل' : 'Not configured'}
            </span>
          )}
        </div>
        <label className="flex items-center gap-1 text-[11px] font-semibold">
          <input type="checkbox" checked={p.enabled} disabled={busy !== null} onChange={(e) => setEnabled(e.target.checked)} />
          {ar ? 'مفعّل للاستخدام' : 'Enabled'}
        </label>
      </div>

      <div className="mt-1 flex flex-wrap gap-1">
        {p.capabilities.map((c) => (
          <span key={c} className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-blue-700 dark:bg-blue-950 dark:text-blue-300">
            {CAP_LABELS[c][ar ? 'ar' : 'en']}
          </span>
        ))}
      </div>

      <p className="mt-2 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">{p.billingNote}</p>
      <a href={p.docsUrl} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-blue-600">
        <ExternalLink className="h-3 w-3" />
        {ar ? 'الوثائق الرسمية' : 'Official docs'}
      </a>

      {p.id === 'ollama' ? (
        <p className="mt-2 rounded-lg bg-emerald-50 px-2 py-1.5 text-[11px] font-semibold text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
          {ar
            ? 'لا يحتاج مفتاحًا. ثبّت Ollama على الكمبيوتر، نزّل نموذجًا، ثم فعّل المزود واختبر الاتصال. مثال تنزيل: ollama pull qwen2.5:7b. يعمل محليًا، وقد يحتاج ذاكرة كبيرة.'
            : 'No API key required. Install Ollama, pull a model, enable this provider and test it. Example: ollama pull qwen2.5:7b. Runs locally and may need substantial memory.'}
        </p>
      ) : hasDesktop ? (
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <input
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder={p.needsSecretKey ? 'Access Key' : 'API Key'}
            className={inputCls}
            dir="ltr"
          />
          {p.needsSecretKey && (
            <input
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={secretKey}
              onChange={(e) => setSecretKey(e.target.value)}
              placeholder="Secret Key"
              className={inputCls}
              dir="ltr"
            />
          )}
        </div>
      ) : (
        <p className="mt-2 rounded-lg bg-amber-50 px-2 py-1.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
          {ar
            ? 'إدخال المفاتيح من الواجهة متاح في تطبيق سطح المكتب فقط. في وضع التطوير استخدم متغيرات البيئة مثل OPENAI_API_KEY وOPENROUTER_API_KEY وANTHROPIC_API_KEY وGEMINI_API_KEY.'
            : 'Entering keys from the UI is available in the desktop app only. In dev mode, use environment variables such as OPENAI_API_KEY and OPENROUTER_API_KEY.'}
        </p>
      )}

      <div className="mt-2 flex flex-wrap gap-1.5">
        {hasDesktop && p.id !== 'ollama' && (
          <button type="button" onClick={saveKey} disabled={busy !== null || !apiKey.trim() || (p.needsSecretKey && !secretKey.trim())} className={`${btnCls} bg-slate-900 text-white dark:bg-blue-600`}>
            {busy === 'save' ? <Loader2 className="h-3 w-3 animate-spin" /> : <KeyRound className="h-3 w-3" />}
            {ar ? 'حفظ المفتاح' : 'Save key'}
          </button>
        )}
        <button type="button" onClick={test} disabled={busy !== null || !p.configured} className={`${btnCls} border border-slate-300 dark:border-slate-600`}>
          {busy === 'test' ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
          {ar ? 'اختبار الاتصال' : 'Test connection'}
        </button>
        <button type="button" onClick={loadModels} disabled={busy !== null || !p.configured} className={`${btnCls} border border-slate-300 dark:border-slate-600`}>
          {ar ? 'عرض النماذج' : 'List models'}
        </button>
        {hasDesktop && p.id !== 'ollama' && p.keySource === 'app' && (
          <button type="button" onClick={clearKey} disabled={busy !== null} className={`${btnCls} border border-red-300 text-red-700`}>
            <Trash2 className="h-3 w-3" />
            {ar ? 'حذف المفتاح' : 'Delete key'}
          </button>
        )}
      </div>

      {p.lastTest && (
        <p className={`mt-2 flex items-start gap-1 text-[11px] font-semibold ${p.lastTest.ok ? 'text-emerald-700' : 'text-red-700'}`}>
          {p.lastTest.ok ? <CheckCircle2 className="mt-0.5 h-3.5 w-3.5" /> : <XCircle className="mt-0.5 h-3.5 w-3.5" />}
          <span>
            {p.lastTest.ok ? p.lastTest.detail || (ar ? 'اتصال ناجح' : 'Connected') : p.lastTest.error}
            {' · '}
            {new Date(p.lastTest.at).toLocaleTimeString()}
          </span>
        </p>
      )}
      {p.calls > 0 && (
        <p className="mt-1 text-[10px] text-slate-500">
          {ar ? 'طلبات هذه الجلسة' : 'Requests this session'}: {p.calls} · {ar ? 'إخفاقات' : 'failures'}: {p.failures}
          {p.lastLatencyMs ? ` · ${p.lastLatencyMs}ms` : ''}
        </p>
      )}

      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {caps.map((cap) => {
          const list = models?.map((m) => m.id) ?? [];
          const current = p.models[cap] ?? p.defaultModels[cap] ?? '';
          const options = Array.from(new Set([current, ...list].filter(Boolean)));
          return (
            <label key={cap} className="text-[11px] font-semibold">
              {ar ? 'نموذج' : 'Model'} — {CAP_LABELS[cap][ar ? 'ar' : 'en']}
              <select
                value={current}
                disabled={busy !== null}
                onChange={(e) => setModel(cap, e.target.value)}
                className={`${inputCls} mt-0.5`}
                dir="ltr"
              >
                {options.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </label>
          );
        })}
      </div>
    </div>
  );
}

export default function ProvidersPanel({ language }: Props) {
  const ar = language === 'ar';
  const [data, setData] = useState<ProvidersOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const hasDesktop = Boolean(window.edumotionDesktop?.setProviderKey);

  const load = useCallback(async () => {
    try {
      setData(await fetchProviders());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (!data) {
    return <p className="text-xs text-slate-500">{error ?? (ar ? 'جارٍ التحميل…' : 'Loading…')}</p>;
  }

  const capable = (task: ProviderTaskUi) =>
    data.providers.filter((p) => p.capabilities.includes(data.tasks[task]));

  const setRouting = async (task: ProviderTaskUi, primary: string, fallback: string) => {
    try {
      const routing = { ...data.settings.routing };
      const fallbacks = { ...data.settings.fallbacks };
      if (primary) routing[task] = primary as ProviderIdUi;
      else delete routing[task];
      if (fallback && fallback !== primary) fallbacks[task] = [fallback as ProviderIdUi];
      else delete fallbacks[task];
      setData(await saveProviderSettings({ routing, fallbacks }));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="space-y-4" dir={ar ? 'rtl' : 'ltr'}>
      <p className="rounded-lg bg-blue-50 px-3 py-2 text-[11px] font-semibold leading-relaxed text-blue-900 dark:bg-blue-950/40 dark:text-blue-200">
        {ar
          ? 'تُحفظ المفاتيح مشفّرة بتشفير النظام (Windows DPAPI) ولا تُعرض مرة أخرى ولا تُكتب في السجلات. كل خدمة تتطلب حسابًا ومفتاحًا خاصًا بك، وقد تتقاضى رسومًا بحسب شروط المزود. لا يعرض البرنامج تكلفة تقديرية لأن أسعار المزودين تتغير؛ راجع لوحة الفوترة لدى كل مزود.'
          : 'Keys are stored encrypted with OS encryption (Windows DPAPI), are never shown again, and are never logged. Each service needs your own account/key and may bill you. Costs are not estimated because provider pricing changes; check each provider’s billing dashboard.'}
      </p>
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-800">{error}</p>}

      <section className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
        <h3 className="mb-2 text-xs font-black">{ar ? 'المزود لكل مهمة' : 'Provider per task'}</h3>
        <div className="mb-2">
          <label className="text-[11px] font-semibold">
            {ar ? 'المزود الافتراضي العام' : 'Global default provider'}
            <select
              className={`${inputCls} mt-0.5 max-w-xs`}
              value={data.settings.defaultProvider ?? ''}
              onChange={async (e) => {
                try {
                  const v = e.target.value;
                  setData(await saveProviderSettings({ defaultProvider: (v || null) as ProviderIdUi | undefined }));
                } catch (err) {
                  setError(err instanceof Error ? err.message : String(err));
                }
              }}
            >
              <option value="">{ar ? 'تلقائي' : 'Automatic'}</option>
              {data.providers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="space-y-1.5">
          {(Object.keys(TASK_LABELS) as ProviderTaskUi[]).map((task) => {
            const primary = data.settings.routing[task] ?? '';
            const fallback = data.settings.fallbacks[task]?.[0] ?? '';
            return (
              <div key={task} className="grid items-center gap-2 sm:grid-cols-[1.4fr_1fr_1fr]">
                <span className="text-[11px] font-bold">{TASK_LABELS[task][ar ? 'ar' : 'en']}</span>
                <select className={inputCls} value={primary} onChange={(e) => setRouting(task, e.target.value, fallback)}>
                  <option value="">{ar ? 'تلقائي' : 'Automatic'}</option>
                  {capable(task).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                      {p.configured ? '' : ar ? ' (بلا مفتاح)' : ' (no key)'}
                    </option>
                  ))}
                </select>
                <select className={inputCls} value={fallback} onChange={(e) => setRouting(task, primary, e.target.value)}>
                  <option value="">{ar ? 'بدون بديل' : 'No fallback'}</option>
                  {capable(task).map((p) => (
                    <option key={p.id} value={p.id}>
                      {ar ? 'بديل: ' : 'Fallback: '}
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid gap-3">
        {data.providers.map((p) => (
          <ProviderCard key={p.id} p={p} language={language} hasDesktop={hasDesktop} onChanged={setData} onError={setError} />
        ))}
      </div>
    </div>
  );
}
