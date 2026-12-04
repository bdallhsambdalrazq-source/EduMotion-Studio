import { useEffect, useState } from 'react';
import { AlertCircle, Check, CheckCircle2, Loader2, Sparkles, X } from 'lucide-react';
import type { AppLanguage, Scene, ThreePresetId } from '../types/studio';
import type { GeneratedLessonDraft } from '../../server/ai';
import { fetchAiStatus, generateAiLesson } from '../services/api';
import {
  createDefaultElement,
  createDefaultScene3D,
  generateId,
  sanitizeDuration,
  sanitizeHexColor,
} from '../utils/studioLogic';
import { generateSubtitlesFromNarration } from '../utils/subtitleUtils';

interface AIStoryboardModalProps {
  isOpen: boolean;
  defaultLanguage: AppLanguage;
  initialSourceText?: string;
  initialTopic?: string;
  onClose: () => void;
  onCreateGeneratedProject: (input: {
    title: string;
    description: string;
    language: AppLanguage;
    scenes: Scene[];
  }) => Promise<void>;
}

const VALID_3D_PRESETS: ThreePresetId[] = [
  'water_molecule',
  'atom',
  'solar_system',
  'dna_helix',
  'geometric_prism',
  'terrain_grid',
];

export function AIStoryboardModal({
  isOpen,
  defaultLanguage,
  initialSourceText = '',
  initialTopic = '',
  onClose,
  onCreateGeneratedProject,
}: AIStoryboardModalProps) {
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);
  const [topic, setTopic] = useState(initialTopic);
  const [gradeLevel, setGradeLevel] = useState('');
  const [language, setLanguage] = useState<AppLanguage>(defaultLanguage);
  const [sceneCount, setSceneCount] = useState(4);
  const [sourceText, setSourceText] = useState(initialSourceText);
  const [generating, setGenerating] = useState(false);
  const [applying, setApplying] = useState(false);
  const [draftReview, setDraftReview] = useState<GeneratedLessonDraft | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setDraftReview(null);
    if (initialSourceText) setSourceText(initialSourceText);
    if (initialTopic) setTopic(initialTopic);
    fetchAiStatus()
      .then((res) => setAiConfigured(res.configured))
      .catch(() => setAiConfigured(false));
  }, [isOpen, initialSourceText, initialTopic]);

  if (!isOpen) return null;

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) {
      setErrorMsg(
        language === 'ar'
          ? 'يرجى كتابة موضوع الدرس لتوليد السيناريو.'
          : 'Please enter a lesson topic to generate the storyboard.'
      );
      return;
    }

    setErrorMsg(null);
    setGenerating(true);
    try {
      const draft = await generateAiLesson({
        topic: topic.trim(),
        language,
        sceneCount,
        gradeLevel: gradeLevel.trim() || undefined,
        sourceText: sourceText.trim() || undefined,
      });
      setDraftReview(draft);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذّر توليد الدرس.');
    } finally {
      setGenerating(false);
    }
  };

  const handleApproveAndCreate = async () => {
    if (!draftReview) return;
    setApplying(true);
    setErrorMsg(null);
    try {
      const scenes: Scene[] = draftReview.scenes.map((sc) => {
        const dur = sanitizeDuration(sc.durationSec);
        const preset: ThreePresetId = VALID_3D_PRESETS.includes(
          sc.suggested3dPreset as ThreePresetId
        )
          ? (sc.suggested3dPreset as ThreePresetId)
          : 'atom';

        const keyPointEl = sc.keyPointText?.trim()
          ? [
              createDefaultElement('text', dur, {
                text: sc.keyPointText.trim(),
              }),
            ]
          : [];

        return {
          id: generateId('scn'),
          title: sc.title,
          narrationText: sc.narrationText,
          durationSec: dur,
          backgroundColor: sanitizeHexColor(sc.backgroundColor),
          notes: sc.notes,
          visualSuggestion: sc.visualSuggestion,
          audio: null,
          audioVolume: 1,
          audioStartOffsetSec: 0,
          transition: 'fade',
          transitionDurationSec: 0.5,
          elements: keyPointEl,
          scene3d: {
            ...createDefaultScene3D(preset),
            enabled: true,
          },
          subtitles: generateSubtitlesFromNarration(sc.narrationText, dur),
        };
      });

      await onCreateGeneratedProject({
        title: draftReview.projectTitle || topic.trim(),
        description: draftReview.projectDescription || '',
        language,
        scenes,
      });
      setDraftReview(null);
      setTopic('');
      setGradeLevel('');
      setSourceText('');
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذّر إنشاء المشروع.');
    } finally {
      setApplying(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-modal-title"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-5 w-5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
            <h2 id="ai-modal-title" className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {defaultLanguage === 'ar'
                ? 'توليد سيناريو درس تعليمي بالذكاء الاصطناعي'
                : 'AI Educational Storyboard Generator'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* AI Connection Status Banner */}
        <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-slate-700 dark:bg-slate-800/60">
          {aiConfigured === null ? (
            <span className="text-slate-600 dark:text-slate-300">
              جارٍ التحقق من حالة خدمة Gemini API على الخادم...
            </span>
          ) : aiConfigured ? (
            <div className="flex items-center gap-2 font-semibold text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                خدمة Gemini API متصلة على الخادم وجاهزة لتوليد السيناريو والمشاهد والترجمات.
              </span>
            </div>
          ) : (
            <div className="flex items-start gap-2 font-medium text-amber-800 dark:text-amber-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                مفتاح <code className="font-mono">GEMINI_API_KEY</code> غير مضبوط في بيئة الخادم
                حاليًا. عند تشغيل البرنامج على سطح المكتب أو في لوحة Secrets، أضف المتغير وسيعمل
                التوليد مباشرة دون تعديل الكود.
              </span>
            </div>
          )}
        </div>

        {!draftReview ? (
          <form onSubmit={handleGenerate} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="ai-topic-input"
                className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
              >
                موضوع الدرس أو الوحدة التعليمية <span className="text-red-600">*</span>
              </label>
              <input
                id="ai-topic-input"
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="مثال: البناء الضوئي في النباتات، أو قوانين نيوتن للحركة..."
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="ai-lang-select"
                  className="block text-xs font-bold text-slate-700 dark:text-slate-300"
                >
                  لغة المحتوى
                </label>
                <select
                  id="ai-lang-select"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value === 'en' ? 'en' : 'ar')}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <option value="ar">العربية</option>
                  <option value="en">English</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="ai-scenes-count"
                  className="block text-xs font-bold text-slate-700 dark:text-slate-300"
                >
                  عدد المشاهد
                </label>
                <input
                  id="ai-scenes-count"
                  type="number"
                  min={2}
                  max={8}
                  value={sceneCount}
                  onChange={(e) => setSceneCount(Number(e.target.value))}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono-tabular text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="ai-grade-input"
                  className="block text-xs font-bold text-slate-700 dark:text-slate-300"
                >
                  المرحلة الدراسية (اختياري)
                </label>
                <input
                  id="ai-grade-input"
                  type="text"
                  value={gradeLevel}
                  onChange={(e) => setGradeLevel(e.target.value)}
                  placeholder="الصف الخامس / ثانوي"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="ai-source-text"
                className="block text-xs font-bold text-slate-700 dark:text-slate-300"
              >
                نص مرجعي إضافي (مستخرج من PDF/Word أو ملصق — اختياري)
              </label>
              <textarea
                id="ai-source-text"
                rows={4}
                value={sourceText}
                onChange={(e) => setSourceText(e.target.value)}
                placeholder="الصق هنا فقرات الدرس أو المحتوى المستورد ليقسّمه الذكاء الاصطناعي إلى مشاهد..."
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            {errorMsg && (
              <p
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-800 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300"
              >
                {errorMsg}
              </p>
            )}

            <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
              <button
                type="button"
                onClick={onClose}
                disabled={generating}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={generating}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
              >
                {generating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>جارٍ إعداد المسودة للمراجعة...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    <span>توليد المسودة للمراجعة</span>
                  </>
                )}
              </button>
            </div>
          </form>
        ) : (
          <div className="mt-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {language === 'ar' ? 'مراجعة وتعديل مسودة الدرس قبل الإنشاء' : 'Review & Edit Draft Before Creating'}
              </h3>
              <button
                type="button"
                onClick={() => setDraftReview(null)}
                className="text-xs font-semibold text-blue-700 underline dark:text-blue-400 cursor-pointer"
              >
                {language === 'ar' ? 'رجوع لتعديل الطلب' : 'Back to Prompt'}
              </button>
            </div>

            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/50">
              <input
                type="text"
                value={draftReview.projectTitle}
                onChange={(e) => setDraftReview({ ...draftReview, projectTitle: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-bold dark:border-slate-700 dark:bg-slate-900"
              />
              <textarea
                rows={2}
                value={draftReview.projectDescription}
                onChange={(e) =>
                  setDraftReview({ ...draftReview, projectDescription: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
              />
            </div>

            <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
              {draftReview.scenes.map((sc, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-slate-200 bg-white p-3 space-y-2 dark:border-slate-700 dark:bg-slate-800/80"
                >
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-blue-100 px-2 py-0.5 font-mono text-[11px] font-bold text-blue-800 dark:bg-blue-950 dark:text-blue-300">
                      #{idx + 1}
                    </span>
                    <input
                      type="text"
                      value={sc.title}
                      onChange={(e) => {
                        const next = [...draftReview.scenes];
                        next[idx] = { ...sc, title: e.target.value };
                        setDraftReview({ ...draftReview, scenes: next });
                      }}
                      className="flex-1 rounded border border-slate-200 px-2 py-1 text-xs font-bold dark:border-slate-700 dark:bg-slate-900"
                    />
                    <input
                      type="number"
                      min={2}
                      max={60}
                      value={sc.durationSec}
                      onChange={(e) => {
                        const next = [...draftReview.scenes];
                        next[idx] = { ...sc, durationSec: Number(e.target.value) };
                        setDraftReview({ ...draftReview, scenes: next });
                      }}
                      className="w-14 rounded border border-slate-200 px-1.5 py-1 font-mono-tabular text-xs dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                  <textarea
                    rows={2}
                    value={sc.narrationText}
                    onChange={(e) => {
                      const next = [...draftReview.scenes];
                      next[idx] = { ...sc, narrationText: e.target.value };
                      setDraftReview({ ...draftReview, scenes: next });
                    }}
                    className="w-full rounded border border-slate-200 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
              ))}
            </div>

            {errorMsg && (
              <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
                {errorMsg}
              </p>
            )}

            <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
              <button
                type="button"
                onClick={onClose}
                disabled={applying}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleApproveAndCreate}
                disabled={applying}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
              >
                {applying ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                <span>اعتماد وإنشاء المشروع</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
