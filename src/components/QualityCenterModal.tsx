import { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  Loader2,
  ShieldCheck,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import type { AppLanguage, Project, QualityIssue } from '../types/studio';
import { analyzeProjectQuality, applyQualityAutoFix } from '../utils/qualityChecker';
import { reviewAiQuality } from '../services/api';

interface QualityCenterModalProps {
  isOpen: boolean;
  project: Project;
  language: AppLanguage;
  onClose: () => void;
  onApplyProject: (nextProject: Project) => void;
  onJumpToScene?: (sceneIndex: number) => void;
}

export function QualityCenterModal({
  isOpen,
  project,
  language,
  onClose,
  onApplyProject,
  onJumpToScene,
}: QualityCenterModalProps) {
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiReview, setAiReview] = useState<{
    linguisticSuggestions: string[];
    pedagogicalAdvice: string[];
    factCheckFlags: Array<{ sceneIndex: number; claim: string; note: string }>;
  } | null>(null);

  const issues = useMemo(() => analyzeProjectQuality(project), [project]);

  if (!isOpen) return null;

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  const infoCount = issues.filter((i) => i.severity === 'info').length;
  const fixableCount = issues.filter((i) => Boolean(i.autoFixType)).length;

  const handleAutoFix = (issue: QualityIssue) => {
    const fixed = applyQualityAutoFix(project, issue);
    onApplyProject(fixed);
  };

  const handleFixAll = () => {
    let current = project;
    for (let pass = 0; pass < 3; pass += 1) {
      const currentIssues = analyzeProjectQuality(current);
      const fixable = currentIssues.find((i) => Boolean(i.autoFixType));
      if (!fixable) break;
      current = applyQualityAutoFix(current, fixable);
    }
    onApplyProject(current);
  };

  const handleRunAiReview = async () => {
    setAiError(null);
    setAiLoading(true);
    try {
      const res = await reviewAiQuality({
        projectTitle: project.title,
        scenesSummary: project.scenes.map((s) => ({
          title: s.title,
          narrationText: s.narrationText,
        })),
        language,
      });
      setAiReview(res);
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : language === 'ar'
          ? 'تعذّر تشغيل المراجعة اللغوية بالذكاء الاصطناعي.'
          : 'AI review failed.'
      );
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quality-center-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
            <div>
              <h2
                id="quality-center-title"
                className="text-lg font-bold text-slate-900 dark:text-slate-100"
              >
                {language === 'ar'
                  ? 'مركز فحص الجودة والإصلاح التلقائي'
                  : 'Quality Assurance & Auto-Fix Center'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {language === 'ar'
                  ? 'يفحص التوقيت وتداخل الترجمات وتباين الألوان وحدود العناصر والمحتوى التعليمي.'
                  : 'Inspects pacing, subtitle sync, color contrast, frame bounds, and media integrity.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={language === 'ar' ? 'إغلاق' : 'Close'}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Summary Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50 px-6 py-3 dark:border-slate-800 dark:bg-slate-950/60">
          <div className="flex flex-wrap items-center gap-4 text-xs font-bold">
            <span className="inline-flex items-center gap-1 text-red-700 dark:text-red-400">
              <AlertCircle className="h-4 w-4" />
              {errorCount} {language === 'ar' ? 'أخطاء' : 'Errors'}
            </span>
            <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
              <AlertTriangle className="h-4 w-4" />
              {warningCount} {language === 'ar' ? 'تحذيرات' : 'Warnings'}
            </span>
            <span className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400">
              <Info className="h-4 w-4" />
              {infoCount} {language === 'ar' ? 'ملاحظات' : 'Notices'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {fixableCount > 0 && (
              <button
                type="button"
                onClick={handleFixAll}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
              >
                <Wrench className="h-3.5 w-3.5" />
                <span>
                  {language === 'ar'
                    ? `إصلاح تلقائي شامل (${fixableCount})`
                    : `Auto-Fix All (${fixableCount})`}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={handleRunAiReview}
              disabled={aiLoading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100 disabled:opacity-50 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300 cursor-pointer"
            >
              {aiLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              <span>
                {language === 'ar'
                  ? 'تدقيق لغوي وعلمي (AI)'
                  : 'AI Linguistic & Fact-Check'}
              </span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          {issues.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50/70 p-8 text-center dark:border-emerald-900 dark:bg-emerald-950/30">
              <CheckCircle2 className="h-10 w-10 text-emerald-600 dark:text-emerald-400" />
              <h3 className="mt-2 text-base font-bold text-emerald-900 dark:text-emerald-200">
                {language === 'ar'
                  ? 'ممتاز! المشروع جاهز للتصدير دون مشاكل'
                  : 'Great! No quality issues detected'}
              </h3>
              <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-300">
                {language === 'ar'
                  ? 'التوقيت والترجمات والتباين وحدود العناصر متوافقة تمامًا.'
                  : 'Pacing, subtitles, contrast, and frame bounds are all healthy.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {issues.map((issue) => (
                <div
                  key={issue.id}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 text-xs ${
                    issue.severity === 'error'
                      ? 'border-red-200 bg-red-50/70 dark:border-red-900 dark:bg-red-950/40'
                      : issue.severity === 'warning'
                      ? 'border-amber-200 bg-amber-50/70 dark:border-amber-900 dark:bg-amber-950/40'
                      : 'border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/60'
                  }`}
                >
                  <div className="flex-1 space-y-1">
                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                      {language === 'ar' ? issue.messageAr : issue.messageEn}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {typeof issue.sceneIndex === 'number' && onJumpToScene && (
                      <button
                        type="button"
                        onClick={() => {
                          onJumpToScene(issue.sceneIndex!);
                          onClose();
                        }}
                        className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                      >
                        {language === 'ar' ? `الانتقال للمشهد ${issue.sceneIndex + 1}` : `Go to Scene ${issue.sceneIndex + 1}`}
                      </button>
                    )}
                    {issue.autoFixType && (
                      <button
                        type="button"
                        onClick={() => handleAutoFix(issue)}
                        className="inline-flex items-center gap-1 rounded-md bg-blue-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-800 cursor-pointer"
                      >
                        <Wrench className="h-3 w-3" />
                        <span>{language === 'ar' ? 'إصلاح تلقائي' : 'Auto-Fix'}</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {aiError && (
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
              {aiError}
            </p>
          )}

          {aiReview && (
            <div className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/50 p-4 dark:border-blue-900 dark:bg-blue-950/30">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {language === 'ar' ? 'نتائج المراجعة اللغوية والتربوية (AI)' : 'AI Pedagogical & Fact Review'}
              </h3>

              {aiReview.factCheckFlags.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-bold text-amber-800 dark:text-amber-300">
                    {language === 'ar' ? 'تنبيهات علمية تتطلب مراجعة بشرية:' : 'Claims to Verify Manually:'}
                  </p>
                  {aiReview.factCheckFlags.map((flag, i) => (
                    <div
                      key={i}
                      className="rounded-lg border border-amber-300 bg-white p-2.5 text-xs dark:border-amber-800 dark:bg-slate-900"
                    >
                      <span className="font-bold">
                        {language === 'ar' ? `المشهد ${flag.sceneIndex + 1}: ` : `Scene ${flag.sceneIndex + 1}: `}
                      </span>
                      <span>«{flag.claim}» — {flag.note}</span>
                    </div>
                  ))}
                </div>
              )}

              {aiReview.linguisticSuggestions.length > 0 && (
                <div>
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    {language === 'ar' ? 'مقترحات لغوية:' : 'Linguistic Suggestions:'}
                  </p>
                  <ul className="mt-1 list-disc space-y-1 ps-5 text-xs text-slate-700 dark:text-slate-300">
                    {aiReview.linguisticSuggestions.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
              )}

              {aiReview.pedagogicalAdvice.length > 0 && (
                <div>
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    {language === 'ar' ? 'توصيات تربوية:' : 'Pedagogical Advice:'}
                  </p>
                  <ul className="mt-1 list-disc space-y-1 ps-5 text-xs text-slate-700 dark:text-slate-300">
                    {aiReview.pedagogicalAdvice.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end border-t border-slate-100 px-6 py-3.5 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 dark:bg-blue-600 cursor-pointer"
          >
            {language === 'ar' ? 'إغلاق' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
}
