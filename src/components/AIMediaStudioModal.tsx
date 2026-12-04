import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  ImagePlus,
  PlusCircle,
  RotateCcw,
  Sparkles,
  Trash2,
  Video,
  X,
  XCircle,
} from 'lucide-react';
import type { AppLanguage, MediaAsset, Project } from '../types/studio';
import {
  fetchProviderVideoStatus,
  generateProviderImage,
  getProjectMediaUrl,
  saveProviderVideoToProject,
  startProviderVideo,
} from '../services/api';

type Mode = 'image' | 'video';

interface GenerationJobRecord {
  id: string;
  kind: Mode;
  prompt: string;
  provider?: string;
  state: 'pending' | 'running' | 'succeeded' | 'failed';
  progress: number;
  error?: string;
  savedAsset?: MediaAsset;
  size?: string;
  aspectRatio?: '16:9' | '9:16' | '1:1';
  durationSec?: number;
  createdAt: string;
}

interface Props {
  isOpen: boolean;
  language: AppLanguage;
  project: Project;
  onClose: () => void;
  onProjectUpdated: (project: Project) => void;
  onInsertAsset: (asset: MediaAsset) => void;
}

function jobsStorageKey(projectId: string): string {
  return `edumotion_ai_jobs_${projectId}`;
}

function loadSavedJobs(projectId: string): GenerationJobRecord[] {
  try {
    const raw = localStorage.getItem(jobsStorageKey(projectId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 20) : [];
  } catch {
    return [];
  }
}

export function AIMediaStudioModal({
  isOpen,
  language,
  project,
  onClose,
  onProjectUpdated,
  onInsertAsset,
}: Props) {
  const ar = language === 'ar';
  const [mode, setMode] = useState<Mode>('image');
  const [prompt, setPrompt] = useState('');
  const [size, setSize] = useState('1024x1024');
  const [ratio, setRatio] = useState<'16:9' | '9:16' | '1:1'>(project.aspectRatio ?? '16:9');
  const [duration, setDuration] = useState(5);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [jobs, setJobs] = useState<GenerationJobRecord[]>(() => loadSavedJobs(project.id));
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState('');
  const [generatedImage, setGeneratedImage] = useState('');
  const pollRef = useRef<number | null>(null);

  useEffect(() => {
    setJobs(loadSavedJobs(project.id));
  }, [project.id]);

  const updateJobs = useCallback(
    (updater: (prev: GenerationJobRecord[]) => GenerationJobRecord[]) => {
      setJobs((prev) => {
        const next = updater(prev).slice(0, 20);
        try {
          localStorage.setItem(jobsStorageKey(project.id), JSON.stringify(next));
        } catch {
          // ignore quota error
        }
        return next;
      });
    },
    [project.id]
  );

  // Poll all active video jobs
  useEffect(() => {
    if (!isOpen) return;
    const activeVideoJobs = jobs.filter(
      (j) => j.kind === 'video' && (j.state === 'pending' || j.state === 'running')
    );
    if (activeVideoJobs.length === 0) return;

    let cancelled = false;
    const pollAll = async () => {
      for (const job of activeVideoJobs) {
        try {
          const status = await fetchProviderVideoStatus(job.id);
          if (cancelled) return;
          updateJobs((prev) =>
            prev.map((item) =>
              item.id === job.id
                ? {
                    ...item,
                    state: status.state,
                    progress: status.progress ?? (status.state === 'succeeded' ? 100 : item.progress),
                    provider: status.provider || item.provider,
                    error: status.state === 'failed' ? status.error || (ar ? 'فشل إنشاء الفيديو.' : 'Video generation failed.') : undefined,
                  }
                : item
            )
          );
        } catch (e) {
          if (!cancelled) {
            const msg = e instanceof Error ? e.message : String(e);
            setError(msg);
          }
        }
      }
    };

    void pollAll();
    pollRef.current = window.setInterval(() => void pollAll(), 4000);
    return () => {
      cancelled = true;
      if (pollRef.current !== null) window.clearInterval(pollRef.current);
      pollRef.current = null;
    };
  }, [isOpen, jobs, ar, updateJobs]);

  useEffect(
    () => () => {
      if (imagePreview) URL.revokeObjectURL(imagePreview);
    },
    [imagePreview]
  );

  if (!isOpen) return null;

  const handleImage = async (customPrompt?: string, customSize?: string) => {
    const p = (customPrompt ?? prompt).trim();
    const s = customSize ?? size;
    if (!p) return;
    setBusy(true);
    setError('');
    setNotice('');
    setGeneratedImage('');
    const localId = `img_${Date.now().toString(36)}`;
    try {
      const result = await generateProviderImage({ projectId: project.id, prompt: p, size: s });
      onProjectUpdated(result.saved.project);
      const asset = result.saved.asset as MediaAsset;
      if (asset?.fileName) {
        setGeneratedImage(getProjectMediaUrl(project.id, asset.fileName));
        onInsertAsset(asset);
      }
      updateJobs((prev) => [
        {
          id: localId,
          kind: 'image',
          prompt: p,
          size: s,
          provider: `${result.provider} · ${result.model}`,
          state: 'succeeded',
          progress: 100,
          savedAsset: asset,
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);
      setNotice(
        ar
          ? 'تم إنشاء الصورة وحفظها وإضافتها إلى المشهد والخط الزمني.'
          : 'Image generated, saved, and added to the active scene & timeline.'
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(msg);
      updateJobs((prev) => [
        {
          id: localId,
          kind: 'image',
          prompt: p,
          size: s,
          state: 'failed',
          progress: 0,
          error: msg,
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);
    } finally {
      setBusy(false);
    }
  };

  const handleVideo = async (
    customPrompt?: string,
    customRatio?: '16:9' | '9:16' | '1:1',
    customDuration?: number
  ) => {
    const p = (customPrompt ?? prompt).trim();
    const r = customRatio ?? ratio;
    const d = customDuration ?? duration;
    if (!p) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      let imageBase64: string | undefined;
      if (!customPrompt && imageFile) {
        if (imageFile.size > 7.5 * 1024 * 1024) {
          throw new Error(
            ar
              ? 'حجم الصورة المرجعية يجب ألا يتجاوز 7.5 ميجابايت.'
              : 'Reference image must be 7.5 MB or smaller.'
          );
        }
        if (!['image/png', 'image/jpeg', 'image/webp'].includes(imageFile.type)) {
          throw new Error(ar ? 'صيغة الصورة غير مدعومة.' : 'Unsupported reference image format.');
        }
        imageBase64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
          reader.onerror = () => reject(new Error(ar ? 'تعذرت قراءة الصورة.' : 'Could not read image.'));
          reader.readAsDataURL(imageFile);
        });
      }
      const result = await startProviderVideo({
        prompt: p,
        imageBase64,
        imageMimeType: imageFile?.type,
        durationSec: d,
        aspectRatio: r,
      });
      updateJobs((prev) => [
        {
          id: result.jobId,
          kind: 'video',
          prompt: p,
          aspectRatio: r,
          durationSec: d,
          provider: `${result.provider} · ${result.model}`,
          state: 'pending',
          progress: 5,
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);
      setNotice(
        ar
          ? 'تم إرسال طلب توليد الفيديو. يمكنك متابعة التقدم في قائمة الطلبات أدناه.'
          : 'Video generation job started. Track progress in the requests list below.'
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(msg);
      updateJobs((prev) => [
        {
          id: `vid_err_${Date.now().toString(36)}`,
          kind: 'video',
          prompt: p,
          aspectRatio: r,
          durationSec: d,
          state: 'failed',
          progress: 0,
          error: msg,
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveVideo = async (jobId: string) => {
    setBusy(true);
    setError('');
    try {
      const result = await saveProviderVideoToProject(jobId, project.id);
      onProjectUpdated(result.saved.project);
      const asset = result.saved.asset as MediaAsset;
      if (asset?.fileName) onInsertAsset(asset);
      updateJobs((prev) =>
        prev.map((j) => (j.id === jobId ? { ...j, savedAsset: asset } : j))
      );
      setNotice(
        ar
          ? 'تم حفظ الفيديو داخل أصول المشروع وإضافته إلى المشهد والخط الزمني.'
          : 'Video saved to project assets and added to the active scene & timeline.'
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const handleRetryJob = (job: GenerationJobRecord) => {
    if (job.kind === 'image') {
      void handleImage(job.prompt, job.size);
    } else {
      void handleVideo(job.prompt, job.aspectRatio, job.durationSec);
    }
  };

  const btn =
    'inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer';

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/70 p-3"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-media-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <header className="flex items-center justify-between border-b border-slate-200 p-4 dark:border-slate-700">
          <div>
            <h2 id="ai-media-title" className="flex items-center gap-2 text-lg font-black">
              <Sparkles className="h-5 w-5 text-violet-600" />
              {ar ? 'استوديو توليد الصور والفيديو' : 'AI Image & Video Studio'}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {ar
                ? `المشروع: ${project.title} — تُحفظ النتائج في أصول المشروع وتُضاف مباشرةً للخط الزمني`
                : `Project: ${project.title} — results are saved to project assets & added directly to Timeline`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label={ar ? 'إغلاق' : 'Close'}
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="flex gap-2 border-b border-slate-200 p-3 dark:border-slate-700">
          <button
            type="button"
            onClick={() => {
              setMode('image');
              setError('');
            }}
            className={`${btn} ${
              mode === 'image'
                ? 'bg-violet-600 text-white'
                : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
            }`}
          >
            <ImagePlus className="h-4 w-4" />
            {ar ? 'توليد صورة' : 'Generate image'}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('video');
              setError('');
            }}
            className={`${btn} ${
              mode === 'video'
                ? 'bg-violet-600 text-white'
                : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
            }`}
          >
            <Video className="h-4 w-4" />
            {ar ? 'توليد فيديو (نص / صورة)' : 'Generate video (Text / Image)'}
          </button>
        </div>

        <main className="space-y-4 overflow-y-auto p-4">
          <label className="block text-sm font-bold">
            {ar ? 'وصف تفصيلي لما تريد إنشاءه' : 'Describe what you want to create'}
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={3}
              maxLength={4000}
              placeholder={
                ar
                  ? 'مثال: رسم تعليمي واضح يشرح دورة الماء في الطبيعة، بأسلوب ثلاثي الأبعاد وألوان مناسبة للأطفال...'
                  : 'Example: A clear educational illustration explaining the water cycle...'
              }
              className="mt-2 w-full rounded-xl border border-slate-300 bg-white p-3 text-sm dark:border-slate-600 dark:bg-slate-800"
            />
          </label>

          {mode === 'image' ? (
            <label className="block text-sm font-bold">
              {ar ? 'حجم الصورة' : 'Image size'}
              <select
                value={size}
                onChange={(e) => setSize(e.target.value)}
                className="mt-2 block w-full rounded-lg border border-slate-300 bg-white p-2 dark:border-slate-600 dark:bg-slate-800"
              >
                <option value="1024x1024">1024 × 1024 (1:1)</option>
                <option value="1536x1024">1536 × 1024 (16:9 / Landscape)</option>
                <option value="1024x1536">1024 × 1536 (9:16 / Portrait)</option>
              </select>
            </label>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-bold">
                  {ar ? 'نسبة الأبعاد' : 'Aspect ratio'}
                  <select
                    value={ratio}
                    onChange={(e) => setRatio(e.target.value as typeof ratio)}
                    className="mt-2 block w-full rounded-lg border border-slate-300 bg-white p-2 dark:border-slate-600 dark:bg-slate-800"
                  >
                    <option>16:9</option>
                    <option>9:16</option>
                    <option>1:1</option>
                  </select>
                </label>
                <label className="text-sm font-bold">
                  {ar ? 'المدة بالثواني' : 'Duration (seconds)'}
                  <select
                    value={duration}
                    onChange={(e) => setDuration(Number(e.target.value))}
                    className="mt-2 block w-full rounded-lg border border-slate-300 bg-white p-2 dark:border-slate-600 dark:bg-slate-800"
                  >
                    <option value={5}>5</option>
                    <option value={10}>10</option>
                  </select>
                </label>
              </div>
              <label className="block text-sm font-bold">
                {ar
                  ? 'صورة مرجعية لتحويلها إلى فيديو (اختياري — Image-to-Video)'
                  : 'Reference image for Image-to-Video (optional)'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => {
                    const f = e.target.files?.[0] ?? null;
                    setImageFile(f);
                    setImagePreview(f ? URL.createObjectURL(f) : '');
                  }}
                  className="mt-2 block w-full text-xs"
                />
              </label>
              {imagePreview && (
                <img src={imagePreview} alt="Reference" className="max-h-36 rounded-lg border object-contain" />
              )}
            </>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy || !prompt.trim()}
              onClick={() => (mode === 'image' ? void handleImage() : void handleVideo())}
              className={`${btn} bg-violet-600 text-white hover:bg-violet-700`}
            >
              <Sparkles className="h-4 w-4" />
              {busy
                ? ar
                  ? 'جارٍ التنفيذ...'
                  : 'Working...'
                : mode === 'image'
                ? ar
                  ? 'أنشئ الصورة وأضفها للمشهد'
                  : 'Generate & Add Image'
                : ar
                ? 'ابدأ إنشاء الفيديو'
                : 'Start Video Generation'}
            </button>
          </div>

          {generatedImage && (
            <div className="space-y-2">
              <img
                src={generatedImage}
                alt="Generated result"
                className="max-h-64 w-full rounded-xl border border-slate-200 object-contain dark:border-slate-700"
              />
              <a
                href={generatedImage}
                target="_blank"
                rel="noreferrer"
                className="text-xs font-bold text-blue-600"
              >
                {ar ? 'فتح الصورة بالحجم الكامل' : 'Open full image'}
              </a>
            </div>
          )}

          {notice && (
            <p className="flex items-center gap-2 rounded-lg bg-emerald-50 p-2 text-xs font-semibold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {notice}
            </p>
          )}
          {error && (
            <p
              role="alert"
              className="rounded-lg bg-red-50 p-3 text-xs font-semibold text-red-700 dark:bg-red-950/40 dark:text-red-300"
            >
              {error}
            </p>
          )}

          {/* Generation Jobs Queue & History */}
          {jobs.length > 0 && (
            <section className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/60">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                  <Clock className="h-3.5 w-3.5 text-violet-600" />
                  <span>
                    {ar
                      ? `إدارة طلبات التوليد (${jobs.length})`
                      : `Generation Requests (${jobs.length})`}
                  </span>
                </h3>
                <button
                  type="button"
                  onClick={() => updateJobs(() => [])}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                  {ar ? 'مسح السجل' : 'Clear history'}
                </button>
              </div>
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {jobs.map((job) => (
                  <div
                    key={job.id}
                    className="rounded-lg border border-slate-200 bg-white p-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5 font-bold">
                          <span className="rounded bg-violet-100 px-1.5 py-0.5 text-[10px] text-violet-800 dark:bg-violet-950 dark:text-violet-300">
                            {job.kind === 'image' ? (ar ? 'صورة' : 'Image') : ar ? 'فيديو' : 'Video'}
                          </span>
                          {job.provider && (
                            <span className="text-[10px] text-slate-500">{job.provider}</span>
                          )}
                          <span
                            className={`text-[10px] font-bold ${
                              job.state === 'succeeded'
                                ? 'text-emerald-600'
                                : job.state === 'failed'
                                ? 'text-red-600'
                                : 'text-amber-600'
                            }`}
                          >
                            {job.state === 'succeeded'
                              ? ar
                                ? 'مكتمل'
                                : 'Succeeded'
                              : job.state === 'failed'
                              ? ar
                                ? 'فشل'
                                : 'Failed'
                              : `${job.progress}%`}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-slate-700 dark:text-slate-300">
                          {job.prompt}
                        </p>
                        {job.error && (
                          <p className="mt-1 flex items-center gap-1 text-[11px] text-red-600">
                            <XCircle className="h-3 w-3 shrink-0" />
                            <span>{job.error}</span>
                          </p>
                        )}
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-1">
                        {job.kind === 'video' && job.state === 'succeeded' && !job.savedAsset && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleSaveVideo(job.id)}
                            className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2 py-1 text-[11px] font-bold text-white hover:bg-emerald-700 cursor-pointer"
                          >
                            <Download className="h-3 w-3" />
                            {ar ? 'حفظ وإدراج' : 'Save & Insert'}
                          </button>
                        )}
                        {job.savedAsset && (
                          <button
                            type="button"
                            onClick={() => {
                              onInsertAsset(job.savedAsset!);
                              setNotice(
                                ar
                                  ? 'تمت إضافة الوسائط إلى المشهد والخط الزمني.'
                                  : 'Asset added to active scene & timeline.'
                              );
                            }}
                            className="inline-flex items-center gap-1 rounded border border-blue-300 bg-blue-50 px-2 py-1 text-[11px] font-bold text-blue-700 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300 cursor-pointer"
                          >
                            <PlusCircle className="h-3 w-3" />
                            {ar ? 'إدراج بالمشهد' : 'Add to Scene'}
                          </button>
                        )}
                        {job.state === 'failed' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleRetryJob(job)}
                            className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-bold text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300 cursor-pointer"
                          >
                            <RotateCcw className="h-3 w-3" />
                            {ar ? 'إعادة المحاولة' : 'Retry'}
                          </button>
                        )}
                      </div>
                    </div>
                    {(job.state === 'pending' || job.state === 'running') && (
                      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                        <div
                          className="h-full rounded-full bg-violet-600 transition-all"
                          style={{ width: `${Math.max(5, Math.min(100, job.progress))}%` }}
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          <p className="text-[11px] leading-relaxed text-slate-500">
            {ar
              ? 'يتطلب التوليد مزودًا مفعّلًا ومفتاح API صالحًا واتصالًا بالإنترنت. قد تختلف النماذج والمدة والتكلفة حسب المزود.'
              : 'Generation requires an enabled provider, a valid API key, and internet access. Models, duration and cost vary by provider.'}
          </p>
        </main>
      </div>
    </div>
  );
}
