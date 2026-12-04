import { useState } from 'react';
import { HardDrive, RotateCcw, ShieldCheck, X } from 'lucide-react';
import type { AppLanguage, StorageStatusInfo } from '../types/studio';
import { formatArabicDate, STUDIO_VERSION } from '../utils/studioLogic';

interface StorageBackupModalProps {
  isOpen: boolean;
  status: StorageStatusInfo | null;
  language?: AppLanguage;
  onClose: () => void;
  onRestoreBackup: () => Promise<void>;
}

export function StorageBackupModal({
  isOpen,
  status,
  language = 'ar',
  onClose,
  onRestoreBackup,
}: StorageBackupModalProps) {
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleRestore = async () => {
    setRestoring(true);
    setMessage(null);
    try {
      await onRestoreBackup();
      setConfirmRestore(false);
      setMessage(
        language === 'ar'
          ? 'تمت استعادة النسخة الاحتياطية بنجاح.'
          : 'Backup restored successfully.'
      );
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'تعذّر استعادة النسخة الاحتياطية.');
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="storage-modal-title"
    >
      <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <HardDrive className="h-5 w-5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
            <h2 id="storage-modal-title" className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {language === 'ar'
                ? 'الحفظ المحلي والنسخ الاحتياطي التلقائي'
                : 'Local Storage & Automatic Backups'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={language === 'ar' ? 'إغلاق' : 'Close'}
            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-5 space-y-4 text-sm">
          <div className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/70">
            <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
              <ShieldCheck className="h-4 w-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
              <span>
                {language === 'ar'
                  ? 'آلية الكتابة الذرية (Atomic Write)'
                  : 'Atomic File Persistence'}
              </span>
            </div>
            <p className="leading-relaxed text-slate-600 dark:text-slate-300">
              {language === 'ar' ? (
                <>
                  عند كل عملية حفظ، تُنسخ البيانات السليمة السابقة تلقائيًا إلى ملف النسخة الاحتياطية
                  <span dir="ltr" className="mx-1 font-mono text-xs text-slate-800 dark:text-slate-200">
                    .bak
                  </span>
                  ثم تُكتب البيانات الجديدة إلى ملف مؤقت مع مزامنة القرص قبل الاستبدال النهائي، ولا
                  يُخفى أي تلف في الملف على أنه قائمة فارغة.
                </>
              ) : (
                'Every save rotates the previous valid store to a .bak backup, writes to a temporary file with disk flush, and atomically replaces the primary store without hiding corruption.'
              )}
            </p>
          </div>

          {status && (
            <dl className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 p-4 dark:border-slate-700 sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {language === 'ar' ? 'ملف بيانات المشروعات' : 'Primary Data File'}
                </dt>
                <dd
                  dir="ltr"
                  className="mt-1 truncate text-start font-mono-tabular text-xs text-slate-900 dark:text-slate-200"
                >
                  {status.dataFilePath}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {language === 'ar' ? 'حجم الملف وعدد المشروعات' : 'Size & Project Count'}
                </dt>
                <dd className="mt-1 font-mono-tabular text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {status.projectCount} {language === 'ar' ? 'مشروع' : 'projects'} ·{' '}
                  {(status.dataFileSizeBytes / 1024).toFixed(1)} KB
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {language === 'ar' ? 'ملف النسخة الاحتياطية' : 'Backup File'}
                </dt>
                <dd
                  dir="ltr"
                  className="mt-1 truncate text-start font-mono-tabular text-xs text-slate-900 dark:text-slate-200"
                >
                  {status.backupFilePath}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {language === 'ar' ? 'حالة النسخة الاحتياطية' : 'Backup Status'}
                </dt>
                <dd className="mt-1 text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {status.backupValid ? (
                    <span className="text-emerald-700 dark:text-emerald-400">
                      {language === 'ar' ? 'صالحة' : 'Valid'} ({status.backupProjectCount ?? 0}{' '}
                      {language === 'ar' ? 'مشروع' : 'projects'} ·{' '}
                      {status.backupUpdatedAt
                        ? formatArabicDate(status.backupUpdatedAt, language)
                        : '—'}
                      )
                    </span>
                  ) : (
                    <span className="text-amber-700 dark:text-amber-400">
                      {language === 'ar' ? 'غير متوفرة' : 'Unavailable'}
                    </span>
                  )}
                </dd>
              </div>
            </dl>
          )}

          <div className="rounded-lg border border-slate-200 bg-white p-4 text-xs leading-relaxed text-slate-600 dark:border-slate-700 dark:bg-slate-950/40 dark:text-slate-300">
            <p className="font-semibold text-slate-800 dark:text-slate-100">
              EduMotion Studio {STUDIO_VERSION}:
            </p>
            <p className="mt-1">
              {language === 'ar'
                ? 'يشمل الحفظ المحلي الذري، محرر الخط الزمني، عناصر 2D المتحركة بـ Keyframes، نماذج Three.js ثلاثية الأبعاد، توليد Gemini AI والتعليق الصوتي، الترجمة SRT/VTT، استيراد PDF/Word/PowerPoint، وتصدير MP4 عبر FFmpeg.'
                : 'Includes atomic local persistence, multi-track timeline, keyframed 2D elements, Three.js 3D models, Gemini AI storyboard & TTS voiceover, SRT/VTT subtitles, PDF/DOCX/PPTX import, and FFmpeg MP4 export.'}
            </p>
          </div>

          {message && (
            <p className="rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-900 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-200">
              {message}
            </p>
          )}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
          {status?.backupValid ? (
            !confirmRestore ? (
              <button
                type="button"
                onClick={() => setConfirmRestore(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>
                  {language === 'ar' ? 'استعادة آخر نسخة احتياطية' : 'Restore Latest Backup'}
                </span>
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                  {language === 'ar'
                    ? 'هل تريد استبدال القائمة الحالية بالنسخة الاحتياطية؟'
                    : 'Replace current projects with backup?'}
                </span>
                <button
                  type="button"
                  onClick={handleRestore}
                  disabled={restoring}
                  className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 cursor-pointer"
                >
                  {restoring
                    ? language === 'ar'
                      ? 'جارٍ الاستعادة...'
                      : 'Restoring...'
                    : language === 'ar'
                    ? 'تأكيد الاستعادة'
                    : 'Confirm'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmRestore(false)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  {language === 'ar' ? 'إلغاء' : 'Cancel'}
                </button>
              </div>
            )
          ) : (
            <span />
          )}

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500 cursor-pointer"
          >
            {language === 'ar' ? 'إغلاق' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
}
