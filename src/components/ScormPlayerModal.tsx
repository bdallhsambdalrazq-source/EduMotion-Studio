import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  FileCode2,
  FolderOpen,
  Play,
  ShieldCheck,
  Trophy,
  X,
} from 'lucide-react';
import type {
  AppLanguage,
  Project,
  ScormManifestItem,
  ScormPackageRecord,
  ScormProgressRecord,
} from '../types/studio';
import { saveScormProgress } from '../services/api';

interface ScormPlayerModalProps {
  isOpen: boolean;
  language: AppLanguage;
  project: Project;
  scormPackage: ScormPackageRecord | null;
  onClose: () => void;
  onProjectUpdated: (project: Project) => void;
}

function flattenItems(items: ScormManifestItem[]): ScormManifestItem[] {
  const out: ScormManifestItem[] = [];
  for (const item of items) {
    if (item.launchPath) out.push(item);
    if (item.children?.length) out.push(...flattenItems(item.children));
  }
  return out;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function ScormPlayerModal({
  isOpen,
  language,
  project,
  scormPackage,
  onClose,
  onProjectUpdated,
}: ScormPlayerModalProps) {
  const isAr = language === 'ar';
  const [selectedLaunch, setSelectedLaunch] = useState<string>('');
  const [selectedItemId, setSelectedItemId] = useState<string>('default');
  const [cmiLog, setCmiLog] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const flatItems = useMemo(() => {
    if (!scormPackage) return [];
    return scormPackage.manifest.organizations.flatMap((org) => flattenItems(org.items));
  }, [scormPackage]);

  useEffect(() => {
    if (!isOpen || !scormPackage) return;
    const first = flatItems[0];
    setSelectedLaunch(first?.launchPath || scormPackage.manifest.defaultLaunchPath || '');
    setSelectedItemId(first?.id || 'default');
    setCmiLog([]);
    setSaveError(null);
  }, [isOpen, scormPackage, flatItems]);

  // Listen to sandboxed SCORM 1.2 postMessage bridge events
  useEffect(() => {
    if (!isOpen || !scormPackage) return;
    const onMessage = async (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      const data: unknown = event.data;
      if (
        !isRecord(data) ||
        data.source !== 'edumotion-scorm-bridge' ||
        typeof data.method !== 'string'
      ) return;
      const key = typeof data.key === 'string' ? data.key.slice(0, 100) : '';
      const value = typeof data.value === 'string' ? data.value.slice(0, 200) : undefined;
      const msg = `${new Date().toLocaleTimeString()} · ${data.method.slice(0, 40)}(${key}${value !== undefined ? ` = ${value}` : ''})`;
      setCmiLog((prev) => [msg, ...prev].slice(0, 30));

      if (data.method === 'LMSCommit' || data.method === 'LMSFinish' || data.method === 'Commit' || data.method === 'Terminate') {
        const cmi = isRecord(data.cmi) ? data.cmi : {};
        const readCmi = (name: string) => {
          const value = cmi[name];
          return typeof value === 'string' ? value.slice(0, 64_000) : undefined;
        };
        const reportedStatus = readCmi('cmi.core.lesson_status');
        const allowedStatuses: ScormProgressRecord['lessonStatus'][] = [
          'not attempted',
          'incomplete',
          'completed',
          'passed',
          'failed',
          'browsed',
        ];
        try {
          const res = await saveScormProgress(project.id, scormPackage.id, selectedItemId, {
            lessonStatus: allowedStatuses.find((status) => status === reportedStatus) ?? 'incomplete',
            scoreRaw: readCmi('cmi.core.score.raw'),
            scoreMin: readCmi('cmi.core.score.min'),
            scoreMax: readCmi('cmi.core.score.max'),
            lessonLocation: readCmi('cmi.core.lesson_location'),
            suspendData: readCmi('cmi.suspend_data'),
            sessionTime: readCmi('cmi.core.session_time'),
          });
          onProjectUpdated(res.project);
          setSaveError(null);
        } catch {
          setSaveError(isAr
            ? 'تعذّر حفظ تقدم SCORM. تحقق من التخزين المحلي ثم أعد المحاولة.'
            : 'Could not save SCORM progress. Check local storage and try again.');
        }
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [isOpen, scormPackage, project.id, selectedItemId, onProjectUpdated, isAr]);

  if (!isOpen || !scormPackage) return null;

  const currentProgress: ScormProgressRecord | undefined = scormPackage.progress[selectedItemId];
  const contentUrl = selectedLaunch
    ? `/api/projects/${encodeURIComponent(project.id)}/scorm/${encodeURIComponent(scormPackage.id)}/content/${selectedLaunch
        .split('/')
        .map(encodeURIComponent)
        .join('/')}`
    : '';

  const handleMarkStatus = async (status: ScormProgressRecord['lessonStatus']) => {
    setSaving(true);
    setSaveError(null);
    try {
      const res = await saveScormProgress(project.id, scormPackage.id, selectedItemId, {
        ...currentProgress,
        lessonStatus: status,
      });
      onProjectUpdated(res.project);
    } catch {
      setSaveError(isAr
        ? 'تعذّر حفظ تقدم SCORM. تحقق من التخزين المحلي ثم أعد المحاولة.'
        : 'Could not save SCORM progress. Check local storage and try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4"
      role="dialog"
      aria-modal="true"
      dir={isAr ? 'rtl' : 'ltr'}
    >
      <div className="flex h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {scormPackage.title}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isAr
                  ? `مشغل SCORM ${scormPackage.manifest.version} الداخلي المعزول (sandbox="allow-scripts")`
                  : `Isolated SCORM ${scormPackage.manifest.version} Player (sandbox="allow-scripts")`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? 'إغلاق' : 'Close'}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
          {/* Sidebar: Manifest Tree & Progress */}
          <aside className="flex flex-col gap-3 overflow-y-auto border-b border-slate-200 bg-slate-50 p-4 lg:col-span-4 lg:border-b-0 lg:border-e dark:border-slate-800 dark:bg-slate-950/50">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300">
              <span className="flex items-center gap-1.5">
                <FolderOpen className="h-4 w-4" />
                {isAr ? 'الوحدات والدروس' : 'Modules & Lessons'}
              </span>
              <span className="tabular-nums">
                {flatItems.length} {isAr ? 'عنصر' : 'items'}
              </span>
            </div>

            <div className="space-y-1.5">
              {flatItems.length === 0 ? (
                <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                  {scormPackage.manifest.defaultLaunchPath ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedLaunch(scormPackage.manifest.defaultLaunchPath || '');
                        setSelectedItemId('default');
                      }}
                      className="flex w-full items-center gap-2 text-start font-medium text-blue-600 dark:text-blue-400 cursor-pointer"
                    >
                      <Play className="h-3.5 w-3.5" />
                      {scormPackage.manifest.defaultLaunchPath}
                    </button>
                  ) : (
                    <span>{isAr ? 'لا توجد صفحات إطلاق مسجلة.' : 'No launchable SCO items found.'}</span>
                  )}
                </div>
              ) : (
                flatItems.map((item) => {
                  const prog = scormPackage.progress[item.id];
                  const isDone = prog?.lessonStatus === 'completed' || prog?.lessonStatus === 'passed';
                  const active = selectedItemId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSelectedItemId(item.id);
                        setSelectedLaunch(item.launchPath || '');
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-start text-xs transition cursor-pointer ${
                        active
                          ? 'border-blue-500 bg-blue-50 text-blue-900 dark:border-blue-400 dark:bg-blue-950/50 dark:text-blue-100'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className="flex items-center gap-2 truncate">
                        {isDone ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                        ) : (
                          <Circle className="h-4 w-4 shrink-0 text-slate-400" />
                        )}
                        <span className="truncate font-medium">{item.title}</span>
                      </span>
                      {prog?.scoreRaw && (
                        <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 tabular-nums dark:bg-amber-900/40 dark:text-amber-300">
                          <Trophy className="h-3 w-3" />
                          {prog.scoreRaw}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>

            <div className="mt-2 rounded-xl border border-slate-200 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="font-semibold text-slate-800 dark:text-slate-200">
                {isAr ? 'حالة التقدم والدرجة' : 'Progress & Score'}
              </div>
              <div className="mt-1.5 space-y-1 text-slate-600 dark:text-slate-400">
                <div>
                  {isAr ? 'الحالة:' : 'Status:'}{' '}
                  <strong className="text-slate-900 dark:text-slate-100">
                    {currentProgress?.lessonStatus || 'not attempted'}
                  </strong>
                </div>
                {currentProgress?.scoreRaw && (
                  <div className="tabular-nums">
                    {isAr ? 'الدرجة:' : 'Score:'} <strong>{currentProgress.scoreRaw}</strong>
                  </div>
                )}
              </div>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleMarkStatus('completed')}
                  className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                >
                  {isAr ? 'تحديد كمكتمل' : 'Mark Completed'}
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleMarkStatus('incomplete')}
                  className="rounded-lg border border-slate-300 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {isAr ? 'إعادة التعيين' : 'Reset'}
                </button>
              </div>
              {saveError && (
                <p role="alert" className="mt-2 text-xs font-medium text-red-700 dark:text-red-300">
                  {saveError}
                </p>
              )}
            </div>

            {cmiLog.length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-slate-900 p-2.5 text-[10px] font-mono text-emerald-300">
                <div className="mb-1 flex items-center gap-1 font-sans text-[11px] font-semibold text-slate-300">
                  <FileCode2 className="h-3.5 w-3.5" />
                  SCORM 1.2 API Telemetry
                </div>
                <div className="max-h-28 space-y-0.5 overflow-y-auto">
                  {cmiLog.map((line, i) => (
                    <div key={i} className="truncate">
                      {line}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </aside>

          {/* Isolated Iframe Stage */}
          <main className="flex min-h-0 flex-col bg-slate-100 lg:col-span-8 dark:bg-slate-950">
            {contentUrl ? (
              <iframe
                key={contentUrl}
                ref={iframeRef}
                title={scormPackage.title}
                src={contentUrl}
                sandbox="allow-scripts"
                referrerPolicy="no-referrer"
                className="h-full w-full flex-1 border-0 bg-white"
              />
            ) : (
              <div className="flex flex-1 items-center justify-center p-8 text-sm text-slate-500">
                {isAr
                  ? 'اختر درسًا من القائمة الجانبية لتشغيله في البيئة المعزولة.'
                  : 'Select a lesson from the sidebar to launch it in the isolated sandbox.'}
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
