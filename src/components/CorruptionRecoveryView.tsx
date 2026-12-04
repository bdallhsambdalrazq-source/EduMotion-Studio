import { useState } from 'react';
import { AlertTriangle, Download, RotateCcw, Trash2 } from 'lucide-react';
import type { AppLanguage, DataCorruptionDetails } from '../types/studio';
import { formatArabicDate } from '../utils/studioLogic';

interface CorruptionRecoveryViewProps {
  details: DataCorruptionDetails;
  language?: AppLanguage;
  onRestoreBackup: () => Promise<void>;
  onResetClean: () => Promise<void>;
}

export function CorruptionRecoveryView({
  details,
  language = 'ar',
  onRestoreBackup,
  onResetClean,
}: CorruptionRecoveryViewProps) {
  const [busyAction, setBusyAction] = useState<'restore' | 'reset' | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleRestore = async () => {
    setErrorMsg(null);
    setBusyAction('restore');
    try {
      await onRestoreBackup();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذّر استعادة النسخة الاحتياطية.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleReset = async () => {
    setErrorMsg(null);
    setBusyAction('reset');
    try {
      await onResetClean();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذّر إنشاء ملف بيانات نظيف.');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <section
        role="alert"
        aria-labelledby="corruption-heading"
        className="rounded-xl border border-red-200 bg-white p-6 sm:p-8 dark:border-red-900 dark:bg-slate-900"
      >
        <div className="flex items-start gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-400">
            <AlertTriangle className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            <h1 id="corruption-heading" className="text-xl font-bold text-slate-900 dark:text-slate-100">
              {language === 'ar'
                ? 'تنبيه سلامة البيانات: ملف المشروعات تالف'
                : 'Data Integrity Alert: Projects File Corrupted'}
            </h1>
            <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              {details.message}{' '}
              {language === 'ar'
                ? 'لم يقم البرنامج بإخفاء هذا التلف أو التعامل مع الملف على أنه قائمة مشروعات فارغة حفاظًا على بياناتك.'
                : 'EduMotion Studio refused to treat the corrupted file as an empty list to protect your data.'}
            </p>
          </div>
        </div>

        <div className="mt-6 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm dark:border-slate-700 dark:bg-slate-800/70">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              {language === 'ar' ? 'السبب الفني المكتشف:' : 'Detected Reason:'}
            </span>
            <span className="font-mono-tabular text-xs text-red-700 dark:text-red-400">
              {details.reason}
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              {language === 'ar'
                ? 'حالة النسخة الاحتياطية التلقائية (.bak):'
                : 'Automatic Backup (.bak) Status:'}
            </span>
            {details.hasValidBackup ? (
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                {language === 'ar' ? 'صالحة للاستعادة' : 'Valid'} (
                {details.backupProjectCount ?? 0}{' '}
                {language === 'ar' ? 'مشروع' : 'projects'} ·{' '}
                {details.backupUpdatedAt
                  ? formatArabicDate(details.backupUpdatedAt, language)
                  : '—'}
                )
              </span>
            ) : (
              <span className="font-semibold text-amber-700 dark:text-amber-400">
                {language === 'ar' ? 'لا توجد نسخة احتياطية صالحة' : 'No valid backup found'}
              </span>
            )}
          </div>
          {details.rawPreview && (
            <div className="pt-2">
              <p className="mb-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                {language === 'ar'
                  ? 'مقتطف من بداية الملف الحالي:'
                  : 'File Header Preview:'}
              </p>
              <pre
                dir="ltr"
                className="max-h-32 overflow-auto rounded border border-slate-200 bg-white p-3 text-left font-mono text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
              >
                {details.rawPreview}
              </pre>
            </div>
          )}
        </div>

        {errorMsg && (
          <p className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-medium text-red-800 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
            {errorMsg}
          </p>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-3">
          {details.hasValidBackup && (
            <button
              type="button"
              onClick={handleRestore}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>
                {busyAction === 'restore'
                  ? language === 'ar'
                    ? 'جارٍ الاستعادة...'
                    : 'Restoring...'
                  : language === 'ar'
                  ? 'استعادة النسخة الاحتياطية التلقائية'
                  : 'Restore Automatic Backup'}
              </span>
            </button>
          )}

          <a
            href="/api/storage/corrupted-download"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>
              {language === 'ar' ? 'تنزيل الملف التالف للفحص' : 'Download Corrupted File'}
            </span>
          </a>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-white px-4 py-2.5 text-sm font-semibold text-red-700 transition-colors hover:bg-red-50 dark:border-red-900 dark:bg-slate-800 dark:text-red-400 cursor-pointer"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>{language === 'ar' ? 'بدء ملف بيانات جديد' : 'Start Clean Data File'}</span>
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 dark:border-red-900 dark:bg-red-950/60">
              <span className="text-xs font-semibold text-red-800 dark:text-red-300">
                {language === 'ar'
                  ? 'سيتم أرشفة الملف التالف أولًا ثم إنشاء قائمة فارغة. هل أنت متأكد؟'
                  : 'The corrupted file will be archived before resetting. Confirm?'}
              </span>
              <button
                type="button"
                onClick={handleReset}
                disabled={busyAction !== null}
                className="rounded-md bg-red-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-800 cursor-pointer"
              >
                {busyAction === 'reset'
                  ? language === 'ar'
                    ? 'جارٍ التنفيذ...'
                    : 'Resetting...'
                  : language === 'ar'
                  ? 'نعم، ابدأ ملفًا جديدًا'
                  : 'Confirm Reset'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
              >
                {language === 'ar' ? 'إلغاء' : 'Cancel'}
              </button>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
